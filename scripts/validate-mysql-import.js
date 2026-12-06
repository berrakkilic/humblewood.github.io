const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { createClient } = require('@libsql/client');
const mysql = require('mysql2/promise');

function parsedJson(value, fallback = {}) {
  if (value == null) return fallback;
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
}

function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalJson(value[key])]));
}

function sameJson(left, right) {
  return JSON.stringify(canonicalJson(left)) === JSON.stringify(canonicalJson(right));
}

function numeric(value, fallback = 0) {
  if (value == null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sameNumber(left, right, tolerance = 0.0001) {
  const actual = Number(left);
  const expected = Number(right);
  return Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tolerance;
}

function localUploadPath(value, uploadDir) {
  const url = String(value || '').trim().slice(0, 1000);
  if (!url.startsWith('/uploads/')) return null;
  let filename;
  try { filename = decodeURIComponent(url.slice('/uploads/'.length)); } catch { return null; }
  if (!filename || path.basename(filename) !== filename) return null;
  return path.join(uploadDir, filename);
}

function normalizedUploadUrl(value, uploadDir) {
  const url = String(value || '').trim().slice(0, 1000);
  if (!url || !url.startsWith('/uploads/')) return url || null;
  const filePath = localUploadPath(url, uploadDir);
  return filePath && fs.existsSync(filePath) ? url : null;
}

function dateMatches(sourceValue, mysqlValue) {
  if (sourceValue == null || sourceValue === '') return true;
  const expected = Number(sourceValue) || 0;
  const actual = mysqlValue instanceof Date ? mysqlValue.getTime() : Number(new Date(mysqlValue));
  // DATETIME precision can vary by server configuration; imported dates should
  // still identify the same source timestamp within one second.
  return Number.isFinite(actual) && Math.abs(actual - expected) < 1000;
}

function omitPath(value, pathParts) {
  let current = value;
  for (const part of pathParts.slice(0, -1)) {
    if (!current || typeof current !== 'object') return;
    current = current[part];
  }
  if (current && typeof current === 'object') delete current[pathParts[pathParts.length - 1]];
}

function omitProjectedStatblockFields(record, kind) {
  const copy = JSON.parse(JSON.stringify(record || {}));
  const paths = kind === 'character'
    ? [
      ['portraitUrl'], ['ownerId'], ['species'], ['charClass'], ['spells'], ['spellcasting'], ['combat', 'spellSlots']
    ]
    : [
      ['imageUrl'], ['spells'], ['spellcasting'], ['combat', 'spellSlots'],
      ['sheet', 'portraitUrl'], ['sheet', 'charClass'], ['sheet', 'spells'], ['sheet', 'spellcasting']
    ];
  paths.forEach(pathParts => omitPath(copy, pathParts));
  return copy;
}

async function main() {
  const mysqlUrl = String(process.env.MYSQL_URL || '').trim();
  if (!mysqlUrl) throw new Error('Set MYSQL_URL to the clean MySQL import database.');

  const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', 'public', 'uploads'));
  const source = createClient({ url: pathToFileURL(path.join(dataDir, 'local.db')).href });
  const target = await mysql.createConnection({ uri: mysqlUrl, timezone: 'Z' });
  const checks = [];
  const check = (name, expected, actual) => {
    const passed = expected === actual;
    checks.push({ name, expected, actual, passed });
  };
  const checkMatches = (name, comparisons) => {
    check(name, comparisons.length, comparisons.filter(Boolean).length);
  };
  const count = async (sql, args = []) => {
    const [rows] = await target.execute(sql, args);
    return Number(rows[0]?.count || 0);
  };

  try {
    const accountSource = await source.execute('SELECT COUNT(*) AS count FROM player_accounts');
    const stateSource = await source.execute('SELECT data FROM state WHERE id=1');
    const state = parsedJson(stateSource.rows[0]?.data);
    const savedScenes = state.savedScenes && typeof state.savedScenes === 'object' ? state.savedScenes : {};
    const sourceUploadUrls = new Set([
      ...Object.values(state.characters || {}).map(character => character?.portraitUrl),
      ...Object.values(state.npcs || {}).flatMap(npc => [npc?.imageUrl, npc?.sheet?.portraitUrl]),
      ...(Array.isArray(state.tokens) ? state.tokens.map(token => token?.imageUrl) : []),
      ...Object.values(savedScenes).flatMap(saved => (Array.isArray(saved?.tokens) ? saved.tokens.map(token => token?.imageUrl) : [])),
      ...(Array.isArray(state.library?.files) ? state.library.files.map(file => file?.url) : [])
    ].filter(url => String(url || '').startsWith('/uploads/')));
    check('referenced local upload assets are available', sourceUploadUrls.size,
      [...sourceUploadUrls].filter(url => {
        const filePath = localUploadPath(url, uploadDir);
        return !!filePath && fs.existsSync(filePath);
      }).length);
    const sceneSpecs = [
      { legacyKey: '__live__', tokenCount: Array.isArray(state.tokens) ? state.tokens.length : 0 },
      ...Object.entries(savedScenes).map(([name, saved]) => ({
        legacyKey: `saved:${name}`,
        tokenCount: Array.isArray(saved?.tokens) ? saved.tokens.length : 0
      }))
    ];
    const puzzleStateCount = Object.keys(state.puzzleStates || {})
      .filter(key => !key.endsWith(':updatedAt')).length;

    const [rooms] = await target.execute(
      `SELECT id,current_scene_id,active_jukebox_song_id,jukebox_state
       FROM rooms
       WHERE JSON_UNQUOTE(JSON_EXTRACT(settings,'$.sourceVersion'))='1'
       ORDER BY id`
    );
    check('initial campaign room', 1, rooms.length);
    if (rooms.length !== 1) throw new Error('Expected exactly one imported campaign room.');
    const room = rooms[0];
    const roomId = Number(room.id);

    const sourceAccountResult = await source.execute(
      'SELECT username,display_name,password_hash,salt,created_at FROM player_accounts ORDER BY username'
    );
    const sourceAccounts = sourceAccountResult.rows;
    const [targetAccounts] = await target.execute(
      `SELECT id,username,display_name,password_hash,password_salt,is_system,created_at
       FROM users WHERE is_system=FALSE ORDER BY username`
    );
    const targetAccountByName = new Map(targetAccounts.map(account => [String(account.username), account]));
    checkMatches('account profiles, password hashes, salts, and created timestamps',
      sourceAccounts.map(account => {
        const imported = targetAccountByName.get(String(account.username));
        return !!imported
          && imported.display_name === account.display_name
          && imported.password_hash === account.password_hash
          && imported.password_salt === account.salt
          && !imported.is_system
          && dateMatches(account.created_at, imported.created_at);
      }));

    const [roomSettingsRows] = await target.execute(
      'SELECT created_by,settings_version,settings,jukebox_state FROM rooms WHERE id=?', [roomId]
    );
    const roomSettingsRow = roomSettingsRows[0] || {};
    const roomSettings = parsedJson(roomSettingsRow.settings);
    const jukeboxState = parsedJson(roomSettingsRow.jukebox_state);
    const expectedJukeboxState = {
      currentIndex: numeric(state.jukebox?.currentIndex, -1),
      isPlaying: !!state.jukebox?.isPlaying,
      startedAt: numeric(state.jukebox?.startedAt),
      seek: numeric(state.jukebox?.seek)
    };
    check('room settings JSON preserves imported version and flags',
      roomSettingsRow.settings_version === 1
        && Number(roomSettingsRow.created_by) === 1
        && roomSettings.sourceVersion === 1
        && sameJson(roomSettings.importedSections, ['characters', 'npcs', 'scenes', 'tokens', 'initiative'])
        && roomSettings.legacyRoomFlags?.sceneDirty === !!state.sceneDirty
        && sameJson(roomSettings.legacyRoomFlags?.fog, state.fog || []) ? 1 : 0, 1);
    check('room jukebox state values match source', sameJson(expectedJukeboxState, jukeboxState) ? 1 : 0, 1);

    check('player accounts', Number(accountSource.rows[0]?.count || 0), await count(
      'SELECT COUNT(*) AS count FROM users WHERE is_system=FALSE'
    ));
    check('character statblocks', Object.keys(state.characters || {}).length, await count(
      `SELECT COUNT(*) AS count FROM statblocks
       WHERE room_id=? AND is_player=TRUE AND legacy_key LIKE 'character:%'`, [roomId]
    ));
    check('NPC statblocks', Object.keys(state.npcs || {}).length, await count(
      `SELECT COUNT(*) AS count FROM statblocks
       WHERE room_id=? AND is_player=FALSE AND legacy_key LIKE 'npc:%'`, [roomId]
    ));

    const sourceStatblocks = [
      ...Object.entries(state.characters || {}).map(([key, record]) => ({ kind: 'character', key, record: record || {} })),
      ...Object.entries(state.npcs || {}).map(([key, record]) => ({ kind: 'npc', key, record: record || {} }))
    ];
    const [targetStatblocks] = await target.execute(
      `SELECT sb.*,u.username AS owner_username FROM statblocks sb
       LEFT JOIN users u ON u.id=sb.user_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')`, [roomId]
    );
    const targetStatblockByKey = new Map(targetStatblocks.map(row => [String(row.legacy_key), row]));
    const targetUserIdByName = new Map(targetAccounts.map(account => [String(account.username).toLowerCase(), Number(account.id)]));
    const legacyPayloadMatches = [];
    const statblockColumnMatches = [];
    for (const spec of sourceStatblocks) {
      const legacyKey = `${spec.kind}:${spec.key}`;
      const row = targetStatblockByKey.get(legacyKey);
      const stored = parsedJson(row?.legacy_data);
      const sourcePayload = spec.kind === 'character' ? stored.sourceCharacter : stored.sourceNpc;
      legacyPayloadMatches.push(!!sourcePayload && sameJson(
        omitProjectedStatblockFields(spec.record, spec.kind),
        omitProjectedStatblockFields(sourcePayload, spec.kind)
      ));
      if (!row || !sourcePayload) {
        statblockColumnMatches.push(false);
        continue;
      }
      const rawRecord = spec.record;
      const fields = spec.kind === 'character' ? (sourcePayload.fields || {}) : (sourcePayload.sheet?.fields || {});
      const reactions = spec.kind === 'character'
        ? (sourcePayload.reactions || [])
        : (sourcePayload.reactions || sourcePayload.sheet?.reactions || []);
      const combatState = sourcePayload.combat && typeof sourcePayload.combat === 'object'
        ? { ...sourcePayload.combat }
        : {};
      delete combatState.spellSlots;
      const mappedOwner = spec.kind === 'character' && rawRecord.ownerUsername
        ? targetUserIdByName.get(String(rawRecord.ownerUsername).toLowerCase()) || null
        : null;
      const expectedName = String(sourcePayload.name || spec.key).slice(0, 255);
      const expectedImage = spec.kind === 'character'
        ? (normalizedUploadUrl(rawRecord.portraitUrl, uploadDir)?.slice(0, 512) || null)
        : (normalizedUploadUrl(rawRecord.imageUrl || rawRecord.sheet?.portraitUrl, uploadDir)?.slice(0, 512) || null);
      const expectedType = spec.kind === 'character'
        ? (String(rawRecord.charClass || rawRecord.fields?.class || '').slice(0, 127) || null)
        : (String(rawRecord.sheet?.charClass || rawRecord.sheet?.fields?.class || '').slice(0, 127) || null);
      const expectedSubtype = spec.kind === 'character'
        ? (String(rawRecord.species || rawRecord.race || '').slice(0, 127) || null)
        : (String(rawRecord.sheet?.species || '').slice(0, 127) || null);
      const expectedHp = String(sourcePayload.maxHp ?? sourcePayload.hp ?? 0).slice(0, 64);
      const expectedCurrentHp = Math.max(0, numeric(sourcePayload.hp));
      const expectedTemporaryHp = Math.max(0, numeric(sourcePayload.tempHp));
      const expectedAc = sourcePayload.ac == null ? null : numeric(sourcePayload.ac);
      const expectedSpeed = spec.kind === 'character'
        ? (sourcePayload.speed ?? null)
        : (sourcePayload.sheet?.speed ?? sourcePayload.speed ?? null);
      const abilities = spec.kind === 'character' ? (sourcePayload.abilities || {}) : (sourcePayload.sheet?.abilities || {});
      const abilityFields = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
      const abilityColumns = ['str', 'dex', 'con', 'int_score', 'wis', 'cha'];
      const commonColumnsMatch = Number(row.is_player) === (spec.kind === 'character' ? 1 : 0)
        && row.name === expectedName
        && row.image === expectedImage
        && row.type === expectedType
        && row.subtype === expectedSubtype
        && String(row.hp) === expectedHp
        && Number(row.current_hp) === expectedCurrentHp
        && Number(row.temporary_hp) === expectedTemporaryHp
        && (row.ac == null ? null : Number(row.ac)) === expectedAc
        && sameJson(parsedJson(row.speed, null), expectedSpeed)
        && abilityColumns.every((column, index) => Number(row[column]) === numeric(
          abilities[abilityFields[index]] ?? fields[abilityFields[index]], 10
        ))
        && sameJson(parsedJson(row.sheet_fields), fields)
        && sameJson(parsedJson(row.reactions), reactions)
        && sameJson(parsedJson(row.combat_state), combatState)
        && (row.user_id == null ? null : Number(row.user_id)) === mappedOwner
        && Number(row.created_by) === 1;
      statblockColumnMatches.push(commonColumnsMatch);
    }
    checkMatches('statblock source payloads preserved after relational projections', legacyPayloadMatches);
    checkMatches('statblock columns and ownership match their imported source records', statblockColumnMatches);

    check('scenes (live plus saved)', sceneSpecs.length, await count(
      'SELECT COUNT(*) AS count FROM scenes WHERE room_id=?', [roomId]
    ));
    const [targetScenes] = await target.execute(
      'SELECT * FROM scenes WHERE room_id=? ORDER BY id', [roomId]
    );
    const sceneByLegacyKey = new Map(targetScenes.map(scene => [String(scene.legacy_key), scene]));
    const sceneFieldMatches = [];
    const sourceSceneSpecs = [
      { legacyKey: '__live__', name: 'Live scene', scene: state.scene || {}, savedAt: null, tokens: state.tokens || [], initiative: state.initiative || {} },
      ...Object.entries(savedScenes).map(([name, saved]) => ({
        legacyKey: `saved:${name}`,
        name: String(saved?.name || name).slice(0, 255),
        scene: saved?.scene || {},
        savedAt: saved?.savedAt,
        tokens: saved?.tokens || [],
        initiative: saved?.initiative || {}
      }))
    ];
    for (const spec of sourceSceneSpecs) {
      const row = sceneByLegacyKey.get(spec.legacyKey);
      const scene = spec.scene || {};
      sceneFieldMatches.push(!!row
        && row.name === String(spec.name || 'Live scene').slice(0, 255)
        && row.map_url === (scene.mapUrl || null)
        && row.map_name === (scene.mapName || null)
        && sameNumber(row.grid_size, numeric(scene.gridSize, 50))
        && sameNumber(row.grid_offset_x, numeric(scene.gridOffsetX))
        && sameNumber(row.grid_offset_y, numeric(scene.gridOffsetY))
        && !!row.grid_visible === !!scene.gridVisible
        && row.grid_color === String(scene.gridColor || '#3a2e25')
        && !!row.snap_to_grid === (scene.snapToGrid !== false)
        && !!row.fit_tokens_to_grid === (scene.fitTokensToGrid !== false)
        && row.time_of_day === String(scene.timeOfDay || 'morning')
        && !!row.player_doodling_enabled === !!scene.playerDoodlingEnabled
        && !!row.show_token_labels_to_players === (scene.showTokenLabelsToPlayers !== false)
        && !!row.fog_enabled === (scene.fogEnabled !== false)
        && sameJson(parsedJson(row.fog_shapes, []), scene.fogShapes || [])
        && sameJson(parsedJson(row.doodle_paths, []), scene.doodlePaths || [])
        && sameJson(parsedJson(row.doodle_corner_paths, []), scene.doodleCornerPaths || [])
        && Number(row.created_by) === 1
        && (spec.legacyKey === '__live__' || dateMatches(spec.savedAt, row.created_at)));
    }
    checkMatches('scene maps, grid, fog, doodles, and metadata match source', sceneFieldMatches);
    check('initiative rows', sceneSpecs.length, await count(
      `SELECT COUNT(*) AS count FROM initiative_states ist
       JOIN scenes s ON s.id=ist.scene_id WHERE s.room_id=?`, [roomId]
    ));
    const [targetInitiativeRows] = await target.execute(
      `SELECT s.legacy_key,ist.round_number,ist.current_index,ist.entries
       FROM initiative_states ist JOIN scenes s ON s.id=ist.scene_id WHERE s.room_id=?`, [roomId]
    );
    const initiativeByScene = new Map(targetInitiativeRows.map(row => [String(row.legacy_key), row]));
    checkMatches('initiative entries and turn indexes match each source scene', sourceSceneSpecs.map(spec => {
      const row = initiativeByScene.get(spec.legacyKey);
      const initiative = spec.initiative || {};
      return !!row
        && sameJson(parsedJson(row.entries, []), Array.isArray(initiative.entries) ? initiative.entries : [])
        && Number(row.round_number) === Math.max(1, numeric(initiative.round, 1))
        && Number(row.current_index) === numeric(initiative.currentIndex, -1);
    }));
    check('public roll history', (state.rollLog || []).length, await count(
      'SELECT COUNT(*) AS count FROM dice_rolls WHERE room_id=?', [roomId]
    ));
    const [targetRollRows] = await target.execute(
      'SELECT raw_rolls FROM dice_rolls WHERE room_id=? ORDER BY id', [roomId]
    );
    const sourceRolls = Array.isArray(state.rollLog) ? state.rollLog : [];
    const importedRolls = targetRollRows.map(row => parsedJson(row.raw_rolls, {})?.sourceRoll);
    const rollFrequency = new Map();
    for (const roll of importedRolls) {
      const key = JSON.stringify(canonicalJson(roll));
      rollFrequency.set(key, (rollFrequency.get(key) || 0) + 1);
    }
    let matchingRolls = 0;
    for (const roll of sourceRolls) {
      const key = JSON.stringify(canonicalJson(roll));
      const frequency = rollFrequency.get(key) || 0;
      if (frequency > 0) {
        matchingRolls += 1;
        rollFrequency.set(key, frequency - 1);
      }
    }
    check('roll payloads match source records', sourceRolls.length, matchingRolls);
    check('library folders', (state.library?.folders || []).length, await count(
      `SELECT COUNT(*) AS count FROM room_files WHERE room_id=? AND file_type='FOLDER'`, [roomId]
    ));
    check('library files', (state.library?.files || []).length, await count(
      `SELECT COUNT(*) AS count FROM room_files WHERE room_id=? AND file_type='FILE'`, [roomId]
    ));
    const [targetFiles] = await target.execute(
      `SELECT f.id,f.file_path,f.name,f.file_type,f.mime_type,f.size_bytes,f.legacy_key,f.created_at,
        parent.legacy_key AS parent_legacy_key
       FROM room_files f LEFT JOIN room_files parent ON parent.id=f.parent_id
       WHERE f.room_id=?`, [roomId]
    );
    const fileByLegacyKey = new Map(targetFiles.map(file => [String(file.legacy_key), file]));
    const folderMatches = (state.library?.folders || []).map((folder, index) => {
      const id = String(folder?.id || `folder_${index}`);
      const row = fileByLegacyKey.get(`folder:${id}`);
      const parentId = folder?.parentId ? String(folder.parentId) : null;
      return !!row
        && row.file_type === 'FOLDER'
        && row.name === String(folder?.name || 'Folder').slice(0, 255)
        && (row.parent_legacy_key || null) === (parentId ? `folder:${parentId}` : null)
        && Number(row.size_bytes) === 0
        && dateMatches(folder?.createdAt, row.created_at);
    });
    const fileMatches = (state.library?.files || []).map((file, index) => {
      const id = String(file?.id || `file_${index}`);
      const row = fileByLegacyKey.get(`file:${id}`);
      const parentId = file?.folderId ? String(file.folderId) : null;
      return !!row
        && row.file_type === 'FILE'
        && row.file_path === (file?.url ? String(file.url).slice(0, 512) : null)
        && row.name === String(file?.name || 'File').slice(0, 255)
        && row.mime_type === String(file?.mimeType || 'application/octet-stream').slice(0, 120)
        && Number(row.size_bytes) === Math.max(0, numeric(file?.size))
        && (row.parent_legacy_key || null) === (parentId ? `folder:${parentId}` : null)
        && dateMatches(file?.createdAt, row.created_at);
    });
    checkMatches('library folders retain names, hierarchy, and timestamps', folderMatches);
    checkMatches('library files retain paths, metadata, folder links, and timestamps', fileMatches);
    check('jukebox tracks', (state.jukebox?.playlist || []).length, await count(
      'SELECT COUNT(*) AS count FROM jukebox_songs WHERE room_id=?', [roomId]
    ));
    const [targetSongs] = await target.execute(
      `SELECT title,url,source,ordering,created_by,legacy_key FROM jukebox_songs
       WHERE room_id=? ORDER BY ordering,id`, [roomId]
    );
    const sourceSongs = Array.isArray(state.jukebox?.playlist) ? state.jukebox.playlist : [];
    checkMatches('jukebox playlist values and order match source', sourceSongs.map((song, index) => {
      const row = targetSongs.find(item => Number(item.ordering) === index);
      return !!row
        && row.legacy_key === String(song?.id || `track-${index}`).slice(0, 140)
        && row.title === String(song?.title || 'Untitled track').slice(0, 255)
        && row.url === (song?.url || null)
        && row.source === String(song?.source || 'Server').slice(0, 40)
        && Number(row.created_by) === 1;
    }));
    check('puzzle states', puzzleStateCount, await count(
      'SELECT COUNT(*) AS count FROM puzzle_states WHERE room_id=?', [roomId]
    ));
    const [targetPuzzles] = await target.execute(
      'SELECT puzzle_key,state FROM puzzle_states WHERE room_id=?', [roomId]
    );
    const puzzleByKey = new Map(targetPuzzles.map(row => [String(row.puzzle_key), parsedJson(row.state, null)]));
    const sourcePuzzleEntries = Object.entries(state.puzzleStates || {})
      .filter(([key]) => !key.endsWith(':updatedAt'));
    checkMatches('puzzle state JSON matches source', sourcePuzzleEntries.map(([key, value]) => (
      puzzleByKey.has(key.slice(0, 255)) && sameJson(puzzleByKey.get(key.slice(0, 255)), value)
    )));
    check('notifications', (state.notifications || []).length, await count(
      'SELECT COUNT(*) AS count FROM notifications WHERE room_id=?', [roomId]
    ));
    const [targetNotifications] = await target.execute(
      `SELECT notification_key,notification_type,payload,recipient_user_id
       FROM notifications WHERE room_id=?`, [roomId]
    );
    const notificationByKey = new Map(targetNotifications.map(row => [String(row.notification_key), row]));
    const notificationMatches = (state.notifications || []).map((notification, index) => {
      const key = String(notification?.id || `notification_${index}`).slice(0, 140);
      const row = notificationByKey.get(key);
      return !!row
        && row.notification_type === (notification?.type === 'safety' ? 'SAFETY' : 'QUESTION')
        && Number(row.recipient_user_id) === 1
        && sameJson(parsedJson(row.payload), { version: 1, notification });
    });
    checkMatches('notification payloads and recipients match source', notificationMatches);
    check('shop stock entries', Object.keys(state.shopStock || {}).length, await count(
      'SELECT COUNT(*) AS count FROM shop_stock WHERE room_id=?', [roomId]
    ));
    const [targetStock] = await target.execute(
      'SELECT item_key,stock_state FROM shop_stock WHERE room_id=?', [roomId]
    );
    const stockByKey = new Map(targetStock.map(row => [String(row.item_key), parsedJson(row.stock_state, null)]));
    checkMatches('shop stock values match source', Object.entries(state.shopStock || {}).map(([key, value]) => (
      stockByKey.has(key.slice(0, 255)) && sameJson(stockByKey.get(key.slice(0, 255)), value)
    )));
    check('sessions imported', 0, await count('SELECT COUNT(*) AS count FROM sessions'));

    const [currentSceneRows] = await target.execute(
      `SELECT s.id,s.legacy_key FROM scenes s
       JOIN rooms r ON r.current_scene_id=s.id AND r.id=s.room_id
       WHERE r.id=?`, [roomId]
    );
    check('room current scene points to live scene', 1,
      currentSceneRows.length === 1 && currentSceneRows[0].legacy_key === '__live__' ? 1 : 0);

    const [sceneEntityRows] = await target.execute(
      `SELECT s.legacy_key,COUNT(link.scene_entity_id) AS token_count
       FROM scenes s LEFT JOIN scene_scene_entities link ON link.scene_id=s.id
       WHERE s.room_id=? GROUP BY s.id,s.legacy_key`, [roomId]
    );
    const actualTokensByScene = new Map(sceneEntityRows.map(row => [String(row.legacy_key), Number(row.token_count)]));
    for (const scene of sceneSpecs) {
      check(`tokens in ${scene.legacyKey}`, scene.tokenCount, actualTokensByScene.get(scene.legacyKey) || 0);
    }

    const [targetSceneTokens] = await target.execute(
      `SELECT s.legacy_key AS scene_legacy_key,se.legacy_key,se.entity_type,se.statblock_id,se.item_id,
        se.x_position,se.y_position,se.size_scale,se.size,se.visible_to_players,se.image,se.name_override,
        se.pronouns_override,se.presentation,se.entity_state,link.initiative
       FROM scenes s
       JOIN scene_scene_entities link ON link.scene_id=s.id AND link.room_id=s.room_id
       JOIN scene_entities se ON se.id=link.scene_entity_id AND se.room_id=link.room_id
       WHERE s.room_id=?`, [roomId]
    );
    const tokenRowsByKey = new Map(targetSceneTokens.map(row => [String(row.legacy_key), row]));
    const tokenPayloadMatches = [];
    const tokenColumnMatches = [];
    for (const spec of sourceSceneSpecs) {
      const initiativeEntries = Array.isArray(spec.initiative?.entries) ? spec.initiative.entries : [];
      for (let index = 0; index < (Array.isArray(spec.tokens) ? spec.tokens.length : 0); index += 1) {
        const token = spec.tokens[index] || {};
        const tokenId = String(token.id || `token-${index}`);
        const row = tokenRowsByKey.get(`token:${spec.legacyKey}:${tokenId}`);
        const entityState = parsedJson(row?.entity_state);
        const expectedPresentation = { version: 1, kind: token.kind || 'npc' };
        const expectedEntityType = token.kind === 'item' ? 'ITEM' : 'STATBLOCK';
        const expectedInitiative = initiativeEntries.find(entry => String(entry.tokenId || '') === tokenId);
        let matchingStatblock = null;
        if (token.kind === 'pc') {
          const characterName = String(token.characterName || token.label || '').trim().toLowerCase();
          matchingStatblock = targetStatblocks.find(statblock => statblock.is_player
            && (String(statblock.name).trim().toLowerCase() === characterName
              || String(statblock.legacy_key).slice('character:'.length).trim().toLowerCase() === characterName));
        } else if (token.kind !== 'item') {
          const npcEntry = Object.entries(state.npcs || {}).find(([key, npc]) => (
            String(npc?.id || key) === String(token.npcId || '') || key === String(token.npcId || '')
          ));
          if (npcEntry) matchingStatblock = targetStatblockByKey.get(`npc:${npcEntry[0]}`);
        }
        const identityLinkMatches = token.kind === 'item'
          ? Number(row?.item_id) > 0 && row?.statblock_id == null
          : matchingStatblock
            ? Number(row?.statblock_id) === Number(matchingStatblock.id)
            : Number(row?.statblock_id) > 0;
        tokenPayloadMatches.push(!!row && sameJson(entityState.token, token));
        tokenColumnMatches.push(!!row
          && row.entity_type === expectedEntityType
          && identityLinkMatches
          && sameNumber(row.x_position, numeric(token.x))
          && sameNumber(row.y_position, numeric(token.y))
          && sameNumber(row.size_scale, numeric(token.sizeScale, 1))
          && sameNumber(row.size, numeric(token.size, 44))
          && !!row.visible_to_players === (token.visibleToPlayers !== false)
          && row.image === (String(token.imageUrl || '').slice(0, 512) || null)
          && row.name_override === (token.label || null)
          && row.pronouns_override === (token.pronouns || null)
          && sameJson(parsedJson(row.presentation), expectedPresentation)
          && (expectedInitiative ? sameNumber(row.initiative, numeric(expectedInitiative.value)) : row.initiative == null));
      }
    }
    checkMatches('scene token payloads match source records', tokenPayloadMatches);
    checkMatches('scene token positions, visibility, and entity links match source', tokenColumnMatches);

    const sourceInventory = [
      ...Object.entries(state.characters || {}).flatMap(([key, character]) =>
        (Array.isArray(character?.inventory) ? character.inventory : []).map((item, index) => ({
          legacyKey: `character:${key}`, item: item || {}, ordering: index
        }))),
      ...Object.entries(state.npcs || {}).flatMap(([key, npc]) =>
        (Array.isArray(npc?.sheet?.inventory) ? npc.sheet.inventory : []).map((item, index) => ({
          legacyKey: `npc:${key}`, item: item || {}, ordering: index
        })))
    ];
    const [targetInventory] = await target.execute(
      `SELECT sb.legacy_key,si.id AS link_id,si.amount,si.location,si.ordering,
        si.container_statblock_item_id,si.usage_state,i.name,i.description,i.is_container,i.charges,i.resets_on,
        parent.usage_state AS parent_usage_state
       FROM statblock_items si
       JOIN statblocks sb ON sb.id=si.statblock_id
       JOIN items i ON i.id=si.item_id
       LEFT JOIN statblock_items parent ON parent.id=si.container_statblock_item_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       ORDER BY sb.legacy_key,si.ordering,si.id`, [roomId]
    );
    check('statblock inventory links', sourceInventory.length, targetInventory.length);
    const inventoryRowsByKey = new Map(targetInventory.map(row => [`${row.legacy_key}:${Number(row.ordering)}`, row]));
    const inventoryMatches = [];
    for (const spec of sourceInventory) {
      const row = inventoryRowsByKey.get(`${spec.legacyKey}:${spec.ordering}`);
      const usageState = parsedJson(row?.usage_state);
      const expectedPayload = JSON.parse(JSON.stringify(spec.item));
      delete expectedPayload.containerId;
      const parentState = parsedJson(row?.parent_usage_state);
      const storedContainerId = parentState?.inventoryItem?.id == null
        ? null
        : String(parentState.inventoryItem.id);
      const siblings = sourceInventory.filter(item => item.legacyKey === spec.legacyKey);
      const validContainerIds = new Set(siblings.map(item => String(item.item.id)).filter(id => id && id !== 'undefined'));
      const expectedContainerId = spec.item.containerId != null && validContainerIds.has(String(spec.item.containerId))
        ? String(spec.item.containerId)
        : null;
      const usage = spec.item.usage && typeof spec.item.usage === 'object' ? spec.item.usage : {};
      const resetsOn = String(usage.reset || '').toUpperCase().replace('-', '_');
      const expectedResetsOn = ['LONG_REST', 'SHORT_REST', 'MANUAL'].includes(resetsOn) ? resetsOn : null;
      inventoryMatches.push(!!row
        && Number(row.amount) === Math.max(0, numeric(spec.item.qty))
        && row.location === (spec.item.location === 'carried' ? 'CARRIED' : 'BACKPACK')
        && Number(row.ordering) === spec.ordering
        && row.name === String(spec.item.name || 'Item').slice(0, 255)
        && row.description === String(spec.item.description || '')
        && !!row.is_container === !!spec.item.isContainer
        && Number(row.charges || 0) === Math.max(0, numeric(usage.max))
        && (row.resets_on || null) === expectedResetsOn
        && (row.container_statblock_item_id == null) === (expectedContainerId == null)
        && storedContainerId === expectedContainerId
        && Number(usageState.version) === 1
        && sameJson(usageState.inventoryItem, expectedPayload));
    }
    checkMatches('inventory values, ordering, and container links match source', inventoryMatches);

    check('room memberships (players plus DM)', Number(accountSource.rows[0]?.count || 0) + 1,
      await count('SELECT COUNT(*) AS count FROM room_users WHERE room_id=?', [roomId]));
    check('DM GM membership', 1, await count(
      'SELECT COUNT(*) AS count FROM room_users WHERE room_id=? AND user_id=1 AND role=\'GM\'', [roomId]
    ));
    check('scene/entity room mismatches', 0, await count(
      `SELECT COUNT(*) AS count FROM scene_scene_entities link
       JOIN scenes s ON s.id=link.scene_id
       JOIN scene_entities e ON e.id=link.scene_entity_id
       WHERE link.room_id=? AND (link.room_id<>s.room_id OR link.room_id<>e.room_id)`, [roomId]
    ));
    check('scene entities missing statblock/item references', 0, await count(
      `SELECT COUNT(*) AS count FROM scene_entities
       WHERE room_id=? AND ((entity_type='STATBLOCK' AND statblock_id IS NULL)
         OR (entity_type='ITEM' AND item_id IS NULL))`, [roomId]
    ));

    for (const result of checks) {
      console.log(`${result.passed ? 'PASS' : 'FAIL'} ${result.name}: expected ${result.expected}, found ${result.actual}`);
    }
    const failed = checks.filter(result => !result.passed).length;
    console.log(`MySQL import validation: ${checks.length - failed}/${checks.length} checks passed.`);
    if (failed) process.exitCode = 1;
  } finally {
    await source.close();
    await target.end();
  }
}

main().catch(error => {
  console.error('MySQL import validation failed:', error.message);
  process.exitCode = 1;
});

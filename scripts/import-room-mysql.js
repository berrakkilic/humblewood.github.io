const path = require('path');
const { pathToFileURL } = require('url');
const { createClient } = require('@libsql/client');
const mysql = require('mysql2/promise');

const IMPORT_VERSION = '003_import_initial_room';
const REQUIRED_SCHEMA_VERSION = '002_scene_initiative_entries';

function toJson(value, fallback = null) {
  return JSON.stringify(value === undefined ? fallback : value);
}

function numeric(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function unixDate(value) {
  const timestamp = numeric(value, Date.now());
  return new Date(timestamp);
}

function normalized(value) {
  return String(value || '').trim().toLowerCase();
}

async function insert(connection, sql, args) {
  const [result] = await connection.execute(sql, args);
  return Number(result.insertId);
}

async function importScene(connection, { roomId, creatorId, name, legacyKey, savedAt, scene, tokens, initiative }, maps) {
  const [sceneResult] = await connection.execute(
    `INSERT INTO scenes
      (room_id,name,map_url,map_name,grid_size,grid_offset_x,grid_offset_y,grid_visible,grid_color,
       snap_to_grid,fit_tokens_to_grid,time_of_day,player_doodling_enabled,show_token_labels_to_players,
       fog_enabled,fog_shapes,doodle_paths,doodle_corner_paths,created_by,legacy_key,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [roomId, name, scene?.mapUrl || null, scene?.mapName || null,
      numeric(scene?.gridSize, 50), numeric(scene?.gridOffsetX), numeric(scene?.gridOffsetY),
      !!scene?.gridVisible, String(scene?.gridColor || '#3a2e25'), scene?.snapToGrid !== false,
      scene?.fitTokensToGrid !== false, String(scene?.timeOfDay || 'morning'),
      !!scene?.playerDoodlingEnabled, scene?.showTokenLabelsToPlayers !== false,
      scene?.fogEnabled !== false, toJson(scene?.fogShapes, []), toJson(scene?.doodlePaths, []),
      toJson(scene?.doodleCornerPaths, []), creatorId, legacyKey, unixDate(savedAt), unixDate(savedAt)]
  );
  const sceneId = Number(sceneResult.insertId);
  const sceneEntityIds = new Map();

  for (let index = 0; index < (Array.isArray(tokens) ? tokens.length : 0); index += 1) {
    const token = tokens[index] || {};
    let entityType = 'STATBLOCK';
    let statblockId = null;
    let itemId = null;
    if (token.kind === 'item') {
      entityType = 'ITEM';
      itemId = await insert(connection,
        `INSERT INTO items (name,description,is_container,visibility,room_id,created_by)
         VALUES (?, '', FALSE, 'ROOM', ?, ?)`,
        [String(token.label || 'Item').slice(0, 255), roomId, creatorId]);
    } else {
      const key = token.kind === 'pc'
        ? maps.characterByName.get(normalized(token.characterName || token.label))
          || maps.characterByName.get(normalized(token.label))
        : maps.npcByLegacy.get(String(token.npcId || `npc_${token.id}`));
      statblockId = key || await insert(connection,
        `INSERT INTO statblocks
          (room_id,is_player,name,current_hp,temporary_hp,ac,pronouns,level,initiative_modifier,
           sheet_fields,reactions,combat_state,legacy_data,user_id,created_by,legacy_key)
         VALUES (?,FALSE,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [roomId, String(token.label || 'Imported token').slice(0, 255), numeric(token.hp),
          numeric(token.tempHp), token.ac == null ? null : numeric(token.ac),
          String(token.pronouns || ''), null, null, toJson({}, {}), toJson([], []),
          toJson(token.combat, {}), toJson({ version: 1, importedToken: token }, {}), null, creatorId,
          `orphan-token:${legacyKey}:${token.id || index}`]);
    }
    const tokenId = String(token.id || `token-${index}`);
    const [entityResult] = await connection.execute(
      `INSERT INTO scene_entities
        (room_id,entity_type,statblock_id,item_id,legacy_key,x_position,y_position,size_scale,size,
         visible,visible_to_players,image,name_override,pronouns_override,presentation,entity_state,created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [roomId, entityType, statblockId, itemId, `token:${legacyKey}:${tokenId}`,
        numeric(token.x), numeric(token.y), numeric(token.sizeScale, 1), numeric(token.size, 44),
        token.visibleToPlayers !== false, token.visibleToPlayers !== false, token.imageUrl || null,
        token.label || null, token.pronouns || null,
        toJson({ version: 1, kind: token.kind || 'npc' }, {}),
        toJson({ version: 1, token }, {}), creatorId]
    );
    const entityId = Number(entityResult.insertId);
    sceneEntityIds.set(tokenId, entityId);
    await connection.execute(
      `INSERT INTO scene_scene_entities (room_id,scene_id,scene_entity_id,initiative,ordering)
       VALUES (?,?,?,?,?)`, [roomId, sceneId, entityId, null, index]
    );
  }

  const entries = Array.isArray(initiative?.entries) ? initiative.entries : [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index] || {};
    const entityId = entry.tokenId ? sceneEntityIds.get(String(entry.tokenId)) : null;
    if (entityId) {
      await connection.execute(
        `UPDATE scene_scene_entities SET initiative=?,ordering=? WHERE room_id=? AND scene_id=? AND scene_entity_id=?`,
        [numeric(entry.value), index, roomId, sceneId, entityId]
      );
    }
  }
  await connection.execute(
    `INSERT INTO initiative_states (scene_id,round_number,current_index,entries) VALUES (?,?,?,?)`,
    [sceneId, Math.max(1, numeric(initiative?.round, 1)), numeric(initiative?.currentIndex, -1), toJson(entries, [])]
  );
  return sceneId;
}

async function main() {
  const mysqlUrl = String(process.env.MYSQL_URL || '').trim();
  if (!mysqlUrl) throw new Error('Set MYSQL_URL to the target MySQL database connection URL.');
  const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const source = createClient({ url: pathToFileURL(path.join(dataDir, 'local.db')).href });
  const target = await mysql.createConnection({ uri: mysqlUrl, timezone: 'Z' });

  try {
    const [migrations] = await target.execute(
      'SELECT version FROM schema_migrations WHERE version IN (?, ?, ?)',
      ['001_initial_schema', REQUIRED_SCHEMA_VERSION, IMPORT_VERSION]
    );
    if (!migrations.some(row => row.version === '001_initial_schema')) {
      throw new Error('Run npm run migrate:mysql before importing room data.');
    }
    if (!migrations.some(row => row.version === REQUIRED_SCHEMA_VERSION)) {
      throw new Error('Run npm run migrate:mysql to apply all schema migrations before importing room data.');
    }
    if (migrations.some(row => row.version === IMPORT_VERSION)) {
      console.log('Initial room data has already been imported.');
      return;
    }

    const sourceResult = await source.execute('SELECT data FROM state WHERE id = 1');
    const state = sourceResult.rows[0] ? JSON.parse(sourceResult.rows[0].data) : {};
    const [userRows] = await target.execute('SELECT id, username, is_system FROM users');
    const dm = userRows.find(user => !!user.is_system && Number(user.id) === 1);
    if (!dm) throw new Error('Expected seeded DM user with ID 1 was not found.');
    const userByName = new Map(userRows.map(user => [normalized(user.username), Number(user.id)]));

    await target.beginTransaction();
    try {
      const jukebox = state.jukebox || {};
      const roomId = await insert(target,
        `INSERT INTO rooms
          (name,description,created_by,jukebox_state,settings_version,settings)
         VALUES (?,?,?,?,1,?)`,
        ['Humblewood Campaign', null, 1,
          toJson({ currentIndex: numeric(jukebox.currentIndex, -1), isPlaying: !!jukebox.isPlaying,
            startedAt: numeric(jukebox.startedAt), seek: numeric(jukebox.seek) }, {}),
          toJson({ sourceVersion: 1, importedSections: ['characters', 'npcs', 'scenes', 'tokens', 'initiative'] }, {})]);
      await target.execute('INSERT INTO room_users (room_id,user_id,role) VALUES (?,?,?)', [roomId, 1, 'GM']);
      for (const user of userRows) {
        if (Number(user.id) !== 1) {
          await target.execute('INSERT INTO room_users (room_id,user_id,role) VALUES (?,?,?)', [roomId, user.id, 'PLAYER']);
        }
      }

      const maps = { characterByName: new Map(), npcByLegacy: new Map() };
      const characterRows = Object.entries(state.characters || {});
      for (const [legacyKey, character = {}] of characterRows) {
        const owner = userByName.get(normalized(character.ownerUsername));
        const abilities = character.abilities || {};
        const [result] = await target.execute(
          `INSERT INTO statblocks
            (room_id,is_player,name,image,alignment,size,type,subtype,hp,current_hp,temporary_hp,ac,
             speed,str,dex,con,int_score,wis,cha,pronouns,level,initiative_modifier,sheet_fields,
             reactions,combat_state,legacy_data,user_id,created_by,legacy_key)
           VALUES (${Array(29).fill('?').join(',')})`,
          [roomId, true, String(character.name || legacyKey).slice(0, 255), character.portraitUrl || null,
            null, 'Medium', character.charClass || character.fields?.class || null,
            character.species || character.race || null,
            String(character.maxHp ?? character.hp ?? 0), numeric(character.hp), numeric(character.tempHp),
            character.ac == null ? null : numeric(character.ac), toJson(character.speed, null),
            numeric(abilities.str ?? character.fields?.str, 10), numeric(abilities.dex ?? character.fields?.dex, 10),
            numeric(abilities.con ?? character.fields?.con, 10), numeric(abilities.int ?? character.fields?.int, 10),
            numeric(abilities.wis ?? character.fields?.wis, 10), numeric(abilities.cha ?? character.fields?.cha, 10),
            String(character.pronouns || '').slice(0, 60), character.level == null ? null : numeric(character.level),
            character.initiativeModifier == null ? null : numeric(character.initiativeModifier),
            toJson(character.fields, {}), toJson(character.reactions, []), toJson(character.combat, {}),
            toJson({ version: 1, sourceCharacter: character }, {}), owner || null, 1, `character:${legacyKey}`]
        );
        const id = Number(result.insertId);
        maps.characterByName.set(normalized(character.name || legacyKey), id);
        maps.characterByName.set(normalized(legacyKey), id);
      }

      for (const [legacyKey, npc = {}] of Object.entries(state.npcs || {})) {
        const sheet = npc.sheet || {};
        const fields = sheet.fields || {};
        const abilities = sheet.abilities || {};
        const [result] = await target.execute(
          `INSERT INTO statblocks
            (room_id,is_player,name,image,size,type,subtype,hp,current_hp,temporary_hp,ac,speed,
             str,dex,con,int_score,wis,cha,pronouns,level,initiative_modifier,sheet_fields,reactions,
             combat_state,legacy_data,created_by,legacy_key)
           VALUES (?,FALSE,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [roomId, String(npc.name || 'Unnamed NPC').slice(0, 255), npc.imageUrl || sheet.portraitUrl || null,
            'Medium', sheet.charClass || fields.class || null, sheet.species || null, String(npc.maxHp ?? npc.hp ?? 0),
            numeric(npc.hp), numeric(npc.tempHp), numeric(npc.ac), toJson(sheet.speed || npc.speed, null),
            numeric(abilities.str, 10), numeric(abilities.dex, 10), numeric(abilities.con, 10),
            numeric(abilities.int, 10), numeric(abilities.wis, 10), numeric(abilities.cha, 10),
            String(npc.pronouns || '').slice(0, 60), sheet.level == null ? null : numeric(sheet.level),
            numeric(npc.initiativeModifier), toJson(fields, {}), toJson(npc.reactions || sheet.reactions, []),
            toJson(npc.combat, {}), toJson({ version: 1, sourceNpc: npc }, {}), 1, `npc:${legacyKey}`]
        );
        maps.npcByLegacy.set(String(npc.id || legacyKey), Number(result.insertId));
        maps.npcByLegacy.set(String(legacyKey), Number(result.insertId));
      }

      const liveSceneId = await importScene(target, {
        roomId, creatorId: 1, name: 'Live scene', legacyKey: '__live__', savedAt: Date.now(),
        scene: state.scene || {}, tokens: state.tokens || [], initiative: state.initiative || {}
      }, maps);
      const currentSceneId = liveSceneId;
      for (const [name, saved] of Object.entries(state.savedScenes || {})) {
        if (!saved || typeof saved !== 'object') continue;
        await importScene(target, {
          roomId, creatorId: 1, name: String(saved.name || name).slice(0, 255),
          legacyKey: `saved:${name}`, savedAt: saved.savedAt, scene: saved.scene || {},
          tokens: saved.tokens || [], initiative: saved.initiative || {}
        }, maps);
      }

      for (let ordering = 0; ordering < (state.jukebox?.playlist || []).length; ordering += 1) {
        const track = state.jukebox.playlist[ordering] || {};
        const songId = await insert(target,
          `INSERT INTO jukebox_songs (room_id,title,artist,url,source,ordering,created_by,legacy_key)
           VALUES (?,?,NULL,?,?,?,1,?)`,
          [roomId, String(track.title || 'Untitled track').slice(0, 255), track.url || null,
            String(track.source || 'Server').slice(0, 40), ordering,
            String(track.id || `track-${ordering}`).slice(0, 140)]);
        if (ordering === numeric(state.jukebox.currentIndex, -1)) {
          await target.execute('UPDATE rooms SET active_jukebox_song_id=? WHERE id=?', [songId, roomId]);
        }
      }
      await target.execute('UPDATE rooms SET current_scene_id=? WHERE id=?', [currentSceneId, roomId]);
      await target.execute('INSERT INTO schema_migrations (version) VALUES (?)', [IMPORT_VERSION]);
      await target.commit();
      console.log(JSON.stringify({
        imported: true,
        roomId,
        characters: characterRows.length,
        npcs: Object.keys(state.npcs || {}).length,
        liveAndSavedScenes: 1 + Object.keys(state.savedScenes || {}).length,
        liveTokens: (state.tokens || []).length
      }));
    } catch (error) {
      await target.rollback();
      throw error;
    }
  } finally {
    await source.close();
    await target.end();
  }
}

main().catch(error => {
  console.error('MySQL room import failed:', error.message);
  process.exitCode = 1;
});

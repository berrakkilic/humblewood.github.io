const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const { pathToFileURL } = require('url');
const { createClient } = require('@libsql/client');
const { createDefaultState } = require('./default-state');
const { normalizeShopStock, publicShopCatalog } = require('./shop-catalog');

const scryptAsync = promisify(crypto.scrypt);
const AUTH_SESSION_DAYS = 30;
const CONDITIONS = new Set([
  'Blinded', 'Charmed', 'Deafened', 'Frightened', 'Grappled', 'Incapacitated',
  'Invisible', 'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained',
  'Stunned', 'Unconscious'
]);
const STATE_LIMITS = Object.freeze({
  savedScenes: 50,
  characters: 200,
  tokens: 500,
  npcs: 500,
  libraryFolders: 200,
  libraryFiles: 500,
  puzzleStates: 100,
  playlist: 100,
  initiativeEntries: 500
});
const SKILL_ABILITY_BY_KEY = Object.freeze({
  acrobatics: 'DEX', animal: 'WIS', arcana: 'INT', athletics: 'STR', deception: 'CHA', history: 'INT',
  insight: 'WIS', intimidation: 'CHA', investigation: 'INT', medicine: 'WIS', nature: 'INT', perception: 'WIS',
  performance: 'CHA', persuasion: 'CHA', religion: 'INT', sleight: 'DEX', stealth: 'DEX', survival: 'WIS'
});
const SKILL_NAMES = Object.freeze({
  acrobatics: 'Acrobatics', animal: 'Animal Handling', arcana: 'Arcana', athletics: 'Athletics',
  deception: 'Deception', history: 'History', insight: 'Insight', intimidation: 'Intimidation',
  investigation: 'Investigation', medicine: 'Medicine', nature: 'Nature', perception: 'Perception',
  performance: 'Performance', persuasion: 'Persuasion', religion: 'Religion', sleight: 'Sleight of Hand',
  stealth: 'Stealth', survival: 'Survival'
});
const ABILITY_NAMES = Object.freeze({ str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' });
const DAMAGE_TYPE_NAMES = Object.freeze([
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing',
  'poison', 'psychic', 'radiant', 'slashing', 'thunder'
]);
const CONDITION_IMMUNITY_NAMES = Object.freeze([
  'blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'
]);

function knownNamesIn(value, names) {
  const source = (Array.isArray(value) ? value.join('; ') : String(value || '')).toLowerCase();
  return names.filter(name => new RegExp(`(^|[^a-z])${name}([^a-z]|$)`, 'i').test(source));
}

function statblockTraitValue(record, kind) {
  const fieldKey = kind === 'conditions' ? 'condition-immunities' : `damage-${kind}`;
  const property = kind === 'conditions' ? 'conditionImmunities' : `damage${kind[0].toUpperCase()}${kind.slice(1)}`;
  const fields = record?.fields || record?.sheet?.fields || {};
  if (Object.prototype.hasOwnProperty.call(fields, fieldKey)) return fields[fieldKey];
  return record?.[property] ?? record?.sheet?.[property] ?? record?.damageTraits?.[kind] ?? '';
}

function proficiencyRank(value, legacyFlag) {
  const raw = typeof value === 'string' ? value.toUpperCase() : String(value?.proficiency || '').toUpperCase();
  const hasLegacyFlag = legacyFlag !== undefined && legacyFlag !== null && legacyFlag !== '';
  const legacyFlagIsTrue = legacyFlag === true || String(legacyFlag).toLowerCase() === 'true' || String(legacyFlag) === '1';
  if (hasLegacyFlag && !legacyFlagIsTrue) return 'NONE';
  if (raw === 'EXPERT' || raw === 'EXPERTISE' || value?.expertise === true || value?.expert === true) return 'EXPERT';
  if (raw === 'PROFICIENT' || value?.proficient === true || legacyFlagIsTrue) return 'PROFICIENT';
  return 'NONE';
}

function createRoom({ dataDir, dmPin, io, uploadDir, mysqlPool = null, roomId = null }) {
  const defaultState = createDefaultState();
  let state = createDefaultState();
  let saveTimer = null;
  let pendingSave = false;
  let mysqlRoomId = Number(roomId) || null;
  let mysqlSceneId = null;
  let mysqlRoomSettings = {};
  let roomSettingsWriteQueue = Promise.resolve();
  const roomChannelName = () => `campaign:${mysqlRoomId || 'local'}`;

  function connectedSockets() {
    const sockets = [...(io?.sockets?.sockets?.values?.() || [])];
    return mysqlPool
      ? sockets.filter(socket => socket.rooms?.has(roomChannelName()))
      : sockets;
  }

  function broadcastToRoom(event, ...args) {
    if (mysqlPool) io.to(roomChannelName()).emit(event, ...args);
    else io.emit(event, ...args);
  }

  async function joinRoomChannel(socket) {
    if (mysqlPool) await socket.join(roomChannelName());
  }
  let lastPersistedCharacters = null;
  let lastPersistedNpcs = null;
  let legacyActionMigrationKeys = new Set();
  let legacyInventoryMigrationKeys = new Set();
  let legacySpellMigrationKeys = new Set();
  let legacyAbilityMigrationKeys = new Set();
  let legacyProficiencyMigrationKeys = new Set();
  let legacyClassMigrationKeys = new Set();
  let legacyTraitMigrationKeys = new Set();
  let lastPersistedLibrary = null;
  let lastPersistedNotifications = null;
  let notificationWriteQueue = Promise.resolve();
  let jukeboxWriteQueue = Promise.resolve();
  let initiativeWriteQueue = Promise.resolve();
  let stateWriteQueue = Promise.resolve();
  let libraryBroadcastTimer = null;
  const persistenceStats = {
    writes: 0,
    lastWriteAt: 0,
    lastDurationMs: 0,
    lastSerializedBytes: 0
  };

  fs.mkdirSync(dataDir, { recursive: true });
  const db = createClient({ url: pathToFileURL(path.join(dataDir, 'local.db')).href });
  const libraryUploadDir = uploadDir ? path.resolve(uploadDir) : null;

  function cleanLocalUploadUrl(value) {
    const url = String(value || '').trim().slice(0, 1000);
    if (!url || !url.startsWith('/uploads/') || !libraryUploadDir) return url || null;
    let filename;
    try {
      filename = decodeURIComponent(url.slice('/uploads/'.length));
    } catch {
      return null;
    }
    if (!filename || path.basename(filename) !== filename) return null;
    return fs.existsSync(path.join(libraryUploadDir, filename)) ? url : null;
  }

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizePuzzleStates(value) {
    const entries = Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {})
      .filter(([id]) => !id.endsWith(':updatedAt'))
      .sort(([left], [right]) => (
        (Number(value[`${right}:updatedAt`]) || 0) - (Number(value[`${left}:updatedAt`]) || 0)
      ))
      .slice(0, STATE_LIMITS.puzzleStates);
    const normalized = {};
    entries.forEach(([id, puzzle]) => {
      const cleaned = cleanPuzzleState(puzzle);
      if (!cleaned) return;
      normalized[id] = cleaned;
      normalized[`${id}:updatedAt`] = Number(value[`${id}:updatedAt`]) || 0;
    });
    return normalized;
  }

  function cleanPronouns(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  }

  function cleanItemUsage(item) {
    const rawUsage = item?.usage && typeof item.usage === 'object' ? item.usage : {};
    const rawMax = rawUsage.max ?? item?.usageMax ?? item?.maxUses ?? item?.maxCharges ?? 0;
    const max = Math.max(0, Math.min(999, Math.floor(Number(rawMax) || 0)));
    const rawRemaining = rawUsage.remaining ?? item?.usageRemaining ?? item?.chargesRemaining;
    const rawUsed = rawUsage.used ?? item?.usageUsed;
    const remainingValue = rawRemaining !== undefined
      ? Number(rawRemaining)
      : rawUsed !== undefined ? max - (Number(rawUsed) || 0) : max;
    const requestedReset = String(rawUsage.reset ?? item?.usageReset ?? '').trim().toLowerCase();
    const reset = ['long-rest', 'short-rest', 'manual'].includes(requestedReset)
      ? requestedReset
      : max > 0 ? 'long-rest' : 'manual';
    return {
      max,
      remaining: Math.max(0, Math.min(max, Math.floor(Number.isFinite(remainingValue) ? remainingValue : max))),
      reset
    };
  }

  function cleanInventory(inventory) {
    const source = Array.isArray(inventory)
      ? inventory
      : typeof inventory === 'string'
        ? inventory.split(/\n|,/).map(name => ({ name, qty: 1 }))
        : [];
    const seen = new Set();
    const items = source.slice(0, 300).map((item, index) => {
      if (!item || typeof item !== 'object') return null;
      let id = String(item.id || `item-${index}`).trim().slice(0, 140);
      if (!id || seen.has(id)) id = `item-${index}-${Math.random().toString(36).slice(2, 7)}`;
      seen.add(id);
      const rawQuantity = item.qty === 0 ? 0 : Number(item.qty);
      const name = String(item.name || '').trim().slice(0, 200);
      return {
        id,
        name,
        description: String(item.description || '').trim().slice(0, 4000),
        qty: Math.max(0, Math.min(9999, Number.isFinite(rawQuantity) ? rawQuantity : 1)),
        // Existing and unknown items stay in the backpack so migrations never
        // make equipment disappear.
        location: item.location === 'carried' ? 'carried' : 'backpack',
        isContainer: !!(item.isContainer ?? item.container) || /(?:backpack|bag|pouch|chest|satchel|quiver|case|pack)$/i.test(name),
        containerId: String(item.containerId || '').trim().slice(0, 140) || null,
        usage: cleanItemUsage(item)
      };
    }).filter(item => item && item.name);

    const byId = new Map(items.map(item => [item.id, item]));
    items.forEach(item => {
      if (!item.containerId || item.containerId === item.id) {
        item.containerId = null;
        return;
      }
      const visited = new Set([item.id]);
      let parent = byId.get(item.containerId);
      while (parent) {
        if (visited.has(parent.id) || !parent.isContainer) {
          item.containerId = null;
          break;
        }
        visited.add(parent.id);
        parent = parent.containerId ? byId.get(parent.containerId) : null;
      }
      if (item.containerId && !byId.has(item.containerId)) item.containerId = null;
    });
    return items;
  }

  function resetLongRestItemUsage(inventory) {
    return cleanInventory(inventory).map(item => {
      if (item.usage.reset === 'long-rest' && item.usage.max > 0) {
        item.usage.remaining = item.usage.max;
      }
      return item;
    });
  }

  function resetLongRestFeatureUses(features) {
    return cleanFeatureUses(features).map(feature => {
      if (feature.reset === 'long-rest') feature.remaining = feature.max;
      return feature;
    });
  }

  const LIBRARY_TEXT_EXTENSIONS = new Set([
    '.txt', '.md', '.markdown', '.json', '.csv', '.js', '.ts', '.css', '.html', '.xml', '.yaml', '.yml'
  ]);

  function libraryFileKind(file) {
    const mimeType = String(file?.mimeType || '').toLowerCase();
    const extension = path.extname(String(file?.name || file?.url || '')).toLowerCase();
    if (mimeType.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(extension)) return 'image';
    if (mimeType === 'application/pdf' || extension === '.pdf') return 'pdf';
    if (mimeType === 'text/html' || extension === '.html') return 'html';
    if (mimeType.startsWith('text/') || LIBRARY_TEXT_EXTENSIONS.has(extension)) return 'text';
    return 'file';
  }

  function cleanLibraryFolder(folder, fallbackId) {
    if (!folder || typeof folder !== 'object') return null;
    const id = String(folder.id || fallbackId || '').trim().slice(0, 120);
    const name = String(folder.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!id || !name) return null;
    return {
      id,
      name,
      parentId: String(folder.parentId || '').trim().slice(0, 120) || null,
      createdAt: Number(folder.createdAt) || Date.now()
    };
  }

  function cleanLibraryFile(file, fallbackId) {
    if (!file || typeof file !== 'object') return null;
    const id = String(file.id || fallbackId || '').trim().slice(0, 140);
    const name = String(file.name || '').trim().replace(/\s+/g, ' ').slice(0, 160);
    const url = cleanLocalUploadUrl(file.url);
    if (!id || !name || !/^\/(?:uploads|handouts)\/[A-Za-z0-9._~%()+-]+$/.test(url)) return null;
    const cleaned = {
      id,
      name,
      url,
      mimeType: String(file.mimeType || 'application/octet-stream').trim().slice(0, 120),
      size: Math.max(0, Math.min(100 * 1024 * 1024, Number(file.size) || 0)),
      folderId: String(file.folderId || '').trim().slice(0, 120) || null,
      createdAt: Number(file.createdAt) || Date.now()
    };
    cleaned.kind = libraryFileKind(cleaned);
    return cleaned;
  }

  function normalizeLibrary(library) {
    const folders = [];
    const folderIds = new Set();
    (Array.isArray(library?.folders) ? library.folders : []).slice(-STATE_LIMITS.libraryFolders).forEach((folder, index) => {
      const cleaned = cleanLibraryFolder(folder, `folder_${index}`);
      if (!cleaned || folderIds.has(cleaned.id)) return;
      folderIds.add(cleaned.id);
      folders.push(cleaned);
    });
    folders.forEach(folder => {
      if (!folder.parentId || folder.parentId === folder.id || !folderIds.has(folder.parentId)) folder.parentId = null;
    });

    const files = [];
    const fileIds = new Set();
    (Array.isArray(library?.files) ? library.files : []).slice(-STATE_LIMITS.libraryFiles).forEach((file, index) => {
      const cleaned = cleanLibraryFile(file, `file_${index}`);
      if (!cleaned || fileIds.has(cleaned.id)) return;
      if (!cleaned.folderId || !folderIds.has(cleaned.folderId)) cleaned.folderId = null;
      fileIds.add(cleaned.id);
      files.push(cleaned);
    });

    const rawBroadcast = library?.broadcast;
    const broadcastFile = rawBroadcast && files.find(file => file.id === rawBroadcast.fileId);
    const expiresAt = Math.max(0, Number(rawBroadcast?.expiresAt) || 0);
    const broadcast = broadcastFile && (!expiresAt || expiresAt > Date.now())
      ? {
        fileId: broadcastFile.id,
        startedAt: Number(rawBroadcast.startedAt) || Date.now(),
        expiresAt
      }
      : null;
    state.library = { folders, files, broadcast };
    return state.library;
  }

  async function loadMysqlLibrary() {
    const [rows] = await mysqlPool.execute(
      `SELECT id,file_path,name,file_type,mime_type,size_bytes,parent_id,legacy_key,created_at
       FROM room_files WHERE room_id=? ORDER BY id`, [mysqlRoomId]
    );
    const [roomRows] = await mysqlPool.execute(
      'SELECT active_room_file_id FROM rooms WHERE id=?', [mysqlRoomId]
    );
    const byDbId = new Map(rows.map(row => [Number(row.id), row]));
    const folders = [];
    const files = [];
    for (const row of rows) {
      const createdAt = row.created_at instanceof Date ? row.created_at.getTime() : Number(row.created_at);
      if (row.file_type === 'FOLDER' && String(row.legacy_key || '').startsWith('folder:')) {
        const parent = byDbId.get(Number(row.parent_id));
        folders.push({
          id: String(row.legacy_key).slice('folder:'.length),
          name: String(row.name),
          parentId: String(parent?.legacy_key || '').replace(/^folder:/, '') || null,
          createdAt
        });
      } else if (row.file_type === 'FILE' && String(row.legacy_key || '').startsWith('file:')) {
        const parent = byDbId.get(Number(row.parent_id));
        files.push({
          id: String(row.legacy_key).slice('file:'.length),
          name: String(row.name),
          url: row.file_path || null,
          mimeType: row.mime_type || 'application/octet-stream',
          size: Number(row.size_bytes) || 0,
          folderId: String(parent?.legacy_key || '').replace(/^folder:/, '') || null,
          createdAt
        });
      }
    }
    const activeDbId = Number(roomRows[0]?.active_room_file_id);
    const activeFile = byDbId.get(activeDbId);
    const activeFileId = String(activeFile?.legacy_key || '').startsWith('file:')
      ? String(activeFile.legacy_key).slice('file:'.length)
      : null;
    const oldBroadcast = state.library?.broadcast;
    let broadcast = activeFileId
      ? {
        fileId: activeFileId,
        startedAt: Number(oldBroadcast?.fileId === activeFileId ? oldBroadcast.startedAt : 0) || Date.now(),
        expiresAt: Number(oldBroadcast?.fileId === activeFileId ? oldBroadcast.expiresAt : 0) || 0
      }
      : null;
    if (broadcast?.expiresAt && broadcast.expiresAt <= Date.now()) broadcast = null;
    if (!broadcast && activeDbId) {
      await mysqlPool.execute('UPDATE rooms SET active_room_file_id=NULL WHERE id=?', [mysqlRoomId]);
    }
    state.library = { folders, files, broadcast };
  }

  async function writeMysqlLibrary() {
    const connection = await mysqlPool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute('DELETE FROM room_files WHERE room_id=?', [mysqlRoomId]);
      const folderDbIds = new Map();
      for (const folder of state.library.folders) {
        const [result] = await connection.execute(
          `INSERT INTO room_files
            (room_id,file_path,name,file_type,mime_type,size_bytes,parent_id,legacy_key,created_by,created_at)
           VALUES (?,NULL,?,'FOLDER',NULL,0,NULL,?,1,?)`,
          [mysqlRoomId, folder.name.slice(0, 255), `folder:${folder.id}`, new Date(folder.createdAt || Date.now())]
        );
        folderDbIds.set(folder.id, Number(result.insertId));
      }
      for (const folder of state.library.folders) {
        const parentDbId = folder.parentId ? folderDbIds.get(folder.parentId) : null;
        if (parentDbId) {
          await connection.execute('UPDATE room_files SET parent_id=? WHERE id=? AND room_id=?',
            [parentDbId, folderDbIds.get(folder.id), mysqlRoomId]);
        }
      }
      const fileDbIds = new Map();
      for (const file of state.library.files) {
        const parentDbId = file.folderId ? folderDbIds.get(file.folderId) : null;
        const [result] = await connection.execute(
          `INSERT INTO room_files
            (room_id,file_path,name,file_type,mime_type,size_bytes,parent_id,legacy_key,created_by,created_at)
           VALUES (?,?,?,'FILE',?,?,?,?,1,?)`,
          [mysqlRoomId, file.url, file.name.slice(0, 255), file.mimeType || 'application/octet-stream',
            Math.max(0, Number(file.size) || 0), parentDbId || null, `file:${file.id}`,
            new Date(file.createdAt || Date.now())]
        );
        fileDbIds.set(file.id, Number(result.insertId));
      }
      const activeFileDbId = state.library.broadcast?.fileId
        ? fileDbIds.get(state.library.broadcast.fileId) || null
        : null;
      await connection.execute('UPDATE rooms SET active_room_file_id=? WHERE id=?', [activeFileDbId, mysqlRoomId]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async function persistLibrary() {
    if (mysqlPool) {
      try {
        normalizeLibrary(state.library);
        await writeMysqlLibrary();
        lastPersistedLibrary = cloneJson(state.library);
      } catch (error) {
        if (lastPersistedLibrary) state.library = cloneJson(lastPersistedLibrary);
        throw error;
      }
    }
    persistState();
  }

  async function loadMysqlSavedScenes() {
    const [sceneRows] = await mysqlPool.execute(
      `SELECT id,name,map_url,map_name,grid_size,grid_offset_x,grid_offset_y,grid_visible,grid_color,
        snap_to_grid,fit_tokens_to_grid,time_of_day,player_doodling_enabled,show_token_labels_to_players,
        fog_enabled,fog_shapes,doodle_paths,doodle_corner_paths,created_at,legacy_key
       FROM scenes WHERE room_id=? AND legacy_key LIKE 'saved:%' ORDER BY updated_at DESC,id DESC`,
      [mysqlRoomId]
    );
    const savedScenes = {};
    for (const sceneRow of sceneRows) {
      const [entityRows] = await mysqlPool.execute(
        `SELECT se.id,se.x_position,se.y_position,se.size_scale,se.size,se.visible,se.visible_to_players,
          se.image,se.name_override,se.pronouns_override,se.entity_state,link.ordering
         FROM scene_scene_entities link
         JOIN scene_entities se ON se.id=link.scene_entity_id AND se.room_id=link.room_id
         WHERE link.scene_id=? ORDER BY link.ordering,se.id`, [sceneRow.id]
      );
      const [initiativeRows] = await mysqlPool.execute(
        'SELECT round_number,current_index,entries FROM initiative_states WHERE scene_id=?', [sceneRow.id]
      );
      const initiativeRow = initiativeRows[0];
      const storedEntries = typeof initiativeRow?.entries === 'string'
        ? JSON.parse(initiativeRow.entries)
        : initiativeRow?.entries;
      const tokens = entityRows.map(entityRow => {
        const entityState = typeof entityRow.entity_state === 'string'
          ? JSON.parse(entityRow.entity_state)
          : entityRow.entity_state;
        const token = entityState?.token && typeof entityState.token === 'object' ? entityState.token : {};
        return {
          ...token,
          x: Number(entityRow.x_position) || 0,
          y: Number(entityRow.y_position) || 0,
          sizeScale: Number(entityRow.size_scale) || 1,
          size: Number(entityRow.size) || 44,
          visibleToPlayers: !!entityRow.visible_to_players,
          imageUrl: entityRow.image || token.imageUrl || null,
          label: entityRow.name_override || token.label || 'Token',
          pronouns: entityRow.pronouns_override || token.pronouns || ''
        };
      });
      savedScenes[sceneRow.name] = {
        name: String(sceneRow.name),
        savedAt: sceneRow.created_at instanceof Date ? sceneRow.created_at.getTime() : Number(sceneRow.created_at) || Date.now(),
        scene: {
          mapUrl: sceneRow.map_url || null,
          mapName: sceneRow.map_name || 'No map loaded',
          gridSize: Number(sceneRow.grid_size) || 50,
          gridOffsetX: Number(sceneRow.grid_offset_x) || 0,
          gridOffsetY: Number(sceneRow.grid_offset_y) || 0,
          gridVisible: !!sceneRow.grid_visible,
          gridColor: String(sceneRow.grid_color || '#3a2e25'),
          snapToGrid: !!sceneRow.snap_to_grid,
          fitTokensToGrid: !!sceneRow.fit_tokens_to_grid,
          timeOfDay: String(sceneRow.time_of_day || 'morning'),
          playerDoodlingEnabled: !!sceneRow.player_doodling_enabled,
          showTokenLabelsToPlayers: !!sceneRow.show_token_labels_to_players,
          fogEnabled: !!sceneRow.fog_enabled,
          fogShapes: typeof sceneRow.fog_shapes === 'string' ? JSON.parse(sceneRow.fog_shapes) : sceneRow.fog_shapes,
          doodlePaths: typeof sceneRow.doodle_paths === 'string' ? JSON.parse(sceneRow.doodle_paths) : sceneRow.doodle_paths,
          doodleCornerPaths: typeof sceneRow.doodle_corner_paths === 'string' ? JSON.parse(sceneRow.doodle_corner_paths) : sceneRow.doodle_corner_paths
        },
        tokens,
        initiative: {
          entries: Array.isArray(storedEntries) ? storedEntries : [],
          round: Math.max(1, Number(initiativeRow?.round_number) || 1),
          currentIndex: Number.isInteger(Number(initiativeRow?.current_index)) ? Number(initiativeRow.current_index) : -1
        }
      };
    }
    state.savedScenes = savedScenes;
  }

  async function persistSavedScene(sceneName) {
    const saved = state.savedScenes?.[sceneName];
    if (!saved) return false;
    if (mysqlPool) {
      const connection = await mysqlPool.getConnection();
      try {
        await connection.beginTransaction();
        const legacyKey = `saved:${sceneName}`.slice(0, 140);
        const scene = { ...defaultState.scene, ...(saved.scene || {}) };
        const [sceneResult] = await connection.execute(
          `INSERT INTO scenes
            (room_id,name,map_url,map_name,grid_size,grid_offset_x,grid_offset_y,grid_visible,grid_color,
             snap_to_grid,fit_tokens_to_grid,time_of_day,player_doodling_enabled,show_token_labels_to_players,
             fog_enabled,fog_shapes,doodle_paths,doodle_corner_paths,created_by,legacy_key,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)
           ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id),name=VALUES(name),map_url=VALUES(map_url),
            map_name=VALUES(map_name),grid_size=VALUES(grid_size),grid_offset_x=VALUES(grid_offset_x),
            grid_offset_y=VALUES(grid_offset_y),grid_visible=VALUES(grid_visible),grid_color=VALUES(grid_color),
            snap_to_grid=VALUES(snap_to_grid),fit_tokens_to_grid=VALUES(fit_tokens_to_grid),time_of_day=VALUES(time_of_day),
            player_doodling_enabled=VALUES(player_doodling_enabled),show_token_labels_to_players=VALUES(show_token_labels_to_players),
            fog_enabled=VALUES(fog_enabled),fog_shapes=VALUES(fog_shapes),doodle_paths=VALUES(doodle_paths),
            doodle_corner_paths=VALUES(doodle_corner_paths),created_at=VALUES(created_at),updated_at=VALUES(updated_at)`,
          [mysqlRoomId, String(saved.name || sceneName).slice(0, 255), String(scene.mapUrl || '').slice(0, 512) || null,
            String(scene.mapName || '').slice(0, 255) || null, Number(scene.gridSize) || 50,
            Number(scene.gridOffsetX) || 0, Number(scene.gridOffsetY) || 0, !!scene.gridVisible,
            String(scene.gridColor || '#3a2e25').slice(0, 32), scene.snapToGrid !== false,
            scene.fitTokensToGrid !== false, String(scene.timeOfDay || 'morning').slice(0, 32),
            !!scene.playerDoodlingEnabled, scene.showTokenLabelsToPlayers !== false, scene.fogEnabled !== false,
            JSON.stringify(Array.isArray(scene.fogShapes) ? scene.fogShapes : []),
            JSON.stringify(Array.isArray(scene.doodlePaths) ? scene.doodlePaths : []),
            JSON.stringify(Array.isArray(scene.doodleCornerPaths) ? scene.doodleCornerPaths : []),
            legacyKey, new Date(Number(saved.savedAt) || Date.now()), new Date(Number(saved.savedAt) || Date.now())]
        );
        const sceneId = Number(sceneResult.insertId);
        const [oldEntities] = await connection.execute(
          `SELECT se.id,se.item_id FROM scene_scene_entities link
           JOIN scene_entities se ON se.id=link.scene_entity_id
           WHERE link.scene_id=?`, [sceneId]
        );
        for (const entity of oldEntities) await connection.execute('DELETE FROM scene_entities WHERE id=?', [entity.id]);
        for (const entity of oldEntities) {
          if (entity.item_id) await connection.execute('DELETE FROM items WHERE id=? AND room_id=?', [entity.item_id, mysqlRoomId]);
        }
        const tokens = Array.isArray(saved.tokens) ? saved.tokens.slice(-STATE_LIMITS.tokens) : [];
        const entityIds = new Map();
        for (let index = 0; index < tokens.length; index += 1) {
          const token = tokens[index] || {};
          let entityType = 'STATBLOCK';
          let statblockId = null;
          let itemId = null;
          if (token.kind === 'item') {
            entityType = 'ITEM';
            const [itemResult] = await connection.execute(
              `INSERT INTO items (name,description,is_container,visibility,room_id,created_by)
               VALUES (?,'',FALSE,'ROOM',?,1)`, [String(token.label || 'Item').slice(0, 255), mysqlRoomId]
            );
            itemId = Number(itemResult.insertId);
          } else {
            const legacyStatblockKey = token.kind === 'pc'
              ? `character:${token.characterName || token.label || ''}`
              : `npc:${token.npcId || ''}`;
            const [statblocks] = await connection.execute(
              `SELECT id FROM statblocks WHERE room_id=? AND
               (legacy_key=? OR (is_player=? AND name=?)) ORDER BY (legacy_key=?) DESC LIMIT 1`,
              [mysqlRoomId, legacyStatblockKey, token.kind === 'pc', String(token.characterName || token.label || '').slice(0, 255), legacyStatblockKey]
            );
            statblockId = statblocks[0] ? Number(statblocks[0].id) : null;
          }
          const tokenId = String(token.id || `token-${index}`).slice(0, 100);
          const [entityResult] = await connection.execute(
            `INSERT INTO scene_entities
              (room_id,entity_type,statblock_id,item_id,legacy_key,x_position,y_position,size_scale,size,
               visible,visible_to_players,image,name_override,pronouns_override,presentation,entity_state,created_by)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
            [mysqlRoomId, entityType, statblockId, itemId, `scene:${sceneId}:${index}`.slice(0, 140),
              Number(token.x) || 0, Number(token.y) || 0, Number(token.sizeScale) || 1, Number(token.size) || 44,
              token.visibleToPlayers !== false, token.visibleToPlayers !== false, String(token.imageUrl || '').slice(0, 512) || null,
              String(token.label || '').slice(0, 255) || null, String(token.pronouns || '').slice(0, 255) || null,
              JSON.stringify({ version: 1, kind: token.kind || 'npc' }), JSON.stringify({ version: 1, token })]
          );
          const entityId = Number(entityResult.insertId);
          entityIds.set(token.id, entityId);
          const initiativeEntry = (saved.initiative?.entries || []).find(entry => entry.tokenId === token.id);
          await connection.execute(
            `INSERT INTO scene_scene_entities (room_id,scene_id,scene_entity_id,initiative,ordering)
             VALUES (?,?,?,?,?)`,
            [mysqlRoomId, sceneId, entityId, initiativeEntry ? Number(initiativeEntry.value) || 0 : null, index]
          );
        }
        const initiative = saved.initiative || defaultState.initiative;
        await connection.execute(
          `INSERT INTO initiative_states (scene_id,round_number,current_index,entries) VALUES (?,?,?,?)
           ON DUPLICATE KEY UPDATE round_number=VALUES(round_number),current_index=VALUES(current_index),entries=VALUES(entries)`,
          [sceneId, Math.max(1, Number(initiative.round) || 1), Number(initiative.currentIndex) || 0,
            JSON.stringify(Array.isArray(initiative.entries) ? initiative.entries.slice(-STATE_LIMITS.initiativeEntries) : [])]
        );
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    }
    persistState();
    return true;
  }

  async function deleteSavedScene(sceneName) {
    if (mysqlPool) {
      const connection = await mysqlPool.getConnection();
      try {
        await connection.beginTransaction();
        const [scenes] = await connection.execute(
          'SELECT id FROM scenes WHERE room_id=? AND legacy_key=?', [mysqlRoomId, `saved:${sceneName}`.slice(0, 140)]
        );
        for (const scene of scenes) {
          const [entities] = await connection.execute(
            `SELECT se.id,se.item_id FROM scene_scene_entities link
             JOIN scene_entities se ON se.id=link.scene_entity_id WHERE link.scene_id=?`, [scene.id]
          );
          for (const entity of entities) await connection.execute('DELETE FROM scene_entities WHERE id=?', [entity.id]);
          for (const entity of entities) if (entity.item_id) {
            await connection.execute('DELETE FROM items WHERE id=? AND room_id=?', [entity.item_id, mysqlRoomId]);
          }
          await connection.execute('DELETE FROM scenes WHERE id=? AND room_id=?', [scene.id, mysqlRoomId]);
        }
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    }
    persistState();
    return true;
  }

  function normalizeJukebox(jukebox) {
    const seenUrls = new Set();
    const playlist = (Array.isArray(jukebox?.playlist) ? jukebox.playlist : [])
      .slice(-STATE_LIMITS.playlist)
      .map((track, index) => {
        if (!track || typeof track !== 'object') return null;
        const url = String(track.url || '').trim().slice(0, 512);
        if (!/^\/(?:music|uploads)\/[A-Za-z0-9._~%()+-]+$/.test(url) || seenUrls.has(url)) return null;
        seenUrls.add(url);
        return {
          id: String(track.id || `track-${index}`).slice(0, 140),
          title: String(track.title || 'Untitled track').trim().slice(0, 160) || 'Untitled track',
          url,
          source: String(track.source || 'Server').slice(0, 40)
        };
      })
      .filter(Boolean);
    const currentIndex = Number.isInteger(Number(jukebox?.currentIndex))
      ? Number(jukebox.currentIndex)
      : -1;
    state.jukebox = {
      playlist,
      currentIndex: playlist.length ? Math.max(-1, Math.min(playlist.length - 1, currentIndex)) : -1,
      isPlaying: !!jukebox?.isPlaying && playlist.length > 0,
      startedAt: Math.max(0, Number(jukebox?.startedAt) || 0),
      seek: Math.max(0, Number(jukebox?.seek) || 0)
    };
    return state.jukebox;
  }

  async function loadMysqlInitiative() {
    if (!mysqlSceneId) return;
    const [rows] = await mysqlPool.execute(
      'SELECT round_number,current_index,entries FROM initiative_states WHERE scene_id=?', [mysqlSceneId]
    );
    if (!rows.length) return;
    const entries = typeof rows[0].entries === 'string' ? JSON.parse(rows[0].entries) : rows[0].entries;
    state.initiative = {
      entries: Array.isArray(entries) ? entries.slice(-STATE_LIMITS.initiativeEntries) : [],
      round: Math.max(1, Number(rows[0].round_number) || 1),
      currentIndex: Number.isInteger(Number(rows[0].current_index)) ? Number(rows[0].current_index) : -1
    };
    if (state.initiative.currentIndex >= state.initiative.entries.length) {
      state.initiative.currentIndex = state.initiative.entries.length - 1;
    }
  }

  async function persistInitiative() {
    if (mysqlPool) {
      if (!mysqlSceneId) throw new Error('The current MySQL scene is missing; initiative cannot be saved.');
      const initiative = cloneJson(state.initiative);
      const write = initiativeWriteQueue.then(() => mysqlPool.execute(
        `INSERT INTO initiative_states (scene_id,round_number,current_index,entries) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE round_number=VALUES(round_number),current_index=VALUES(current_index),entries=VALUES(entries)`,
        [mysqlSceneId, Math.max(1, Number(initiative.round) || 1), Number(initiative.currentIndex) || 0,
          JSON.stringify(Array.isArray(initiative.entries) ? initiative.entries.slice(-STATE_LIMITS.initiativeEntries) : [])]
      ));
      initiativeWriteQueue = write.catch(() => {});
      await write;
    }
    persistState();
  }

  async function loadMysqlJukebox() {
    const [[roomRows], [songRows]] = await Promise.all([
      mysqlPool.execute('SELECT active_jukebox_song_id,jukebox_state FROM rooms WHERE id=?', [mysqlRoomId]),
      mysqlPool.execute('SELECT id,title,url,source,legacy_key FROM jukebox_songs WHERE room_id=? ORDER BY ordering,id', [mysqlRoomId])
    ]);
    const room = roomRows[0];
    if (!room) throw new Error(`MySQL room ${mysqlRoomId} disappeared while loading its jukebox.`);
    const jukeboxState = typeof room.jukebox_state === 'string' ? JSON.parse(room.jukebox_state) : room.jukebox_state;
    const playlist = songRows.map(row => ({
      id: String(row.legacy_key || `song-${row.id}`).slice(0, 140),
      title: String(row.title || 'Untitled track'),
      url: row.url || '',
      source: String(row.source || 'Server')
    }));
    const activeSongId = Number(room.active_jukebox_song_id) || null;
    const currentIndex = activeSongId
      ? songRows.findIndex(row => Number(row.id) === activeSongId)
      : -1;
    normalizeJukebox({ ...jukeboxState, playlist, currentIndex });
  }

  async function persistJukebox(replacePlaylist = false) {
    if (!mysqlPool) {
      persistState();
      return;
    }
    const jukebox = cloneJson(state.jukebox);
    const write = jukeboxWriteQueue.then(async () => {
      const connection = await mysqlPool.getConnection();
      try {
        await connection.beginTransaction();
        let songIds = [];
        if (replacePlaylist) {
          await connection.execute('DELETE FROM jukebox_songs WHERE room_id=?', [mysqlRoomId]);
          for (let ordering = 0; ordering < jukebox.playlist.length; ordering += 1) {
            const track = jukebox.playlist[ordering];
            const [result] = await connection.execute(
              `INSERT INTO jukebox_songs
                (room_id,title,artist,url,source,ordering,created_by,legacy_key)
               VALUES (?,?,NULL,?,?,?,1,?)`,
              [mysqlRoomId, track.title.slice(0, 255), track.url, String(track.source || 'Server').slice(0, 40),
                ordering, track.id.slice(0, 140)]
            );
            songIds.push(Number(result.insertId));
          }
        } else if (jukebox.playlist[jukebox.currentIndex]) {
          const selectedTrack = jukebox.playlist[jukebox.currentIndex];
          const [rows] = await connection.execute(
            'SELECT id FROM jukebox_songs WHERE room_id=? AND legacy_key=?',
            [mysqlRoomId, selectedTrack.id]
          );
          if (rows[0]) songIds[jukebox.currentIndex] = Number(rows[0].id);
        }
        const activeSongId = jukebox.currentIndex >= 0
          ? songIds[jukebox.currentIndex] || null
          : null;
        const playbackState = {
          currentIndex: jukebox.currentIndex,
          isPlaying: jukebox.isPlaying,
          startedAt: jukebox.startedAt,
          seek: jukebox.seek
        };
        await connection.execute(
          'UPDATE rooms SET active_jukebox_song_id=?,jukebox_state=? WHERE id=?',
          [activeSongId, JSON.stringify(playbackState), mysqlRoomId]
        );
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    });
    jukeboxWriteQueue = write.catch(() => {});
    await write;
    persistState();
  }

  function cleanNotification(notification, fallbackId) {
    if (!notification || typeof notification !== 'object') return null;
    const type = notification.type === 'question' ? 'question' : notification.type === 'safety' ? 'safety' : null;
    if (!type) return null;
    const id = String(notification.id || fallbackId || '').trim().slice(0, 140);
    if (!id) return null;
    const question = type === 'question'
      ? String(notification.question || '').trim().slice(0, 1200)
      : '';
    if (type === 'question' && !question) return null;
    const senderName = type === 'question' && !notification.anonymous
      ? String(notification.senderName || '').trim().slice(0, 80) || 'Player'
      : null;
    return {
      id,
      type,
      createdAt: Number(notification.createdAt) || Date.now(),
      read: !!notification.read,
      anonymous: type === 'safety' || !!notification.anonymous,
      senderName,
      question
    };
  }

  function normalizeNotifications(notifications) {
    const seen = new Set();
    state.notifications = (Array.isArray(notifications) ? notifications : [])
      .slice(0, 100)
      .map((notification, index) => cleanNotification(notification, `notification_${index}`))
      .filter(notification => {
        if (!notification || seen.has(notification.id)) return false;
        seen.add(notification.id);
        return true;
      });
    return state.notifications;
  }

  async function loadMysqlNotifications() {
    const [rows] = await mysqlPool.execute(
      `SELECT notification_key,notification_type,payload,created_at
       FROM notifications WHERE room_id=? ORDER BY created_at DESC,notification_key DESC LIMIT 100`,
      [mysqlRoomId]
    );
    const notifications = rows.map(row => {
      const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
      const notification = payload?.notification || payload || {};
      return {
        ...notification,
        id: row.notification_key,
        type: row.notification_type === 'SAFETY' ? 'safety' : 'question',
        createdAt: row.created_at instanceof Date ? row.created_at.getTime() : Number(row.created_at) || Date.now()
      };
    });
    normalizeNotifications(notifications);
    lastPersistedNotifications = cloneJson(state.notifications);
  }

  async function persistNotifications() {
    if (mysqlPool) {
      normalizeNotifications(state.notifications);
      const notificationsToPersist = cloneJson(state.notifications);
      const write = notificationWriteQueue.then(async () => {
        const connection = await mysqlPool.getConnection();
        try {
          await connection.beginTransaction();
          await connection.execute('DELETE FROM notifications WHERE room_id=?', [mysqlRoomId]);
          for (const notification of notificationsToPersist) {
            await connection.execute(
              `INSERT INTO notifications
                (room_id,notification_key,recipient_user_id,notification_type,payload,created_at,expires_at)
               VALUES (?,?,NULL,?,?,?,NULL)`,
              [mysqlRoomId, notification.id, notification.type === 'safety' ? 'SAFETY' : 'QUESTION',
                JSON.stringify({ version: 1, notification }), new Date(notification.createdAt)]
            );
          }
          await connection.commit();
          lastPersistedNotifications = cloneJson(notificationsToPersist);
        } catch (error) {
          await connection.rollback();
          if (lastPersistedNotifications
            && JSON.stringify(state.notifications) === JSON.stringify(notificationsToPersist)) {
            state.notifications = cloneJson(lastPersistedNotifications);
          }
          throw error;
        } finally {
          connection.release();
        }
      });
      notificationWriteQueue = write.catch(() => {});
      await write;
    }
    persistState();
  }

  function cleanAttacks(attacks) {
    if (!Array.isArray(attacks)) return [];
    return attacks.slice(0, 60).map(attack => ({
      id: String(attack?.id || '').slice(0, 140),
      name: String(attack?.name || '').trim().slice(0, 100),
      bonus: String(attack?.bonus || '').trim().slice(0, 30),
      damage: String(attack?.damage || '').trim().slice(0, 80),
      details: String(attack?.details || '').trim().slice(0, 1200),
      source: String(attack?.source || '').trim().slice(0, 80)
    })).filter(attack => attack.name);
  }

  function cleanReactions(reactions) {
    if (!Array.isArray(reactions)) return [];
    return reactions.slice(0, 80).map((reaction, index) => ({
      id: String(reaction?.id || `reaction-${index}`).slice(0, 140),
      name: String(reaction?.name || '').trim().slice(0, 100),
      trigger: String(reaction?.trigger || '').trim().slice(0, 1200),
      effect: String(reaction?.effect || '').trim().slice(0, 3000),
      resource: String(reaction?.resource || '').trim().slice(0, 300),
      requirement: String(reaction?.requirement || '').trim().slice(0, 300),
      source: String(reaction?.source || '').trim().slice(0, 160)
    })).filter(reaction => reaction.name);
  }

  function cleanFeatureUses(features) {
    if (!Array.isArray(features)) return [];
    const seen = new Set();
    return features.slice(0, 80).map((feature, index) => {
      const requestedId = String(feature?.id || `feature-${index}`).slice(0, 140);
      let id = requestedId || `feature-${index}`;
      if (seen.has(id)) id = `feature-${index}-${Math.random().toString(36).slice(2, 7)}`;
      seen.add(id);
      const max = Math.max(0, Math.min(999, Math.floor(Number(feature?.max) || 0)));
      const reset = ['long-rest', 'short-rest', 'manual'].includes(String(feature?.reset || '').trim())
        ? String(feature.reset).trim()
        : 'long-rest';
      return {
        id,
        name: String(feature?.name || '').trim().slice(0, 100),
        max,
        remaining: Math.max(0, Math.min(max, Math.floor(Number(feature?.remaining) || 0))),
        reset
      };
    }).filter(feature => feature.name);
  }

  function cleanSpells(spells) {
    if (!Array.isArray(spells)) return [];
    return spells.slice(0, 300).map((spell, index) => {
      const cleaned = {
        id: String(spell?.id || `spell-${index}`).slice(0, 140),
        name: String(spell?.name || '').trim().slice(0, 100),
        level: Math.max(0, Math.min(9, Number(spell?.level) || 0)),
        school: String(spell?.school || '').trim().slice(0, 80),
        range: String(spell?.range || '').trim().slice(0, 160),
        castingTime: String(spell?.castingTime || '').trim().slice(0, 160),
        duration: String(spell?.duration || '').trim().slice(0, 160),
        components: String(spell?.components || '').trim().slice(0, 500),
        attack: String(spell?.attack || '').trim().slice(0, 160),
        healing: String(spell?.healing || '').trim().slice(0, 160),
        damage: String(spell?.damage || '').trim().slice(0, 160),
        effect: String(spell?.effect || '').trim().slice(0, 3000),
        source: String(spell?.source || '').trim().slice(0, 80)
      };
      if (typeof spell?.prepared === 'boolean') cleaned.prepared = spell.prepared;
      if (spell?.concentration === true) cleaned.concentration = true;
      if (spell?.alwaysPrepared === true) cleaned.alwaysPrepared = true;
      return cleaned;
    }).filter(spell => spell.name);
  }

  function cleanNpcSheet(sheet) {
    if (!sheet || typeof sheet !== 'object') return null;
    const fields = {};
    Object.entries(sheet.fields && typeof sheet.fields === 'object' ? sheet.fields : {}).slice(0, 500).forEach(([key, value]) => {
      const safeKey = String(key).slice(0, 100);
      const maximumLength = safeKey === 'spell-list' ? 250000 : 12000;
      fields[safeKey] = typeof value === 'boolean' ? value : String(value ?? '').slice(0, maximumLength);
    });
    return {
      name: String(sheet.name || fields.name || '').trim().slice(0, 100),
      pronouns: cleanPronouns(sheet.pronouns ?? fields.pronouns),
      portraitUrl: cleanLocalUploadUrl(sheet.portraitUrl),
      challenge: String(sheet.challenge || '').trim().slice(0, 20),
      species: String(sheet.species || '').slice(0, 100),
      race: String(sheet.race || '').slice(0, 100),
      subrace: String(sheet.subrace || '').slice(0, 100),
      charClass: String(sheet.charClass || '').slice(0, 100),
      subclass: String(sheet.subclass || '').slice(0, 100),
      level: Math.max(1, Math.min(20, Number(sheet.level) || 1)),
      hp: Math.max(0, Math.min(9999, Number(sheet.hp) || 0)),
      maxHp: Math.max(1, Math.min(9999, Number(sheet.maxHp) || 1)),
      tempHp: Math.max(0, Math.min(9999, Number(sheet.tempHp) || 0)),
      ac: Math.max(0, Math.min(99, Number(sheet.ac) || 10)),
      initiativeModifier: Math.max(-99, Math.min(99, Number(sheet.initiativeModifier) || 0)),
      speed: String(sheet.speed || '').slice(0, 160),
      abilities: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(ability => [
        ability, Math.max(1, Math.min(30, Number(sheet.abilities?.[ability]) || 10))
      ])),
      saves: sheet.saves && typeof sheet.saves === 'object' ? cloneJson(sheet.saves) : {},
      skills: sheet.skills && typeof sheet.skills === 'object' ? cloneJson(sheet.skills) : {},
      attacks: cleanAttacks(sheet.attacks),
      reactions: cleanReactions(sheet.reactions),
      spells: cleanSpells(sheet.spells),
      spellcasting: {
        className: String(sheet.spellcasting?.className || '').slice(0, 100),
        ability: String(sheet.spellcasting?.ability || '').slice(0, 20),
        saveDc: Math.max(0, Math.min(99, Number(sheet.spellcasting?.saveDc) || 0)),
        attackBonus: Math.max(-99, Math.min(99, Number(sheet.spellcasting?.attackBonus) || 0))
      },
      inventory: cleanInventory(sheet.inventory),
      notes: String(sheet.notes || '').slice(0, 12000),
      fields
    };
  }

  function normalizeNpc(npc) {
    if (!npc || typeof npc !== 'object') return null;
    npc.id = String(npc.id || (`npc_${Date.now()}${Math.random().toString(36).slice(2, 7)}`)).slice(0, 120);
    npc.name = String(npc.name || npc.label || 'Unnamed NPC').trim().slice(0, 100) || 'Unnamed NPC';
    npc.pronouns = cleanPronouns(npc.pronouns ?? npc.sheet?.pronouns ?? npc.sheet?.fields?.pronouns);
    npc.imageUrl = cleanLocalUploadUrl(npc.imageUrl);
    npc.maxHp = Math.max(1, Math.min(9999, Number(npc.maxHp ?? npc.hp) || 10));
    npc.hp = Math.max(0, Math.min(npc.maxHp, Number(npc.hp) || 0));
    npc.tempHp = Math.max(0, Math.min(9999, Number(npc.tempHp) || 0));
    npc.ac = Math.max(0, Math.min(99, Number(npc.ac) || 10));
    npc.initiativeModifier = Math.max(-99, Math.min(99, Number(npc.initiativeModifier) || 0));
    npc.tokenScale = Math.max(0.35, Math.min(3, Number(npc.tokenScale ?? npc.sizeScale) || 1));
    npc.attacks = cleanAttacks(npc.attacks);
    npc.reactions = cleanReactions(npc.reactions || npc.sheet?.reactions);
    npc.spells = cleanSpells(npc.spells || npc.sheet?.spells);
    const spellSaveDcRaw = npc.sheet?.fields?.['spell-dc'] ?? npc.spellcasting?.saveDc;
    const spellAttackRaw = npc.sheet?.fields?.['spell-attack'] ?? npc.spellcasting?.attackBonus;
    npc.spellcasting = {
      className: String(npc.spellcasting?.className || npc.sheet?.spellcasting?.className || '').slice(0, 100),
      ability: String(npc.spellcasting?.ability || npc.sheet?.spellcasting?.ability || '').slice(0, 20),
      saveDc: spellSaveDcRaw === '' || spellSaveDcRaw === undefined || spellSaveDcRaw === null
        ? null
        : Math.max(0, Math.min(99, Number(spellSaveDcRaw) || 0)),
      attackBonus: spellAttackRaw === '' || spellAttackRaw === undefined || spellAttackRaw === null
        ? null
        : Math.max(-99, Math.min(99, Number(spellAttackRaw) || 0))
    };
    npc.sheet = cleanNpcSheet(npc.sheet);
    if (npc.sheet) {
      npc.sheet.pronouns = npc.pronouns;
      npc.sheet.fields.pronouns = npc.pronouns;
    }
    npc.notes = String(npc.notes || '').slice(0, 4000);
    const combat = npc.combat && typeof npc.combat === 'object' ? npc.combat : {};
    const spellSlots = {};
    for (let level = 1; level <= 9; level += 1) {
      const stored = combat.spellSlots?.[level] || combat.spellSlots?.[String(level)] || {};
      const total = Math.max(0, Math.min(99, Number(stored.total ?? npc.sheet?.fields?.[`spell-slots-${level}`]) || 0));
      spellSlots[level] = {
        total,
        used: Math.max(0, Math.min(total, Number(stored.used ?? npc.sheet?.fields?.[`spell-used-${level}`]) || 0))
      };
    }
    npc.combat = {
      conditions: Array.isArray(combat.conditions) ? combat.conditions.filter(condition => CONDITIONS.has(condition)) : [],
      concentration: !!combat.concentration,
      exhaustion: Math.max(0, Math.min(6, Number(combat.exhaustion) || 0)),
      reactionAvailable: combat.reactionAvailable !== false,
      featureUses: cleanFeatureUses(combat.featureUses),
      spellSlots
    };
    return npc;
  }

  function npcFromToken(token) {
    return normalizeNpc({
      id: token.npcId || (`npc_${token.id}`),
      name: token.label,
      pronouns: token.pronouns,
      imageUrl: token.imageUrl,
      hp: token.hp,
      maxHp: token.maxHp,
      tempHp: token.tempHp,
      ac: token.ac,
      initiativeModifier: token.initiativeModifier,
      tokenScale: token.sizeScale,
      attacks: token.attacks,
      reactions: token.reactions,
      spells: token.spells,
      spellcasting: token.spellcasting,
      notes: token.notes,
      combat: token.combat
    });
  }

  function normalizeToken(token) {
    if (!token || typeof token !== 'object') return null;
    token.id = String(token.id || (`t${Date.now()}${Math.random().toString(36).slice(2, 7)}`)).slice(0, 140);
    token.kind = ['pc', 'npc', 'item'].includes(token.kind) ? token.kind : 'npc';
    token.label = String(token.label || 'Token').trim().slice(0, 100) || 'Token';
    token.pronouns = token.kind === 'item' ? '' : cleanPronouns(token.pronouns);
    token.imageUrl = cleanLocalUploadUrl(token.imageUrl);
    token.size = Math.max(18, Math.min(180, Number(token.size) || 44));
    token.sizeScale = Math.max(0.35, Math.min(3, Number(token.sizeScale) || 1));
    if (token.coordinateMode !== 'center') {
      token.x = (Number(token.x) || 0) + 22;
      token.y = (Number(token.y) || 0) + 22;
      token.coordinateMode = 'center';
    } else {
      token.x = Number(token.x) || 0;
      token.y = Number(token.y) || 0;
    }
    token.visibleToPlayers = token.visibleToPlayers !== false;
    if (token.kind === 'item') {
      token.hp = null;
      token.maxHp = null;
      token.tempHp = 0;
    } else {
      token.maxHp = Math.max(1, Math.min(9999, Number(token.maxHp ?? token.hp) || 10));
      token.hp = Math.max(0, Math.min(token.maxHp, Number(token.hp) || 0));
      token.tempHp = Math.max(0, Math.min(9999, Number(token.tempHp) || 0));
    }
    if (token.kind === 'npc') {
      token.npcId = String(token.npcId || (`npc_${token.id}`)).slice(0, 120);
      const npc = normalizeNpc({
        ...token,
        id: token.npcId,
        name: token.label,
        reactions: token.reactions || state.npcs?.[token.npcId]?.reactions
      });
      token.pronouns = npc.pronouns;
      token.ac = npc.ac;
      token.initiativeModifier = npc.initiativeModifier;
      token.attacks = npc.attacks;
      token.reactions = npc.reactions;
      token.spells = npc.spells;
      token.spellcasting = npc.spellcasting;
      token.notes = npc.notes;
      token.combat = npc.combat;
    }
    return token;
  }

  function syncNpcRosterFromTokens(tokens, overwrite = false) {
    (tokens || []).filter(token => token.kind === 'npc').forEach(token => {
      normalizeToken(token);
      const fromToken = npcFromToken(token);
      const existing = state.npcs[fromToken.id];
      if (overwrite || !existing) state.npcs[fromToken.id] = normalizeNpc({ ...existing, ...fromToken, sheet: existing?.sheet || null });
    });
  }

  function syncNpcFromToken(token) {
    if (token?.kind === 'npc') {
      const existing = state.npcs[token.npcId];
      state.npcs[token.npcId] = normalizeNpc({ ...existing, ...npcFromToken(token), sheet: existing?.sheet || null });
    }
  }

  function applyNpcToToken(npc, token) {
    normalizeNpc(npc);
    token.npcId = npc.id;
    token.label = npc.name;
    token.pronouns = npc.pronouns;
    token.kind = 'npc';
    token.imageUrl = npc.imageUrl;
    token.sizeScale = Math.max(0.35, Math.min(3, Number(token.sizeScale ?? npc.tokenScale) || 1));
    token.hp = npc.hp;
    token.maxHp = npc.maxHp;
    token.tempHp = npc.tempHp;
    token.ac = npc.ac;
    token.initiativeModifier = npc.initiativeModifier;
    token.attacks = cloneJson(npc.attacks);
    token.reactions = cloneJson(npc.reactions);
    token.spells = cloneJson(npc.spells);
    token.spellcasting = cloneJson(npc.spellcasting);
    token.notes = npc.notes;
    token.combat = cloneJson(npc.combat);
    return normalizeToken(token);
  }

  function normalizeCharacter(character) {
    if (!character.fields || typeof character.fields !== 'object') character.fields = {};
    character.portraitUrl = cleanLocalUploadUrl(character.portraitUrl);
    character.inventory = cleanInventory(character.inventory);
    character.reactions = cleanReactions(character.reactions);
    character.pronouns = cleanPronouns(character.pronouns ?? character.fields.pronouns);
    character.fields.pronouns = character.pronouns;
    character.hp = Math.max(0, Number(character.hp ?? character.fields.hp) || 0);
    character.maxHp = Math.max(0, Number(character.maxHp ?? character.fields.maxhp) || 0);
    character.tempHp = Math.max(0, Number(character.tempHp ?? character.fields.temphp) || 0);
    const previous = character.combat && typeof character.combat === 'object' ? character.combat : {};
    const rageMaxUses = barbarianRageMaxUses(character.level ?? character.fields.level);
    const rage = previous.rage && typeof previous.rage === 'object' ? previous.rage : {};
    const successes = previous.deathSaves?.successes ?? [1, 2, 3].filter(i => character.fields[`death-success-${i}`]).length;
    const failures = previous.deathSaves?.failures ?? [1, 2, 3].filter(i => character.fields[`death-failure-${i}`]).length;
    const spellSlots = {};
    for (let level = 1; level <= 9; level += 1) {
      const stored = previous.spellSlots?.[level] || previous.spellSlots?.[String(level)] || {};
      const total = Math.max(0, Number(stored.total ?? character.fields[`spell-slots-${level}`]) || 0);
      spellSlots[level] = {
        total,
        used: Math.max(0, Math.min(total, Number(stored.used ?? character.fields[`spell-used-${level}`]) || 0))
      };
    }
    character.combat = {
      conditions: Array.isArray(previous.conditions) ? previous.conditions.filter(condition => CONDITIONS.has(condition)) : [],
      concentration: !!previous.concentration,
      exhaustion: Math.max(0, Math.min(6, Number(previous.exhaustion) || 0)),
      deathSaves: {
        successes: Math.max(0, Math.min(3, Number(successes) || 0)),
        failures: Math.max(0, Math.min(3, Number(failures) || 0))
      },
      stable: !!previous.stable,
      dead: !!previous.dead,
      reactionAvailable: previous.reactionAvailable !== false,
      rage: {
        active: barbarianCharacter(character) && !characterWearsHeavyArmor(character) && rage.active === true,
        used: Math.max(0, Math.min(rageMaxUses, Number(rage.used) || 0)),
        maxUses: rageMaxUses
      },
      featureUses: cleanFeatureUses(previous.featureUses),
      spellSlots
    };
    syncCombatFields(character);
    return character;
  }

  function barbarianCharacter(character) {
    return String(character?.charClass || character?.fields?.class || '').trim().toLowerCase() === 'barbarian';
  }

  function characterWearsHeavyArmor(character) {
    return String(character?.fields?.['ac-method'] || '').trim().toLowerCase() === 'heavy';
  }

  function barbarianRageMaxUses(level) {
    const value = Number(level) || 1;
    if (value >= 17) return 6;
    if (value >= 12) return 5;
    if (value >= 6) return 4;
    if (value >= 3) return 3;
    return 2;
  }

  function barbarianRageDamageBonus(level) {
    const value = Number(level) || 1;
    return value >= 16 ? 4 : value >= 9 ? 3 : 2;
  }

  function syncCombatFields(character) {
    const combat = character.combat;
    character.fields.hp = String(character.hp);
    character.fields.maxhp = String(character.maxHp);
    character.fields.temphp = String(character.tempHp);
    for (let i = 1; i <= 3; i += 1) {
      character.fields[`death-success-${i}`] = i <= combat.deathSaves.successes;
      character.fields[`death-failure-${i}`] = i <= combat.deathSaves.failures;
    }
    for (let level = 1; level <= 9; level += 1) {
      character.fields[`spell-slots-${level}`] = String(combat.spellSlots[level].total);
      character.fields[`spell-used-${level}`] = String(combat.spellSlots[level].used);
    }
  }

  function normalizeSavedScenes() {
    const normalized = {};
    Object.entries(state.savedScenes || {})
      .sort(([, left], [, right]) => (Number(right?.savedAt) || 0) - (Number(left?.savedAt) || 0))
      .slice(0, STATE_LIMITS.savedScenes)
      .forEach(([fallbackName, saved]) => {
      if (!saved || typeof saved !== 'object') return;
      const name = String(saved.name || fallbackName).trim().slice(0, 80);
      if (!name) return;
      const scene = { ...defaultState.scene, ...(saved.scene || {}) };
      scene.mapUrl = cleanLocalUploadUrl(scene.mapUrl);
      if (!Array.isArray(scene.doodlePaths)) scene.doodlePaths = [];
      if (!Array.isArray(scene.doodleCornerPaths)) scene.doodleCornerPaths = [];
      if (!Array.isArray(scene.fogShapes)) scene.fogShapes = [];
      const tokens = Array.isArray(saved.tokens) ? saved.tokens.slice(-STATE_LIMITS.tokens) : [];
      tokens.forEach(normalizeToken);
      const initiative = { ...defaultState.initiative, ...(saved.initiative || {}) };
      initiative.entries = Array.isArray(initiative.entries)
        ? initiative.entries.slice(-STATE_LIMITS.initiativeEntries)
        : [];
      normalized[name] = { name, savedAt: Number(saved.savedAt) || Date.now(), scene, tokens, initiative };
      syncNpcRosterFromTokens(tokens);
      });
    state.savedScenes = normalized;
    if (state.activeSceneName && !state.savedScenes[state.activeSceneName]) state.activeSceneName = null;
  }

  async function loadMysqlStatblocks() {
    const [rows] = await mysqlPool.execute(
      `SELECT sb.*,u.username AS owner_username FROM statblocks sb
       LEFT JOIN users u ON u.id=sb.user_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       ORDER BY sb.id`, [mysqlRoomId]
    );
    const jsonValue = value => {
      if (value == null) return null;
      if (typeof value !== 'string') return value;
      try { return JSON.parse(value); } catch { return value; }
    };
    const [linkedRows] = await mysqlPool.execute(
      `SELECT DISTINCT sa.statblock_id FROM statblock_actions sa
       JOIN statblocks sb ON sb.id=sa.statblock_id WHERE sb.room_id=?`, [mysqlRoomId]
    );
    const linkedStatblockIds = new Set(linkedRows.map(row => Number(row.statblock_id)));
    const [abilityRows] = await mysqlPool.execute(
      `SELECT sb.legacy_key,a.legacy_key AS ability_legacy_key,a.name,a.description,a.ordering,
        a.resets_on,a.max_charges,a.charges_used
       FROM abilities a JOIN statblocks sb ON sb.id=a.statblock_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       ORDER BY sb.id,a.ordering,a.id`, [mysqlRoomId]
    );
    const featureUsesByLegacyKey = new Map();
    for (const abilityRow of abilityRows) {
      const max = Math.max(0, Number(abilityRow.max_charges) || 0);
      const reset = String(abilityRow.resets_on || '').toLowerCase().replace('_', '-');
      const feature = {
        id: String(abilityRow.ability_legacy_key || `ability-${abilityRow.ordering}`),
        name: String(abilityRow.name || ''),
        max,
        remaining: Math.max(0, Math.min(max, max - (Number(abilityRow.charges_used) || 0))),
        reset: ['long-rest', 'short-rest', 'manual'].includes(reset) ? reset : max > 0 ? 'long-rest' : 'manual'
      };
      const list = featureUsesByLegacyKey.get(abilityRow.legacy_key) || [];
      list.push(feature);
      featureUsesByLegacyKey.set(abilityRow.legacy_key, list);
    }
    const [proficiencyRows] = await mysqlPool.execute(
      `SELECT sb.legacy_key,LOWER(s.name) AS proficiency_key,ss.proficiency,'skill' AS proficiency_type
       FROM statblock_skills ss JOIN statblocks sb ON sb.id=ss.statblock_id
       JOIN skills s ON s.id=ss.skill_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       UNION ALL
       SELECT sb.legacy_key,LOWER(st.name) AS proficiency_key,stj.proficiency,'save' AS proficiency_type
       FROM statblock_saving_throws stj JOIN statblocks sb ON sb.id=stj.statblock_id
       JOIN saving_throws st ON st.id=stj.saving_throw_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')`,
      [mysqlRoomId, mysqlRoomId]
    );
    const skillKeyByName = new Map(Object.entries(SKILL_NAMES).map(([key, name]) => [name.toLowerCase(), key]));
    const abilityKeyByName = new Map(Object.entries(ABILITY_NAMES).map(([key, name]) => [name.toLowerCase(), key]));
    const proficienciesByLegacyKey = new Map();
    for (const proficiencyRow of proficiencyRows) {
      const record = proficienciesByLegacyKey.get(proficiencyRow.legacy_key) || { skills: {}, saves: {} };
      const target = proficiencyRow.proficiency_type === 'skill' ? record.skills : record.saves;
      const key = proficiencyRow.proficiency_type === 'skill'
        ? skillKeyByName.get(proficiencyRow.proficiency_key)
        : abilityKeyByName.get(proficiencyRow.proficiency_key);
      if (key) target[key] = proficiencyRow.proficiency;
      proficienciesByLegacyKey.set(proficiencyRow.legacy_key, record);
    }
    const [traitRows] = await mysqlPool.execute(
      `SELECT sb.legacy_key,LOWER(dt.name) AS trait_name,sdt.trait,'damage' AS trait_kind
       FROM statblock_damage_traits sdt JOIN statblocks sb ON sb.id=sdt.statblock_id
       JOIN damage_types dt ON dt.id=sdt.damage_type_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       UNION ALL
       SELECT sb.legacy_key,LOWER(c.name) AS trait_name,'IMMUNITY' AS trait,'condition' AS trait_kind
       FROM statblock_condition_immunities sci JOIN statblocks sb ON sb.id=sci.statblock_id
       JOIN conditions c ON c.id=sci.condition_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')`,
      [mysqlRoomId, mysqlRoomId]
    );
    const traitsByLegacyKey = new Map();
    for (const traitRow of traitRows) {
      const record = traitsByLegacyKey.get(traitRow.legacy_key) || { vulnerabilities: [], resistances: [], immunities: [], conditions: [] };
      if (traitRow.trait_kind === 'condition') record.conditions.push(traitRow.trait_name);
      else {
        const trait = String(traitRow.trait).toLowerCase();
        const target = trait === 'vulnerability' ? 'vulnerabilities' : `${trait}s`;
        if (Array.isArray(record[target])) record[target].push(traitRow.trait_name);
      }
      traitsByLegacyKey.set(traitRow.legacy_key, record);
    }
    const [inventoryLinkRows] = await mysqlPool.execute(
      `SELECT DISTINCT si.statblock_id FROM statblock_items si
       JOIN statblocks sb ON sb.id=si.statblock_id WHERE sb.room_id=?`, [mysqlRoomId]
    );
    const linkedInventoryStatblockIds = new Set(inventoryLinkRows.map(row => Number(row.statblock_id)));
    const characters = {};
    const npcs = {};
    for (const row of rows) {
      const legacyKey = String(row.legacy_key || '');
      const legacyData = jsonValue(row.legacy_data) || {};
      const fields = jsonValue(row.sheet_fields) || {};
      const reactions = jsonValue(row.reactions) || [];
      const combat = jsonValue(row.combat_state) || {};
      const abilities = {
        str: Number(row.str) || 10,
        dex: Number(row.dex) || 10,
        con: Number(row.con) || 10,
        int: Number(row.int_score) || 10,
        wis: Number(row.wis) || 10,
        cha: Number(row.cha) || 10
      };
      if (legacyKey.startsWith('character:') && row.is_player) {
        const source = legacyData.sourceCharacter || legacyData.character || {};
        const key = legacyKey.slice('character:'.length) || String(row.name);
        characters[key] = {
          ...source,
          name: String(row.name),
          portraitUrl: row.image || source.portraitUrl || null,
          hp: Number(row.current_hp) || 0,
          maxHp: Number(row.hp) || 0,
          tempHp: Number(row.temporary_hp) || 0,
          ac: row.ac == null ? source.ac : Number(row.ac),
          species: row.subtype || source.species || source.race || '',
          charClass: row.type || source.charClass || '',
          pronouns: String(row.pronouns || ''),
          level: row.level == null ? source.level : Number(row.level),
          initiativeModifier: row.initiative_modifier == null ? source.initiativeModifier : Number(row.initiative_modifier),
          speed: jsonValue(row.speed) ?? source.speed ?? null,
          abilities,
          fields,
          reactions,
          combat,
          ownerUsername: row.owner_username || null,
          ownerId: row.user_id == null ? null : Number(row.user_id)
        };
      } else if (legacyKey.startsWith('npc:') && !row.is_player) {
        const source = legacyData.sourceNpc || legacyData.npc || {};
        const key = legacyKey.slice('npc:'.length) || String(source.id || row.id);
        npcs[key] = {
          ...source,
          id: String(source.id || key),
          name: String(row.name),
          imageUrl: row.image || source.imageUrl || null,
          hp: Number(row.current_hp) || 0,
          maxHp: Number(row.hp) || 0,
          tempHp: Number(row.temporary_hp) || 0,
          ac: row.ac == null ? source.ac : Number(row.ac),
          pronouns: String(row.pronouns || ''),
          initiativeModifier: row.initiative_modifier == null ? source.initiativeModifier : Number(row.initiative_modifier),
          reactions,
          combat,
          sheet: {
            ...(source.sheet || {}),
            species: row.subtype || source.sheet?.species || '',
            charClass: row.type || source.sheet?.charClass || '',
            level: row.level == null ? source.sheet?.level : Number(row.level),
            speed: jsonValue(row.speed) ?? source.sheet?.speed ?? null,
            abilities,
            fields,
            reactions
          }
        };
      }
    }
    const [classRows] = await mysqlPool.execute(
      `SELECT sb.legacy_key,cc.name AS class_name,sc.name AS subclass_name,sbc.level
       FROM statblock_character_classes sbc JOIN statblocks sb ON sb.id=sbc.statblock_id
       JOIN character_classes cc ON cc.id=sbc.character_class_id
       LEFT JOIN subclasses sc ON sc.id=sbc.subclass_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       ORDER BY sb.id,sbc.character_class_id`, [mysqlRoomId]
    );
    for (const classRow of classRows) {
      if (classRow.legacy_key.startsWith('character:')) {
        const character = characters[classRow.legacy_key.slice('character:'.length)];
        if (!character) continue;
        character.charClass = String(classRow.class_name || '');
        character.subclass = String(classRow.subclass_name || '');
        character.level = Number(classRow.level) || character.level;
        character.fields.class = character.charClass;
        character.fields.subclass = character.subclass;
        character.fields.level = String(character.level);
      } else {
        const npc = npcs[classRow.legacy_key.slice('npc:'.length)];
        if (!npc) continue;
        npc.sheet.charClass = String(classRow.class_name || '');
        npc.sheet.subclass = String(classRow.subclass_name || '');
        npc.sheet.level = Number(classRow.level) || npc.sheet.level;
        npc.sheet.fields.class = npc.sheet.charClass;
        npc.sheet.fields.subclass = npc.sheet.subclass;
        npc.sheet.fields.level = String(npc.sheet.level);
      }
    }
    for (const [key, character] of Object.entries(characters)) {
      const traits = traitsByLegacyKey.get(`character:${key}`);
      if (!traits) continue;
      const fieldNames = {
        vulnerabilities: 'damage-vulnerabilities', resistances: 'damage-resistances',
        immunities: 'damage-immunities', conditions: 'condition-immunities'
      };
      for (const [kind, field] of Object.entries(fieldNames)) {
        if (!String(character.fields[field] || '').trim() && traits[kind].length) character.fields[field] = traits[kind].join(', ');
      }
    }
    for (const [key, npc] of Object.entries(npcs)) {
      const traits = traitsByLegacyKey.get(`npc:${key}`);
      if (!traits || !npc.sheet) continue;
      const fieldNames = {
        vulnerabilities: 'damage-vulnerabilities', resistances: 'damage-resistances',
        immunities: 'damage-immunities', conditions: 'condition-immunities'
      };
      for (const [kind, field] of Object.entries(fieldNames)) {
        if (!String(npc.sheet.fields[field] || '').trim() && traits[kind].length) npc.sheet.fields[field] = traits[kind].join(', ');
      }
    }
    for (const [key, character] of Object.entries(characters)) {
      const proficiencies = proficienciesByLegacyKey.get(`character:${key}`);
      if (proficiencies) {
        character.skills = { ...(character.skills || {}) };
        character.saves = { ...(character.saves || {}) };
        for (const [skill, proficiency] of Object.entries(proficiencies.skills)) {
          character.skills[skill] = {
            ...(character.skills[skill] || {}),
            proficient: proficiency !== 'NONE',
            expertise: proficiency === 'EXPERT'
          };
          character.fields[`skill-${skill}-prof`] = proficiency !== 'NONE';
          if (proficiency === 'EXPERT') character.fields[`skill-${skill}-expert`] = true;
        }
        for (const [ability, proficiency] of Object.entries(proficiencies.saves)) {
          character.saves[ability] = {
            ...(character.saves[ability] || {}),
            proficient: proficiency !== 'NONE',
            expertise: proficiency === 'EXPERT'
          };
          character.fields[`save-${ability}-prof`] = proficiency !== 'NONE';
        }
      }
    }
    for (const [key, npc] of Object.entries(npcs)) {
      const proficiencies = proficienciesByLegacyKey.get(`npc:${key}`);
      if (!proficiencies) continue;
      if (!npc.sheet) npc.sheet = {};
      npc.sheet.skills = { ...(npc.sheet.skills || {}) };
      npc.sheet.saves = { ...(npc.sheet.saves || {}) };
      for (const [skill, proficiency] of Object.entries(proficiencies.skills)) {
        npc.sheet.skills[skill] = {
          ...(npc.sheet.skills[skill] || {}),
          proficient: proficiency !== 'NONE',
          expertise: proficiency === 'EXPERT'
        };
      }
      for (const [ability, proficiency] of Object.entries(proficiencies.saves)) {
        npc.sheet.saves[ability] = {
          ...(npc.sheet.saves[ability] || {}),
          proficient: proficiency !== 'NONE',
          expertise: proficiency === 'EXPERT'
        };
      }
    }
    for (const [key, character] of Object.entries(characters)) {
      const linked = featureUsesByLegacyKey.get(`character:${key}`);
      if (linked) character.combat = { ...(character.combat || {}), featureUses: linked };
    }
    for (const [key, npc] of Object.entries(npcs)) {
      const linked = featureUsesByLegacyKey.get(`npc:${key}`);
      if (linked) npc.combat = { ...(npc.combat || {}), featureUses: linked };
    }
    const [spellcastingRows] = await mysqlPool.execute(
      `SELECT sb.legacy_key,sc.spellcasting_class,sc.spellcasting_ability,sc.save_dc,sc.attack_bonus,
        sc.slots_available,sc.slots_used,sc.statblock_id
       FROM spellcasting_details sc JOIN statblocks sb ON sb.id=sc.statblock_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       ORDER BY sc.id`, [mysqlRoomId]
    );
    const spellcastingByLegacyKey = new Map();
    for (const spellcastingRow of spellcastingRows) {
      const available = jsonValue(spellcastingRow.slots_available) || {};
      const used = jsonValue(spellcastingRow.slots_used) || {};
      const spellSlots = {};
      for (let level = 1; level <= 9; level += 1) {
        const key = String(level);
        spellSlots[level] = {
          total: Math.max(0, Number(available[key] ?? available[level]) || 0),
          used: Math.max(0, Number(used[key] ?? used[level]) || 0)
        };
      }
      spellcastingByLegacyKey.set(spellcastingRow.legacy_key, {
        spellcasting: {
          className: String(spellcastingRow.spellcasting_class || ''),
          ability: String(spellcastingRow.spellcasting_ability || '').toLowerCase(),
          saveDc: spellcastingRow.save_dc == null ? null : Number(spellcastingRow.save_dc),
          attackBonus: spellcastingRow.attack_bonus == null ? null : Number(spellcastingRow.attack_bonus)
        },
        spellSlots,
        statblockId: Number(spellcastingRow.statblock_id)
      });
    }
    const [spellRows] = await mysqlPool.execute(
      `SELECT sb.legacy_key,sp.legacy_key AS spell_legacy_key,sp.name,sp.spell_level,sp.school,
        sp.range_text,sp.casting_time,sp.duration,sp.attack,sp.healing,sp.damage,sp.components,
        sp.description,sp.concentration,sp.always_prepared,sp.prepared,sp.source
       FROM spells sp JOIN spellcasting_details sc ON sc.id=sp.spellcasting_detail_id
       JOIN statblocks sb ON sb.id=sc.statblock_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       ORDER BY sb.id,sp.id`, [mysqlRoomId]
    );
    const spellsByLegacyKey = new Map();
    for (const spellRow of spellRows) {
      const list = spellsByLegacyKey.get(spellRow.legacy_key) || [];
      list.push({
        id: String(spellRow.spell_legacy_key || `spell-${spellRow.name}`),
        name: String(spellRow.name || ''),
        level: Number(spellRow.spell_level) || 0,
        school: String(spellRow.school || ''),
        range: String(spellRow.range_text || ''),
        castingTime: String(spellRow.casting_time || ''),
        duration: String(spellRow.duration || ''),
        components: String(spellRow.components || ''),
        attack: String(spellRow.attack || ''),
        healing: String(spellRow.healing || ''),
        damage: String(spellRow.damage || ''),
        effect: String(spellRow.description || ''),
        source: String(spellRow.source || ''),
        concentration: !!spellRow.concentration,
        alwaysPrepared: !!spellRow.always_prepared,
        prepared: !!spellRow.prepared
      });
      spellsByLegacyKey.set(spellRow.legacy_key, list);
    }
    for (const [key, character] of Object.entries(characters)) {
      const legacyKey = `character:${key}`;
      const casting = spellcastingByLegacyKey.get(legacyKey);
      if (casting) {
        character.spellcasting = casting.spellcasting;
        character.combat = { ...(character.combat || {}), spellSlots: casting.spellSlots };
      }
      const linked = spellsByLegacyKey.get(legacyKey);
      if (linked) character.spells = linked;
    }
    for (const [key, npc] of Object.entries(npcs)) {
      const legacyKey = `npc:${key}`;
      const casting = spellcastingByLegacyKey.get(legacyKey);
      if (casting) {
        npc.spellcasting = casting.spellcasting;
        npc.combat = { ...(npc.combat || {}), spellSlots: casting.spellSlots };
        if (npc.sheet) npc.sheet.spellcasting = cloneJson(casting.spellcasting);
      }
      const linked = spellsByLegacyKey.get(legacyKey);
      if (linked) {
        npc.spells = linked;
        if (npc.sheet) npc.sheet.spells = cloneJson(linked);
      }
    }
    const [actionRows] = await mysqlPool.execute(
      `SELECT sb.legacy_key,a.id,a.name,a.description,a.attack_bonus,a.damage,a.legacy_data,
        sa.ordering,sa.overrides
       FROM statblock_actions sa JOIN statblocks sb ON sb.id=sa.statblock_id
       JOIN actions a ON a.id=sa.action_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       ORDER BY sb.id,sa.ordering,a.id`, [mysqlRoomId]
    );
    const attacksByLegacyKey = new Map();
    for (const actionRow of actionRows) {
      const definition = jsonValue(actionRow.legacy_data) || {};
      const overrides = jsonValue(actionRow.overrides) || {};
      const sourceAttack = definition.sourceAttack || {};
      const attack = {
        ...sourceAttack,
        id: String(overrides.attackId || sourceAttack.id || `action-${actionRow.id}`),
        name: String(actionRow.name || sourceAttack.name || 'Attack'),
        bonus: String(actionRow.attack_bonus || sourceAttack.bonus || ''),
        damage: String(actionRow.damage || sourceAttack.damage || ''),
        details: String(actionRow.description || sourceAttack.details || ''),
        source: String(overrides.source || sourceAttack.source || 'Server')
      };
      const list = attacksByLegacyKey.get(actionRow.legacy_key) || [];
      list.push(attack);
      attacksByLegacyKey.set(actionRow.legacy_key, list);
    }
    for (const [key, character] of Object.entries(characters)) {
      const linked = attacksByLegacyKey.get(`character:${key}`);
      if (linked) character.attacks = linked;
    }
    for (const [key, npc] of Object.entries(npcs)) {
      const linked = attacksByLegacyKey.get(`npc:${key}`);
      if (linked) {
        npc.attacks = linked;
        if (npc.sheet) npc.sheet.attacks = cloneJson(linked);
      }
    }
    const [inventoryRows] = await mysqlPool.execute(
      `SELECT sb.legacy_key,i.id,i.name,i.description,i.is_container,i.resets_on,i.charges,i.visibility,
        si.amount,si.location,si.ordering,si.usage_state,
        JSON_UNQUOTE(JSON_EXTRACT(parent_si.usage_state,'$.inventoryItem.id')) AS container_id
       FROM statblock_items si JOIN statblocks sb ON sb.id=si.statblock_id
       JOIN items i ON i.id=si.item_id
       LEFT JOIN statblock_items parent_si ON parent_si.id=si.container_statblock_item_id
       WHERE sb.room_id=? AND (sb.legacy_key LIKE 'character:%' OR sb.legacy_key LIKE 'npc:%')
       ORDER BY sb.id,si.ordering,si.id`, [mysqlRoomId]
    );
    const inventoryByLegacyKey = new Map();
    for (const inventoryRow of inventoryRows) {
      const usageState = jsonValue(inventoryRow.usage_state) || {};
      const storedItem = usageState.inventoryItem || {};
      const usage = storedItem.usage && typeof storedItem.usage === 'object' ? storedItem.usage : {};
      const max = Math.max(0, Number(usage.max ?? inventoryRow.charges) || 0);
      const resetsOn = String(usage.reset || inventoryRow.resets_on || '').toLowerCase().replace('_', '-');
      const item = {
        ...storedItem,
        id: String(storedItem.id || `item-${inventoryRow.id}`),
        name: String(inventoryRow.name || storedItem.name || 'Item'),
        description: String(inventoryRow.description || storedItem.description || ''),
        qty: Math.max(0, Number(inventoryRow.amount) || 0),
        location: inventoryRow.location === 'CARRIED' ? 'carried' : 'backpack',
        isContainer: !!inventoryRow.is_container,
        containerId: inventoryRow.container_id == null ? null : String(inventoryRow.container_id),
        usage: {
          max,
          remaining: Math.max(0, Math.min(max, Number(usage.remaining ?? max) || 0)),
          reset: ['long-rest', 'short-rest', 'manual'].includes(resetsOn) ? resetsOn : max > 0 ? 'long-rest' : 'manual'
        }
      };
      const list = inventoryByLegacyKey.get(inventoryRow.legacy_key) || [];
      list.push({ ordering: Number(inventoryRow.ordering) || 0, item });
      inventoryByLegacyKey.set(inventoryRow.legacy_key, list);
    }
    for (const entries of inventoryByLegacyKey.values()) entries.sort((left, right) => left.ordering - right.ordering);
    for (const [key, character] of Object.entries(characters)) {
      const linked = inventoryByLegacyKey.get(`character:${key}`);
      if (linked) character.inventory = linked.map(entry => entry.item);
    }
    for (const [key, npc] of Object.entries(npcs)) {
      const linked = inventoryByLegacyKey.get(`npc:${key}`);
      if (linked && npc.sheet) npc.sheet.inventory = linked.map(entry => entry.item);
    }
    legacyActionMigrationKeys = new Set();
    legacyInventoryMigrationKeys = new Set();
    legacySpellMigrationKeys = new Set();
    legacyAbilityMigrationKeys = new Set();
    legacyProficiencyMigrationKeys = new Set();
    legacyClassMigrationKeys = new Set();
    legacyTraitMigrationKeys = new Set();
    const persistedAbilityCounts = new Map();
    for (const abilityRow of abilityRows) {
      persistedAbilityCounts.set(abilityRow.legacy_key, (persistedAbilityCounts.get(abilityRow.legacy_key) || 0) + 1);
    }
    const persistedProficiencyCounts = new Map();
    for (const proficiencyRow of proficiencyRows) {
      if (proficiencyRow.proficiency === 'NONE') continue;
      persistedProficiencyCounts.set(proficiencyRow.legacy_key, (persistedProficiencyCounts.get(proficiencyRow.legacy_key) || 0) + 1);
    }
    const persistedTraitCounts = new Map();
    for (const traitRow of traitRows) {
      persistedTraitCounts.set(traitRow.legacy_key, (persistedTraitCounts.get(traitRow.legacy_key) || 0) + 1);
    }
    const persistedSpellcastingKeys = new Set(spellcastingRows.map(item => String(item.legacy_key)));
    const persistedSpellKeys = new Set(spellRows.map(item => String(item.legacy_key)));
    for (const row of rows) {
      const key = String(row.legacy_key || '');
      const record = key.startsWith('character:')
        ? characters[key.slice('character:'.length)]
        : npcs[key.slice('npc:'.length)];
      if (!linkedStatblockIds.has(Number(row.id)) && Array.isArray(record?.attacks) && record.attacks.length) {
        legacyActionMigrationKeys.add(`${key.startsWith('character:') ? 'character' : 'npc'}:${key.slice(key.indexOf(':') + 1)}`);
      }
      const inventory = key.startsWith('character:') ? record?.inventory : record?.sheet?.inventory;
      if (!linkedInventoryStatblockIds.has(Number(row.id)) && Array.isArray(inventory) && inventory.length) {
        legacyInventoryMigrationKeys.add(`${key.startsWith('character:') ? 'character' : 'npc'}:${key.slice(key.indexOf(':') + 1)}`);
      }
      const legacySpellKey = `${key.startsWith('character:') ? 'character' : 'npc'}:${key.slice(key.indexOf(':') + 1)}`;
      const spells = Array.isArray(record?.spells) ? record.spells : record?.sheet?.spells;
      const spellcasting = record?.spellcasting || record?.sheet?.spellcasting || {};
      const spellSlots = record?.combat?.spellSlots || {};
      const storedLegacyData = jsonValue(row.legacy_data) || {};
      const storedSource = storedLegacyData.sourceCharacter || storedLegacyData.sourceNpc
        || storedLegacyData.character || storedLegacyData.npc || {};
      const storedSourceSheet = storedSource.sheet && typeof storedSource.sheet === 'object' ? storedSource.sheet : {};
      const storedSourceCombat = storedSource.combat && typeof storedSource.combat === 'object' ? storedSource.combat : {};
      const storedCombatState = jsonValue(row.combat_state) || {};
      const hasDuplicateSpellPayload = Object.prototype.hasOwnProperty.call(storedSource, 'spells')
        || Object.prototype.hasOwnProperty.call(storedSource, 'spellcasting')
        || Object.prototype.hasOwnProperty.call(storedSourceSheet, 'spells')
        || Object.prototype.hasOwnProperty.call(storedSourceSheet, 'spellcasting')
        || Object.prototype.hasOwnProperty.call(storedSourceCombat, 'spellSlots')
        || Object.prototype.hasOwnProperty.call(storedCombatState, 'spellSlots');
      const hasSlots = Object.values(spellSlots).some(slot => Number(slot?.total) > 0 || Number(slot?.used) > 0);
      const hasSpellcasting = !!(spellcasting.className || spellcasting.ability
        || spellcasting.saveDc != null || spellcasting.attackBonus != null || hasSlots);
      if (((Array.isArray(spells) && spells.length) && !persistedSpellKeys.has(key))
        || (hasSpellcasting && !persistedSpellcastingKeys.has(key)) || hasDuplicateSpellPayload) {
        legacySpellMigrationKeys.add(legacySpellKey);
      }
      const featureUses = Array.isArray(record?.combat?.featureUses) ? record.combat.featureUses : [];
      if (featureUses.length > (persistedAbilityCounts.get(key) || 0)) {
        legacyAbilityMigrationKeys.add(legacySpellKey);
      }
      const npcRecord = key.startsWith('npc:');
      const characterSkills = npcRecord ? (record?.sheet?.skills || {}) : (record?.skills || {});
      const characterSaves = npcRecord ? (record?.sheet?.saves || {}) : (record?.saves || {});
      const characterFields = npcRecord ? (record?.sheet?.fields || {}) : (record?.fields || {});
      const expectedProficiencies = Object.keys(SKILL_ABILITY_BY_KEY).reduce((count, skill) => (
        count + (proficiencyRank(characterSkills[skill], characterFields[`skill-${skill}-prof`]) === 'NONE' ? 0 : 1)
      ), 0) + Object.keys(ABILITY_NAMES).reduce((count, ability) => (
        count + (proficiencyRank(characterSaves[ability], characterFields[`save-${ability}-prof`]) === 'NONE' ? 0 : 1)
      ), 0);
      if (expectedProficiencies > (persistedProficiencyCounts.get(key) || 0)) {
        legacyProficiencyMigrationKeys.add(legacySpellKey);
      }
      const className = key.startsWith('character:')
        ? (record?.charClass || record?.fields?.class)
        : (record?.sheet?.charClass || record?.sheet?.fields?.class);
      if (String(className || '').trim() && !classRows.some(classRow => classRow.legacy_key === key)) {
        legacyClassMigrationKeys.add(legacySpellKey);
      }
      const expectedTraits = ['vulnerabilities', 'resistances', 'immunities']
        .reduce((count, kind) => count + knownNamesIn(statblockTraitValue(record, kind), DAMAGE_TYPE_NAMES).length, 0)
        + knownNamesIn(statblockTraitValue(record, 'conditions'), CONDITION_IMMUNITY_NAMES).length;
      if (expectedTraits > (persistedTraitCounts.get(key) || 0)) legacyTraitMigrationKeys.add(legacySpellKey);
    }
    state.characters = characters;
    state.npcs = npcs;
    lastPersistedCharacters = cloneJson(characters);
    lastPersistedNpcs = cloneJson(npcs);
  }

  async function persistMysqlStatblocks() {
    if (!mysqlPool) return;
    const characters = cloneJson(state.characters || {});
    const npcs = cloneJson(state.npcs || {});
    const previousCharacters = lastPersistedCharacters || {};
    const previousNpcs = lastPersistedNpcs || {};
    const changedCharacters = Object.entries(characters).filter(([key, value]) => (
      JSON.stringify(previousCharacters[key]) !== JSON.stringify(value)
      || legacyActionMigrationKeys.has(`character:${key}`)
      || legacyInventoryMigrationKeys.has(`character:${key}`)
      || legacySpellMigrationKeys.has(`character:${key}`)
      || legacyAbilityMigrationKeys.has(`character:${key}`)
      || legacyProficiencyMigrationKeys.has(`character:${key}`)
      || legacyClassMigrationKeys.has(`character:${key}`)
      || legacyTraitMigrationKeys.has(`character:${key}`)
    ));
    const removedCharacters = Object.keys(previousCharacters).filter(key => !Object.prototype.hasOwnProperty.call(characters, key));
    const changedNpcs = Object.entries(npcs).filter(([key, value]) => (
      JSON.stringify(previousNpcs[key]) !== JSON.stringify(value)
      || legacyActionMigrationKeys.has(`npc:${key}`)
      || legacyInventoryMigrationKeys.has(`npc:${key}`)
      || legacySpellMigrationKeys.has(`npc:${key}`)
      || legacyAbilityMigrationKeys.has(`npc:${key}`)
      || legacyProficiencyMigrationKeys.has(`npc:${key}`)
      || legacyClassMigrationKeys.has(`npc:${key}`)
      || legacyTraitMigrationKeys.has(`npc:${key}`)
    ));
    const removedNpcs = Object.keys(previousNpcs).filter(key => !Object.prototype.hasOwnProperty.call(npcs, key));
    if (!changedCharacters.length && !removedCharacters.length && !changedNpcs.length && !removedNpcs.length) return;

    const connection = await mysqlPool.getConnection();
    try {
      await connection.beginTransaction();
      const [presetRows] = await connection.execute(
        `SELECT id,legacy_data FROM actions WHERE visibility='ROOM' AND room_id=?`, [mysqlRoomId]
      );
      const attackDefinition = attack => ({
        name: String(attack?.name || '').trim().slice(0, 100),
        bonus: String(attack?.bonus || '').trim().slice(0, 30),
        damage: String(attack?.damage || '').trim().slice(0, 80),
        details: String(attack?.details || '').trim().slice(0, 1200),
        source: String(attack?.source || '').trim().slice(0, 80)
      });
      const definitionKey = attack => JSON.stringify(attackDefinition(attack));
      const actionByDefinition = new Map();
      for (const preset of presetRows) {
        let legacyData = preset.legacy_data;
        if (typeof legacyData === 'string') {
          try { legacyData = JSON.parse(legacyData); } catch { legacyData = null; }
        }
        if (legacyData?.sourceAttack) actionByDefinition.set(definitionKey(legacyData.sourceAttack), Number(preset.id));
      }
      const [inventoryDefinitionRows] = await connection.execute(
        `SELECT DISTINCT i.id,i.name,i.description,i.is_container,i.charges,i.resets_on FROM items i
         JOIN statblock_items si ON si.item_id=i.id
         JOIN statblocks sb ON sb.id=si.statblock_id
         WHERE sb.room_id=? AND i.visibility='ROOM' AND i.room_id=?`, [mysqlRoomId, mysqlRoomId]
      );
      const inventoryDefinitionKey = item => {
        const usage = item?.usage && typeof item.usage === 'object' ? item.usage : {};
        const reset = String(usage.reset || item?.resetsOn || item?.resets_on || '').toLowerCase().replace('_', '-');
        return JSON.stringify({
          name: String(item?.name || '').trim().toLowerCase(),
          description: String(item?.description || '').trim(),
          isContainer: !!(item?.isContainer ?? item?.is_container),
          charges: Math.max(0, Number(usage.max ?? item?.charges) || 0),
          resetsOn: ['long-rest', 'short-rest', 'manual'].includes(reset) ? reset : 'manual'
        });
      };
      const itemByDefinition = new Map(inventoryDefinitionRows.map(item => [inventoryDefinitionKey(item), Number(item.id)]));
      const skillDefinitions = Object.entries(SKILL_ABILITY_BY_KEY).map(([key, ability]) => [SKILL_NAMES[key], ability]);
      const saveDefinitions = Object.entries(ABILITY_NAMES).map(([key, name]) => [name, key.toUpperCase()]);
      const upsertLookupDefinitions = async (table, definitions) => {
        const values = definitions.flat();
        const placeholders = definitions.map(() => '(?,?)').join(',');
        await connection.execute(
          `INSERT INTO ${table} (name,ability) VALUES ${placeholders} ON DUPLICATE KEY UPDATE ability=VALUES(ability)`, values
        );
        const names = definitions.map(([name]) => name);
        const [rows] = await connection.execute(
          `SELECT id,name FROM ${table} WHERE name IN (${names.map(() => '?').join(',')})`, names
        );
        return new Map(rows.map(row => [String(row.name), Number(row.id)]));
      };
      const skillIdByName = await upsertLookupDefinitions('skills', skillDefinitions);
      const savingThrowIdByName = await upsertLookupDefinitions('saving_throws', saveDefinitions);
      const classIdByName = new Map();
      const subclassIdByClassAndName = new Map();
      const getClassId = async className => {
        const normalizedName = String(className || '').trim().slice(0, 255);
        const key = normalizedName.toLowerCase();
        if (classIdByName.has(key)) return classIdByName.get(key);
        const [found] = await connection.execute(
          'SELECT id FROM character_classes WHERE room_id=? AND name=? ORDER BY id LIMIT 1', [mysqlRoomId, normalizedName]
        );
        if (found[0]) {
          classIdByName.set(key, Number(found[0].id));
          return Number(found[0].id);
        }
        const [result] = await connection.execute(
          'INSERT INTO character_classes (room_id,name,description,created_by) VALUES (?,?,\'\',1)',
          [mysqlRoomId, normalizedName]
        );
        const id = Number(result.insertId);
        classIdByName.set(key, id);
        return id;
      };
      const getSubclassId = async (classId, subclassName) => {
        const normalizedName = String(subclassName || '').trim().slice(0, 255);
        if (!normalizedName) return null;
        const key = `${classId}:${normalizedName.toLowerCase()}`;
        if (subclassIdByClassAndName.has(key)) return subclassIdByClassAndName.get(key);
        const [found] = await connection.execute(
          'SELECT id FROM subclasses WHERE class_id=? AND name=? ORDER BY id LIMIT 1', [classId, normalizedName]
        );
        if (found[0]) {
          subclassIdByClassAndName.set(key, Number(found[0].id));
          return Number(found[0].id);
        }
        const [result] = await connection.execute(
          'INSERT INTO subclasses (class_id,name,description,created_by) VALUES (?,?,\'\',1)',
          [classId, normalizedName]
        );
        const id = Number(result.insertId);
        subclassIdByClassAndName.set(key, id);
        return id;
      };
      const upsertNamedDefinitions = async (table, names) => {
        await connection.execute(
          `INSERT INTO ${table} (name) VALUES ${names.map(() => '(?)').join(',')}
           ON DUPLICATE KEY UPDATE name=VALUES(name)`, names
        );
        const [rows] = await connection.execute(
          `SELECT id,name FROM ${table} WHERE name IN (${names.map(() => '?').join(',')})`, names
        );
        return new Map(rows.map(row => [String(row.name).toLowerCase(), Number(row.id)]));
      };
      const damageTypeIdByName = await upsertNamedDefinitions('damage_types', DAMAGE_TYPE_NAMES);
      const conditionIdByName = await upsertNamedDefinitions('conditions', CONDITION_IMMUNITY_NAMES);
      for (const key of removedCharacters) {
        await connection.execute('DELETE FROM statblocks WHERE room_id=? AND legacy_key=?',
          [mysqlRoomId, `character:${key}`.slice(0, 140)]);
      }
      for (const key of removedNpcs) {
        await connection.execute('DELETE FROM statblocks WHERE room_id=? AND legacy_key=?',
          [mysqlRoomId, `npc:${key}`.slice(0, 140)]);
      }
      const upsert = async (kind, key, record) => {
        const isPlayer = kind === 'character';
        const legacyKey = `${isPlayer ? 'character' : 'npc'}:${key}`.slice(0, 140);
        const fields = isPlayer ? (record.fields || {}) : (record.sheet?.fields || {});
        const abilities = isPlayer ? (record.abilities || {}) : (record.sheet?.abilities || {});
        const reactions = record.reactions || record.sheet?.reactions || [];
        const combat = record.combat || {};
        const combatState = { ...combat };
        delete combatState.spellSlots;
        const legacySource = cloneJson(record);
        delete legacySource.spells;
        delete legacySource.spellcasting;
        if (legacySource.combat && typeof legacySource.combat === 'object') {
          delete legacySource.combat.spellSlots;
        }
        if (!isPlayer && legacySource.sheet && typeof legacySource.sheet === 'object') {
          delete legacySource.sheet.spells;
          delete legacySource.sheet.spellcasting;
        }
        const name = String(record.name || key).slice(0, 255);
        const image = String(isPlayer ? record.portraitUrl || '' : record.imageUrl || record.sheet?.portraitUrl || '').slice(0, 512) || null;
        const type = String(isPlayer ? record.charClass || '' : record.sheet?.charClass || '').slice(0, 127) || null;
        const subtype = String(isPlayer ? record.species || record.race || '' : record.sheet?.species || '').slice(0, 127) || null;
        const hp = String(record.maxHp ?? fields.maxhp ?? 0).slice(0, 64);
        const currentHp = Math.max(0, Number(record.hp) || 0);
        const temporaryHp = Math.max(0, Number(record.tempHp) || 0);
        const ac = record.ac == null ? null : Number(record.ac) || 0;
        const speed = JSON.stringify(isPlayer ? record.speed ?? null : record.sheet?.speed ?? record.speed ?? null);
        const stat = field => Math.max(-99, Math.min(999, Number(abilities[field] ?? fields[field]) || 10));
        const values = [Number(isPlayer), name, image, type, subtype, hp, currentHp, temporaryHp, ac, speed,
          stat('str'), stat('dex'), stat('con'), stat('int'), stat('wis'), stat('cha'),
          String(record.pronouns || '').slice(0, 60), record.level == null ? null : Number(record.level) || 0,
          Number(record.initiativeModifier) || 0, JSON.stringify(fields), JSON.stringify(reactions),
          JSON.stringify(combatState), JSON.stringify({ version: 1, [isPlayer ? 'sourceCharacter' : 'sourceNpc']: legacySource }),
          isPlayer && record.ownerUsername ? (await connection.execute('SELECT id FROM users WHERE username=? LIMIT 1', [record.ownerUsername]))[0][0]?.id || null : null,
          legacyKey];
        const [found] = await connection.execute('SELECT id FROM statblocks WHERE room_id=? AND legacy_key=?', [mysqlRoomId, legacyKey]);
        let statblockId;
        if (found[0]) {
          statblockId = Number(found[0].id);
          await connection.execute(
            `UPDATE statblocks SET is_player=?,name=?,image=?,type=?,subtype=?,hp=?,current_hp=?,temporary_hp=?,ac=?,speed=?,
              str=?,dex=?,con=?,int_score=?,wis=?,cha=?,pronouns=?,level=?,initiative_modifier=?,sheet_fields=?,reactions=?,
              combat_state=?,legacy_data=?,user_id=? WHERE room_id=? AND id=?`,
            [...values.slice(0, -1), mysqlRoomId, found[0].id]
          );
        } else {
          const [result] = await connection.execute(
            `INSERT INTO statblocks
              (room_id,is_player,name,image,type,subtype,hp,current_hp,temporary_hp,ac,speed,str,dex,con,int_score,wis,cha,
               pronouns,level,initiative_modifier,sheet_fields,reactions,combat_state,legacy_data,user_id,created_by,legacy_key)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`,
            [mysqlRoomId, ...values]
          );
          statblockId = Number(result.insertId);
        }
        await connection.execute('DELETE FROM statblock_character_classes WHERE statblock_id=?', [statblockId]);
        const className = String(isPlayer ? record.charClass || fields.class || '' : record.sheet?.charClass || fields.class || '').trim();
        if (className) {
          const subclassName = String(isPlayer ? record.subclass || fields.subclass || '' : record.sheet?.subclass || fields.subclass || '').trim();
          const classId = await getClassId(className);
          const subclassId = await getSubclassId(classId, subclassName);
          const level = Math.max(1, Math.min(20, Number(isPlayer ? record.level : record.sheet?.level) || 1));
          await connection.execute(
            'INSERT INTO statblock_character_classes (statblock_id,character_class_id,subclass_id,level) VALUES (?,?,?,?)',
            [statblockId, classId, subclassId, level]
          );
        }
        await connection.execute('DELETE FROM statblock_damage_traits WHERE statblock_id=?', [statblockId]);
        for (const kind of ['vulnerabilities', 'resistances', 'immunities']) {
          const trait = { vulnerabilities: 'VULNERABILITY', resistances: 'RESISTANCE', immunities: 'IMMUNITY' }[kind];
          for (const damageType of knownNamesIn(statblockTraitValue(record, kind), DAMAGE_TYPE_NAMES)) {
            const damageTypeId = damageTypeIdByName.get(damageType);
            if (!damageTypeId) continue;
            await connection.execute(
              'INSERT INTO statblock_damage_traits (statblock_id,damage_type_id,trait) VALUES (?,?,?)',
              [statblockId, damageTypeId, trait]
            );
          }
        }
        await connection.execute('DELETE FROM statblock_condition_immunities WHERE statblock_id=?', [statblockId]);
        for (const condition of knownNamesIn(statblockTraitValue(record, 'conditions'), CONDITION_IMMUNITY_NAMES)) {
          const conditionId = conditionIdByName.get(condition);
          if (!conditionId) continue;
          await connection.execute(
            'INSERT INTO statblock_condition_immunities (statblock_id,condition_id) VALUES (?,?)',
            [statblockId, conditionId]
          );
        }
        const attacks = Array.isArray(record.attacks)
          ? record.attacks
          : (record.sheet?.attacks || []);
        await connection.execute('DELETE FROM statblock_actions WHERE statblock_id=?', [statblockId]);
        const usedActionIds = new Set();
        for (let ordering = 0; ordering < attacks.length; ordering += 1) {
          const attack = attacks[ordering];
          const definition = attackDefinition(attack);
          if (!definition.name) continue;
          const key = definitionKey(definition);
          let actionId = actionByDefinition.get(key);
          if (!actionId || usedActionIds.has(actionId)) {
            const actionType = ['MELEE', 'RANGED', 'SPELL', 'OTHER'].includes(String(attack.actionType || '').toUpperCase())
              ? String(attack.actionType).toUpperCase()
              : 'MELEE';
            const [actionResult] = await connection.execute(
              `INSERT INTO actions
                (name,description,action_type,attack_bonus,damage,visibility,room_id,created_by,legacy_data)
               VALUES (?,?,?,?,?,'ROOM',?,1,?)`,
              [definition.name, definition.details || null, actionType, definition.bonus || null,
                definition.damage || null, mysqlRoomId,
                JSON.stringify({ version: 1, sourceAttack: attack })]
            );
            actionId = Number(actionResult.insertId);
            if (!actionByDefinition.has(key)) actionByDefinition.set(key, actionId);
          }
          usedActionIds.add(actionId);
          await connection.execute(
            `INSERT INTO statblock_actions (statblock_id,action_id,ordering,overrides) VALUES (?,?,?,?)`,
            [statblockId, actionId, ordering,
              JSON.stringify({ version: 1, attackId: String(attack.id || ''), source: definition.source })]
          );
        }
        const inventory = isPlayer ? record.inventory : record.sheet?.inventory;
        const items = Array.isArray(inventory) ? inventory : [];
        await connection.execute('DELETE FROM statblock_items WHERE statblock_id=?', [statblockId]);
        const usedItemIds = new Set();
        const inventoryLinkIdByLegacyItemId = new Map();
        const pendingInventoryContainers = [];
        for (let ordering = 0; ordering < items.length; ordering += 1) {
          const item = items[ordering];
          const key = inventoryDefinitionKey(item);
          let itemId = itemByDefinition.get(key);
          if (!itemId || usedItemIds.has(itemId)) {
            const usage = item.usage && typeof item.usage === 'object' ? item.usage : {};
            const resetsOn = String(usage.reset || '').toUpperCase().replace('-', '_');
            const [itemResult] = await connection.execute(
              `INSERT INTO items (name,description,resets_on,charges,charges_used,is_container,visibility,room_id,created_by)
               VALUES (?,?,?,?,0,?,'ROOM',?,1)`,
              [String(item.name || 'Item').slice(0, 255), String(item.description || ''),
                ['LONG_REST', 'SHORT_REST', 'MANUAL'].includes(resetsOn) ? resetsOn : null,
                Math.max(0, Number(usage.max) || 0), !!item.isContainer, mysqlRoomId]
            );
            itemId = Number(itemResult.insertId);
            if (!itemByDefinition.has(key)) itemByDefinition.set(key, itemId);
          }
          usedItemIds.add(itemId);
          const itemPayload = cloneJson(item);
          delete itemPayload.containerId;
          const usageState = {
            version: 1,
            inventoryItem: itemPayload
          };
          const [inventoryLinkResult] = await connection.execute(
            `INSERT INTO statblock_items
              (statblock_id,item_id,amount,location,ordering,usage_state) VALUES (?,?,?,?,?,?)`,
            [statblockId, itemId, Math.max(0, Number(item.qty) || 0),
              item.location === 'carried' ? 'CARRIED' : 'BACKPACK', ordering, JSON.stringify(usageState)]
          );
          const inventoryLinkId = Number(inventoryLinkResult.insertId);
          if (item.id != null) inventoryLinkIdByLegacyItemId.set(String(item.id), inventoryLinkId);
          pendingInventoryContainers.push({
            inventoryLinkId,
            containerId: item.containerId == null ? null : String(item.containerId)
          });
        }
        for (const pending of pendingInventoryContainers) {
          const parentLinkId = pending.containerId
            ? inventoryLinkIdByLegacyItemId.get(pending.containerId)
            : null;
          if (!parentLinkId) continue;
          await connection.execute(
            'UPDATE statblock_items SET container_statblock_item_id=? WHERE id=? AND statblock_id=?',
            [parentLinkId, pending.inventoryLinkId, statblockId]
          );
        }
        const skills = isPlayer ? (record.skills || {}) : (record.sheet?.skills || {});
        const saves = isPlayer ? (record.saves || {}) : (record.sheet?.saves || {});
        const fieldsForProficiencies = isPlayer ? (record.fields || {}) : (record.sheet?.fields || {});
        await connection.execute('DELETE FROM statblock_skills WHERE statblock_id=?', [statblockId]);
        for (const skill of Object.keys(SKILL_ABILITY_BY_KEY)) {
          const proficiency = proficiencyRank(skills[skill], fieldsForProficiencies[`skill-${skill}-prof`]);
          if (proficiency === 'NONE') continue;
          await connection.execute(
            'INSERT INTO statblock_skills (statblock_id,skill_id,proficiency) VALUES (?,?,?)',
            [statblockId, skillIdByName.get(SKILL_NAMES[skill]), proficiency]
          );
        }
        await connection.execute('DELETE FROM statblock_saving_throws WHERE statblock_id=?', [statblockId]);
        for (const [ability, name] of Object.entries(ABILITY_NAMES)) {
          const proficiency = proficiencyRank(saves[ability], fieldsForProficiencies[`save-${ability}-prof`]);
          if (proficiency === 'NONE') continue;
          await connection.execute(
            'INSERT INTO statblock_saving_throws (statblock_id,saving_throw_id,proficiency) VALUES (?,?,?)',
            [statblockId, savingThrowIdByName.get(name), proficiency]
          );
        }
        const featureUses = Array.isArray(record.combat?.featureUses) ? record.combat.featureUses : [];
        await connection.execute('DELETE FROM abilities WHERE statblock_id=?', [statblockId]);
        for (let ordering = 0; ordering < featureUses.length; ordering += 1) {
          const feature = featureUses[ordering];
          const name = String(feature?.name || '').trim().slice(0, 255);
          if (!name) continue;
          const reset = String(feature.reset || '').toUpperCase().replace('-', '_');
          const maxCharges = Math.max(0, Math.min(999, Number(feature.max) || 0));
          const remaining = Math.max(0, Math.min(maxCharges, Number(feature.remaining) || 0));
          await connection.execute(
            `INSERT INTO abilities
              (statblock_id,name,ordering,resets_on,max_charges,charges_used,created_by,legacy_key)
             VALUES (?,?,?, ?,?,?,1,?)`,
            [statblockId, name, ordering,
              ['LONG_REST', 'SHORT_REST', 'MANUAL'].includes(reset) ? reset : 'LONG_REST',
              maxCharges, maxCharges - remaining, String(feature.id || `feature-${ordering}`).slice(0, 140)]
          );
        }
        const spells = Array.isArray(record.spells) ? record.spells : (record.sheet?.spells || []);
        const spellcasting = record.spellcasting || record.sheet?.spellcasting || {};
        const spellSlots = record.combat?.spellSlots || {};
        const slotsAvailable = {};
        const slotsUsed = {};
        for (let level = 1; level <= 9; level += 1) {
          const slot = spellSlots[level] || spellSlots[String(level)] || {};
          slotsAvailable[level] = Math.max(0, Math.min(99, Number(slot.total) || 0));
          slotsUsed[level] = Math.max(0, Math.min(slotsAvailable[level], Number(slot.used) || 0));
        }
        await connection.execute('DELETE FROM spellcasting_details WHERE statblock_id=?', [statblockId]);
        const ability = String(spellcasting.ability || '').trim().toUpperCase().slice(0, 3);
        const abilityColumn = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].includes(ability) ? ability : null;
        const hasSpellcasting = spells.length > 0 || !!(spellcasting.className || abilityColumn
          || spellcasting.saveDc != null || spellcasting.attackBonus != null
          || Object.values(slotsAvailable).some(total => total > 0));
        if (hasSpellcasting) {
          const [detailResult] = await connection.execute(
            `INSERT INTO spellcasting_details
              (statblock_id,spellcasting_class,spellcasting_ability,save_dc,attack_bonus,preparation_limit,
               slots_available,slots_used,created_by)
             VALUES (?,?,?,?,?,NULL,?,?,1)`,
            [statblockId, String(spellcasting.className || 'Unknown').slice(0, 255), abilityColumn,
              spellcasting.saveDc == null ? null : Math.max(0, Math.min(99, Number(spellcasting.saveDc) || 0)),
              spellcasting.attackBonus == null ? null : Math.max(-99, Math.min(99, Number(spellcasting.attackBonus) || 0)),
              JSON.stringify(slotsAvailable), JSON.stringify(slotsUsed)]
          );
          const detailId = Number(detailResult.insertId);
          for (let ordering = 0; ordering < spells.length; ordering += 1) {
            const spell = spells[ordering];
            const name = String(spell?.name || '').trim().slice(0, 255);
            if (!name) continue;
            await connection.execute(
              `INSERT INTO spells
                (spellcasting_detail_id,name,spell_level,school,range_text,casting_time,duration,attack,healing,
                 damage,components,description,concentration,always_prepared,prepared,source,created_by,legacy_key)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`,
              [detailId, name, Math.max(0, Math.min(9, Number(spell.level) || 0)),
                String(spell.school || '').slice(0, 255) || null,
                String(spell.range || '').slice(0, 127) || null,
                String(spell.castingTime || '').slice(0, 255) || null,
                String(spell.duration || '').slice(0, 255) || null,
                String(spell.attack || '').slice(0, 255) || null,
                String(spell.healing || '').slice(0, 255) || null,
                String(spell.damage || '').slice(0, 255) || null,
                String(spell.components || '').slice(0, 255) || null,
                String(spell.effect || '').slice(0, 65535) || null,
                !!spell.concentration, !!spell.alwaysPrepared, !!spell.prepared,
                String(spell.source || '').slice(0, 255) || null, String(spell.id || `spell-${ordering}`).slice(0, 140)]
            );
          }
        }
      };
      for (const [key, character] of changedCharacters) await upsert('character', key, character);
      for (const [key, npc] of changedNpcs) await upsert('npc', key, npc);
      await connection.commit();
      lastPersistedCharacters = characters;
      lastPersistedNpcs = npcs;
      for (const [key] of changedCharacters) legacyActionMigrationKeys.delete(`character:${key}`);
      for (const [key] of changedNpcs) legacyActionMigrationKeys.delete(`npc:${key}`);
      for (const [key] of changedCharacters) legacyInventoryMigrationKeys.delete(`character:${key}`);
      for (const [key] of changedNpcs) legacyInventoryMigrationKeys.delete(`npc:${key}`);
      for (const [key] of changedCharacters) legacySpellMigrationKeys.delete(`character:${key}`);
      for (const [key] of changedNpcs) legacySpellMigrationKeys.delete(`npc:${key}`);
      for (const [key] of changedCharacters) legacyAbilityMigrationKeys.delete(`character:${key}`);
      for (const [key] of changedNpcs) legacyAbilityMigrationKeys.delete(`npc:${key}`);
      for (const [key] of changedCharacters) legacyProficiencyMigrationKeys.delete(`character:${key}`);
      for (const [key] of changedNpcs) legacyProficiencyMigrationKeys.delete(`npc:${key}`);
      for (const [key] of changedCharacters) legacyClassMigrationKeys.delete(`character:${key}`);
      for (const [key] of changedNpcs) legacyClassMigrationKeys.delete(`npc:${key}`);
      for (const [key] of changedCharacters) legacyTraitMigrationKeys.delete(`character:${key}`);
      for (const [key] of changedNpcs) legacyTraitMigrationKeys.delete(`npc:${key}`);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async function loadMysqlLiveScene() {
    if (!mysqlSceneId) return;
    const [sceneRows] = await mysqlPool.execute(
      `SELECT map_url,map_name,grid_size,grid_offset_x,grid_offset_y,grid_visible,grid_color,
        snap_to_grid,fit_tokens_to_grid,time_of_day,player_doodling_enabled,show_token_labels_to_players,
        fog_enabled,fog_shapes,doodle_paths,doodle_corner_paths
       FROM scenes WHERE room_id=? AND id=?`, [mysqlRoomId, mysqlSceneId]
    );
    const row = sceneRows[0];
    if (!row) throw new Error(`Current MySQL scene ${mysqlSceneId} was not found.`);
    const jsonValue = value => typeof value === 'string' ? JSON.parse(value) : value;
    state.scene = {
      ...defaultState.scene,
      mapUrl: row.map_url || null,
      mapName: row.map_name || 'No map loaded',
      gridSize: Number(row.grid_size) || 50,
      gridOffsetX: Number(row.grid_offset_x) || 0,
      gridOffsetY: Number(row.grid_offset_y) || 0,
      gridVisible: !!row.grid_visible,
      gridColor: String(row.grid_color || '#3a2e25'),
      snapToGrid: !!row.snap_to_grid,
      fitTokensToGrid: !!row.fit_tokens_to_grid,
      timeOfDay: String(row.time_of_day || 'morning'),
      playerDoodlingEnabled: !!row.player_doodling_enabled,
      showTokenLabelsToPlayers: !!row.show_token_labels_to_players,
      fogEnabled: !!row.fog_enabled,
      fogShapes: jsonValue(row.fog_shapes) || [],
      doodlePaths: jsonValue(row.doodle_paths) || [],
      doodleCornerPaths: jsonValue(row.doodle_corner_paths) || []
    };
    const [entityRows] = await mysqlPool.execute(
      `SELECT se.legacy_key,se.x_position,se.y_position,se.size_scale,se.size,se.visible_to_players,
        se.image,se.name_override,se.pronouns_override,se.entity_state,link.ordering
       FROM scene_scene_entities link JOIN scene_entities se
         ON se.id=link.scene_entity_id AND se.room_id=link.room_id
       WHERE link.scene_id=? ORDER BY link.ordering,se.id`, [mysqlSceneId]
    );
    state.tokens = entityRows.map((entity, index) => {
      const entityState = jsonValue(entity.entity_state) || {};
      const token = entityState.token && typeof entityState.token === 'object' ? entityState.token : {};
      const fallbackId = String(entity.legacy_key || '').split(':').pop() || `token-${index}`;
      return {
        ...token,
        id: String(token.id || fallbackId),
        x: Number(entity.x_position) || 0,
        y: Number(entity.y_position) || 0,
        sizeScale: Number(entity.size_scale) || 1,
        size: Number(entity.size) || 44,
        visibleToPlayers: !!entity.visible_to_players,
        imageUrl: entity.image || token.imageUrl || null,
        label: entity.name_override || token.label || 'Token',
        pronouns: entity.pronouns_override || token.pronouns || ''
      };
    });
  }

  async function persistMysqlLiveScene() {
    if (!mysqlPool || !mysqlSceneId) return;
    const scene = cloneJson({ ...defaultState.scene, ...(state.scene || {}) });
    const tokens = Array.isArray(state.tokens) ? cloneJson(state.tokens.slice(-STATE_LIMITS.tokens)) : [];
    const initiative = cloneJson(state.initiative || defaultState.initiative);
    const connection = await mysqlPool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute(
        `UPDATE scenes SET map_url=?,map_name=?,grid_size=?,grid_offset_x=?,grid_offset_y=?,grid_visible=?,grid_color=?,
          snap_to_grid=?,fit_tokens_to_grid=?,time_of_day=?,player_doodling_enabled=?,show_token_labels_to_players=?,
          fog_enabled=?,fog_shapes=?,doodle_paths=?,doodle_corner_paths=? WHERE room_id=? AND id=?`,
        [String(scene.mapUrl || '').slice(0, 512) || null, String(scene.mapName || '').slice(0, 255) || null,
          Number(scene.gridSize) || 50, Number(scene.gridOffsetX) || 0, Number(scene.gridOffsetY) || 0,
          !!scene.gridVisible, String(scene.gridColor || '#3a2e25').slice(0, 32), scene.snapToGrid !== false,
          scene.fitTokensToGrid !== false, String(scene.timeOfDay || 'morning').slice(0, 32),
          !!scene.playerDoodlingEnabled, scene.showTokenLabelsToPlayers !== false, scene.fogEnabled !== false,
          JSON.stringify(Array.isArray(scene.fogShapes) ? scene.fogShapes : []),
          JSON.stringify(Array.isArray(scene.doodlePaths) ? scene.doodlePaths : []),
          JSON.stringify(Array.isArray(scene.doodleCornerPaths) ? scene.doodleCornerPaths : []), mysqlRoomId, mysqlSceneId]
      );
      const [oldEntities] = await connection.execute(
        `SELECT se.id,se.legacy_key,se.item_id FROM scene_scene_entities link
         JOIN scene_entities se ON se.id=link.scene_entity_id WHERE link.scene_id=?`, [mysqlSceneId]
      );
      const existingByKey = new Map(oldEntities.map(entity => [String(entity.legacy_key), entity]));
      const usedKeys = new Set();
      await connection.execute('DELETE FROM scene_scene_entities WHERE scene_id=?', [mysqlSceneId]);
      for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index] || {};
        const tokenId = String(token.id || `token-${index}`).slice(0, 100);
        const legacyKey = `token:__live__:${tokenId}`.slice(0, 140);
        usedKeys.add(legacyKey);
        const old = existingByKey.get(legacyKey);
        let entityType = 'STATBLOCK';
        let statblockId = null;
        let itemId = null;
        if (token.kind === 'item') {
          entityType = 'ITEM';
          if (old?.item_id) {
            itemId = Number(old.item_id);
            await connection.execute('UPDATE items SET name=? WHERE id=? AND room_id=?',
              [String(token.label || 'Item').slice(0, 255), itemId, mysqlRoomId]);
          } else {
            const [itemResult] = await connection.execute(
              `INSERT INTO items (name,description,is_container,visibility,room_id,created_by)
               VALUES (?,'',FALSE,'ROOM',?,1)`, [String(token.label || 'Item').slice(0, 255), mysqlRoomId]
            );
            itemId = Number(itemResult.insertId);
          }
        } else {
          const statblockKey = token.kind === 'pc'
            ? `character:${token.characterName || token.label || ''}`
            : `npc:${token.npcId || ''}`;
          const [statblocks] = await connection.execute(
            `SELECT id FROM statblocks WHERE room_id=? AND
             (legacy_key=? OR (is_player=? AND name=?)) ORDER BY (legacy_key=?) DESC LIMIT 1`,
            [mysqlRoomId, statblockKey, token.kind === 'pc',
              String(token.characterName || token.label || '').slice(0, 255), statblockKey]
          );
          statblockId = statblocks[0] ? Number(statblocks[0].id) : null;
        }
        const values = [statblockId, itemId, Number(token.x) || 0, Number(token.y) || 0,
          Number(token.sizeScale) || 1, Number(token.size) || 44, token.visibleToPlayers !== false,
          token.visibleToPlayers !== false, String(token.imageUrl || '').slice(0, 512) || null,
          String(token.label || '').slice(0, 255) || null, String(token.pronouns || '').slice(0, 255) || null,
          JSON.stringify({ version: 1, kind: token.kind || 'npc' }), JSON.stringify({ version: 1, token })];
        let entityId;
        if (old) {
          entityId = Number(old.id);
          await connection.execute(
            `UPDATE scene_entities SET entity_type=?,statblock_id=?,item_id=?,x_position=?,y_position=?,size_scale=?,size=?,
              visible=?,visible_to_players=?,image=?,name_override=?,pronouns_override=?,presentation=?,entity_state=? WHERE id=?`,
            [entityType, ...values, entityId]
          );
          if (token.kind !== 'item' && old.item_id) {
            await connection.execute('DELETE FROM items WHERE id=? AND room_id=?', [old.item_id, mysqlRoomId]);
          }
        } else {
          const [entityResult] = await connection.execute(
            `INSERT INTO scene_entities
              (room_id,entity_type,statblock_id,item_id,legacy_key,x_position,y_position,size_scale,size,
               visible,visible_to_players,image,name_override,pronouns_override,presentation,entity_state,created_by)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
            [mysqlRoomId, entityType, statblockId, itemId, legacyKey, Number(token.x) || 0, Number(token.y) || 0,
              Number(token.sizeScale) || 1, Number(token.size) || 44, token.visibleToPlayers !== false,
              token.visibleToPlayers !== false, String(token.imageUrl || '').slice(0, 512) || null,
              String(token.label || '').slice(0, 255) || null, String(token.pronouns || '').slice(0, 255) || null,
              JSON.stringify({ version: 1, kind: token.kind || 'npc' }), JSON.stringify({ version: 1, token })]
          );
          entityId = Number(entityResult.insertId);
        }
        const initiativeEntry = (initiative.entries || []).find(entry => entry.tokenId === token.id);
        await connection.execute(
          'INSERT INTO scene_scene_entities (room_id,scene_id,scene_entity_id,initiative,ordering) VALUES (?,?,?,?,?)',
          [mysqlRoomId, mysqlSceneId, entityId, initiativeEntry ? Number(initiativeEntry.value) || 0 : null, index]
        );
      }
      for (const old of oldEntities) {
        if (usedKeys.has(String(old.legacy_key))) continue;
        await connection.execute('DELETE FROM scene_entities WHERE id=?', [old.id]);
        if (old.item_id) await connection.execute('DELETE FROM items WHERE id=? AND room_id=?', [old.item_id, mysqlRoomId]);
      }
      await connection.execute(
        `INSERT INTO initiative_states (scene_id,round_number,current_index,entries) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE round_number=VALUES(round_number),current_index=VALUES(current_index),entries=VALUES(entries)`,
        [mysqlSceneId, Math.max(1, Number(initiative.round) || 1), Number(initiative.currentIndex) || 0,
          JSON.stringify(Array.isArray(initiative.entries) ? initiative.entries.slice(-STATE_LIMITS.initiativeEntries) : [])]
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async function loadStateFromDb() {
    const result = mysqlPool ? null : await db.execute('SELECT data FROM state WHERE id = 1');
    const rows = mysqlPool ? [] : result.rows;
    if (!rows.length && !mysqlPool) return;
    try {
      const rawData = rows.length ? rows[0].data : defaultState;
      const saved = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
      state = {
        ...defaultState,
        ...saved,
        scene: { ...defaultState.scene, ...(saved.scene || {}) },
        jukebox: { ...defaultState.jukebox, ...(saved.jukebox || {}) },
        library: saved.library && typeof saved.library === 'object' ? saved.library : defaultState.library,
        puzzleStates: saved.puzzleStates && typeof saved.puzzleStates === 'object' ? saved.puzzleStates : {},
        notifications: Array.isArray(saved.notifications) ? saved.notifications : defaultState.notifications,
        characters: saved.characters && typeof saved.characters === 'object'
          ? Object.fromEntries(Object.entries(saved.characters).slice(-STATE_LIMITS.characters))
          : {},
        shopStock: normalizeShopStock(saved.shopStock),
        npcs: saved.npcs && typeof saved.npcs === 'object' ? saved.npcs : {},
        savedScenes: saved.savedScenes && typeof saved.savedScenes === 'object' ? saved.savedScenes : {},
        activeSceneName: saved.activeSceneName || null,
        rollLog: Array.isArray(saved.rollLog) ? saved.rollLog.slice(0, 15) : [],
        tokens: Array.isArray(saved.tokens) ? saved.tokens.slice(-STATE_LIMITS.tokens) : [],
        initiative: { ...defaultState.initiative, ...(saved.initiative || {}) }
      };
      if (mysqlPool) {
        const legacyRoomFlags = mysqlRoomSettings.legacyRoomFlags;
        if (legacyRoomFlags && typeof legacyRoomFlags === 'object') {
          if (typeof legacyRoomFlags.sceneDirty === 'boolean') state.sceneDirty = legacyRoomFlags.sceneDirty;
          if (Object.prototype.hasOwnProperty.call(legacyRoomFlags, 'fog')) state.fog = legacyRoomFlags.fog;
        }
        if (Object.prototype.hasOwnProperty.call(mysqlRoomSettings, 'activeSceneName')) {
          state.activeSceneName = String(mysqlRoomSettings.activeSceneName || '').trim().slice(0, 80) || null;
        }
        await loadMysqlStatblocks();
        await loadMysqlLiveScene();
        await loadMysqlSavedScenes();
        await loadMysqlJukebox();
        await loadMysqlInitiative();
        const [rollRows] = await mysqlPool.execute(
          `SELECT raw_rolls,result FROM dice_rolls
           WHERE room_id=? ORDER BY created_at DESC,id DESC LIMIT 15`, [mysqlRoomId]
        );
        state.rollLog = rollRows.map(row => {
          const raw = typeof row.raw_rolls === 'string' ? JSON.parse(row.raw_rolls) : row.raw_rolls;
          const entry = raw?.sourceRoll || raw || {};
          return { ...entry, total: Number(entry.total ?? row.result) };
        });
        await loadMysqlLibrary();
        await loadMysqlNotifications();
        const [puzzleRows] = await mysqlPool.execute(
          'SELECT puzzle_key,state,updated_at FROM puzzle_states WHERE room_id=? ORDER BY updated_at DESC LIMIT ?',
          [mysqlRoomId, STATE_LIMITS.puzzleStates]
        );
        state.puzzleStates = {};
        for (const row of puzzleRows) {
          state.puzzleStates[row.puzzle_key] = typeof row.state === 'string' ? JSON.parse(row.state) : row.state;
          state.puzzleStates[`${row.puzzle_key}:updatedAt`] = row.updated_at instanceof Date
            ? row.updated_at.getTime()
            : Number(row.updated_at) || 0;
        }
        const [stockRows] = await mysqlPool.execute(
          'SELECT item_key,stock_state FROM shop_stock WHERE room_id=?', [mysqlRoomId]
        );
        if (stockRows.length) {
          const stock = {};
          for (const row of stockRows) {
            stock[row.item_key] = typeof row.stock_state === 'string'
              ? JSON.parse(row.stock_state)
              : row.stock_state;
          }
          state.shopStock = normalizeShopStock(stock);
        }
      }
      // A deployment restarts the server. Restore these requested map defaults
      // even when an older persisted state had the toggles switched off.
      state.scene.fogEnabled = true;
      state.scene.snapToGrid = true;
      state.scene.mapUrl = cleanLocalUploadUrl(state.scene.mapUrl);
      if (!/^#[0-9a-f]{6}$/i.test(String(state.scene.gridColor || ''))) {
        state.scene.gridColor = defaultState.scene.gridColor;
      }
      if (!Array.isArray(state.scene.doodlePaths)) state.scene.doodlePaths = [];
      if (!Array.isArray(state.scene.doodleCornerPaths)) state.scene.doodleCornerPaths = [];
      if (!Array.isArray(state.scene.fogShapes)) state.scene.fogShapes = [];
      if (!Array.isArray(state.initiative.entries)) state.initiative.entries = [];
      state.puzzleStates = normalizePuzzleStates(state.puzzleStates);
      normalizeLibrary(state.library);
      if (mysqlPool) lastPersistedLibrary = cloneJson(state.library);
      normalizeJukebox(state.jukebox);
      if (!mysqlPool) normalizeNotifications(state.notifications);
      state.shopStock = normalizeShopStock(state.shopStock);
      Object.values(state.characters).forEach(normalizeCharacter);
      state.npcs = Object.fromEntries(Object.entries(state.npcs).slice(-STATE_LIMITS.npcs));
      Object.values(state.npcs).forEach(normalizeNpc);
      state.tokens.forEach(token => {
        normalizeToken(token);
        if (token.kind !== 'pc' || token.characterName) return;
        const character = Object.values(state.characters).find(entry =>
          entry.name.toLowerCase() === String(token.label || '').toLowerCase()
        );
        if (character) {
          token.characterName = character.name;
          token.ownerUsername = character.ownerUsername || null;
          token.ownerId = character.ownerId || null;
        }
      });
      normalizeSavedScenes();
      syncNpcRosterFromTokens(state.tokens, true);
      if (mysqlPool) await persistMysqlStatblocks();
      scheduleLibraryBroadcastExpiry();
    } catch (error) {
      if (mysqlPool) throw error;
      console.warn('Could not parse saved state, starting fresh.', error.message);
    }
  }

  const ready = Promise.all([
    db.execute('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, data TEXT)'),
    db.execute(`CREATE TABLE IF NOT EXISTS player_accounts (
      username TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`),
    db.execute(`CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      username TEXT,
      display_name TEXT NOT NULL,
      credential_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    )`)
  ]).then(async () => {
    if (mysqlPool) {
      const [rooms] = mysqlRoomId
        ? await mysqlPool.execute('SELECT id,current_scene_id,settings_version,settings FROM rooms WHERE id=?', [mysqlRoomId])
        : await mysqlPool.execute(
          `SELECT id,current_scene_id,settings_version,settings FROM rooms
           WHERE JSON_UNQUOTE(JSON_EXTRACT(settings, '$.sourceVersion')) = '1'
           ORDER BY id LIMIT 1`
        );
      if (!rooms.length) throw new Error(mysqlRoomId
        ? `MySQL room ${mysqlRoomId} is missing.`
        : 'Initial MySQL room is missing. Run npm run import:room:mysql first.');
      mysqlRoomId = Number(rooms[0].id);
      mysqlSceneId = Number(rooms[0].current_scene_id) || null;
      if (Number(rooms[0].settings_version) !== 1) {
        throw new Error(`Unsupported MySQL room settings version: ${rooms[0].settings_version}`);
      }
      mysqlRoomSettings = typeof rooms[0].settings === 'string'
        ? JSON.parse(rooms[0].settings)
        : rooms[0].settings;
      if (!mysqlRoomSettings || typeof mysqlRoomSettings !== 'object' || Array.isArray(mysqlRoomSettings)) {
        throw new Error(`MySQL room ${mysqlRoomId} has invalid settings JSON.`);
      }
    }
    await loadStateFromDb();
  });

  async function writeStateNow() {
    const startedAt = Date.now();
    const serialized = JSON.stringify(state);
    if (mysqlPool) {
      await persistMysqlStatblocks();
      await persistMysqlLiveScene();
      if (mysqlSceneId) {
        await mysqlPool.execute(
          `INSERT INTO initiative_states (scene_id,round_number,current_index,entries) VALUES (?,?,?,?)
           ON DUPLICATE KEY UPDATE round_number=VALUES(round_number),current_index=VALUES(current_index),entries=VALUES(entries)`,
          [mysqlSceneId, Math.max(1, Number(state.initiative.round) || 1), Number(state.initiative.currentIndex) || 0,
            JSON.stringify(Array.isArray(state.initiative.entries) ? state.initiative.entries.slice(-STATE_LIMITS.initiativeEntries) : [])]
        );
      }
      await persistRoomSettings();
    } else {
      await db.execute({
        sql: 'INSERT INTO state (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data',
        args: [serialized]
      });
    }
    persistenceStats.writes += 1;
    persistenceStats.lastWriteAt = Date.now();
    persistenceStats.lastDurationMs = persistenceStats.lastWriteAt - startedAt;
    persistenceStats.lastSerializedBytes = Buffer.byteLength(serialized, 'utf8');
  }

  async function writeState() {
    const write = stateWriteQueue.then(writeStateNow);
    stateWriteQueue = write.catch(() => {});
    return write;
  }

  function persistState() {
    pendingSave = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      if (!pendingSave) return;
      pendingSave = false;
      try {
        await writeState();
      } catch (error) {
        console.error('Failed to save state:', error.message);
      }
    }, 300);
  }

  async function persistStateNow() {
    clearTimeout(saveTimer);
    pendingSave = false;
    return writeState();
  }

  async function persistRoll(entry, userId = null) {
    if (mysqlPool) {
      const description = [entry.characterName, entry.npcId, entry.label].filter(Boolean).join(' · ').slice(0, 255) || null;
      await mysqlPool.execute(
        `INSERT INTO dice_rolls
          (room_id,user_id,name_display,description,dice_expression,raw_rolls,result,created_at)
         VALUES (?,?,?,?,?,?,?,?)`,
        [mysqlRoomId, userId || null, String(entry.name || 'Player').slice(0, 255), description,
          String(entry.expression || '1d20').slice(0, 255), JSON.stringify({ version: 1, sourceRoll: entry }),
          Number(entry.total) || 0, new Date(Number(entry.ts) || Date.now())]
      );
    }
    state.rollLog.unshift(entry);
    state.rollLog = state.rollLog.slice(0, 15);
    persistState();
  }

  async function decrementShopStock(itemId, initialStock) {
    const key = String(itemId || '');
    if (!key || !Number.isInteger(initialStock) || initialStock < 0) return null;
    if (!mysqlPool) {
      const current = Math.max(0, Number(state.shopStock[key]) || 0);
      if (!current) return null;
      state.shopStock[key] = current - 1;
      return current - 1;
    }
    const connection = await mysqlPool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        'SELECT stock_state FROM shop_stock WHERE room_id=? AND item_key=? FOR UPDATE',
        [mysqlRoomId, key]
      );
      const raw = rows[0]?.stock_state;
      const current = rows.length
        ? Math.max(0, Number(typeof raw === 'string' ? JSON.parse(raw) : raw) || 0)
        : initialStock;
      if (!current) {
        await connection.rollback();
        return null;
      }
      const remaining = current - 1;
      await connection.execute(
        `INSERT INTO shop_stock (room_id,item_key,stock_state) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE stock_state=VALUES(stock_state)`,
        [mysqlRoomId, key, JSON.stringify(remaining)]
      );
      await connection.commit();
      state.shopStock[key] = remaining;
      return remaining;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async function flush() {
    clearTimeout(saveTimer);
    if (!pendingSave) return;
    pendingSave = false;
    try {
      await writeState();
    } catch (error) {
      console.error('Failed to flush state on shutdown:', error.message);
    }
  }

  async function close() {
    clearTimeout(libraryBroadcastTimer);
    libraryBroadcastTimer = null;
    await flush();
    if (typeof db.close === 'function') {
      const result = db.close();
      if (result && typeof result.then === 'function') await result;
    }
  }

  function persistenceStatus() {
    return {
      pending: pendingSave,
      ...persistenceStats
    };
  }

  function normalizeUsername(value) {
    return String(value || '').trim().toLowerCase();
  }

  function validUsername(username) {
    return /^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username);
  }

  function validPassword(password) {
    return typeof password === 'string' && password.length >= 8 && password.length <= 128;
  }

  async function makePasswordRecord(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = await scryptAsync(password, salt, 64);
    return { salt, passwordHash: derived.toString('hex') };
  }

  async function verifyPassword(password, salt, expectedHash) {
    const derived = await scryptAsync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  }

  function hashAuthValue(value) {
    return crypto.createHash('sha256').update(String(value || '')).digest('hex');
  }

  async function authQuery(sql, args = []) {
    if (mysqlPool) {
      const [rows] = await mysqlPool.execute(sql, args);
      return { rows };
    }
    return db.execute({ sql, args });
  }

  async function isRoomMember(userId, allowedRoles) {
    if (!mysqlPool) return true;
    const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    if (!roles.length || !mysqlRoomId || !Number(userId)) return false;
    const placeholders = roles.map(() => '?').join(',');
    const result = await authQuery(
      `SELECT 1 FROM room_users WHERE room_id=? AND user_id=? AND role IN (${placeholders}) LIMIT 1`,
      [mysqlRoomId, Number(userId), ...roles]
    );
    return result.rows.length > 0;
  }

  async function listRoomsForUser(userId, role = 'player') {
    if (!mysqlPool || !Number(userId)) {
      return [{ id: mysqlRoomId, name: 'The Humblewood Table', role: role === 'dm' ? 'GM' : 'PLAYER' }];
    }
    const result = await authQuery(
      `SELECT r.id,r.name,ru.role FROM room_users ru
       JOIN rooms r ON r.id=ru.room_id WHERE ru.user_id=? ORDER BY r.name,r.id`,
      [Number(userId)]
    );
    return result.rows.map(row => ({ id: Number(row.id), name: String(row.name), role: String(row.role) }));
  }

  async function resolveInviteRoomId(code) {
    if (!mysqlPool || !String(code || '').trim()) return null;
    const result = await authQuery('SELECT room_id FROM room_invites WHERE token_hash=?', [hashAuthValue(String(code).trim())]);
    return Number(result.rows[0]?.room_id) || null;
  }

  function persistRoomSettings() {
    if (!mysqlPool) return Promise.resolve();
    const legacyRoomFlags = mysqlRoomSettings.legacyRoomFlags && typeof mysqlRoomSettings.legacyRoomFlags === 'object'
      ? mysqlRoomSettings.legacyRoomFlags
      : {};
    mysqlRoomSettings = {
      ...mysqlRoomSettings,
      activeSceneName: String(state.activeSceneName || '').trim().slice(0, 80) || null,
      legacyRoomFlags: { ...legacyRoomFlags, sceneDirty: !!state.sceneDirty }
    };
    const serialized = JSON.stringify(mysqlRoomSettings);
    const write = roomSettingsWriteQueue.then(async () => {
      await mysqlPool.execute(
        'UPDATE rooms SET settings_version=1,settings=? WHERE id=?', [serialized, mysqlRoomId]
      );
    });
    roomSettingsWriteQueue = write.catch(() => {});
    return write;
  }

  async function createPlayerInvite(createdBy = 1) {
    if (!mysqlPool || !mysqlRoomId) throw new Error('Room invitations require the MySQL room runtime.');
    const code = crypto.randomBytes(24).toString('base64url');
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    await mysqlPool.execute(
      `INSERT INTO room_invites (room_id,token_hash,role,created_by,expires_at,max_uses,use_count)
       VALUES (?,?, 'PLAYER', ?, ?, 1, 0)`,
      [mysqlRoomId, hashAuthValue(code), Number(createdBy) || 1, new Date(expiresAt)]
    );
    return { code, expiresAt };
  }

  async function authenticateIdentity(payload = {}) {
    const role = payload.role === 'dm' ? 'dm' : 'player';
    if (role === 'dm') {
      if (String(payload.dmPin || '') !== dmPin) {
        return { ok: false, message: 'That Dungeon Master PIN is not correct.' };
      }
      if (mysqlPool && !(await isRoomMember(1, 'GM'))) {
        return { ok: false, message: 'The Dungeon Master account is not a member of this room.' };
      }
      return {
        ok: true,
        role,
        name: String(payload.name || '').trim().slice(0, 80) || 'The DM',
        username: null,
        userId: mysqlPool ? 1 : null,
        roomId: mysqlRoomId,
        credentialHash: hashAuthValue(dmPin)
      };
    }

    const username = normalizeUsername(payload.username);
    const password = String(payload.password || '');
    if (!validUsername(username)) {
      return { ok: false, message: 'Use a 3–32 character username containing letters, numbers, dots, dashes or underscores.' };
    }
    if (!validPassword(password)) {
      return { ok: false, message: 'Passwords must be between 8 and 128 characters.' };
    }
    const existingResult = mysqlPool
      ? await authQuery('SELECT * FROM users WHERE username = ? AND is_system = FALSE', [username])
      : await authQuery('SELECT * FROM player_accounts WHERE username = ?', [username]);
    const existing = existingResult.rows[0];
    if (payload.authMode === 'register') {
      if (existing) {
        return { ok: false, message: 'That username is already taken. Choose Sign in if it belongs to you.' };
      }
      const name = String(payload.name || '').trim().slice(0, 80) || username;
      const passwordRecord = await makePasswordRecord(password);
      let userId = null;
      if (mysqlPool) {
        const code = String(payload.inviteCode || '').trim();
        if (!code) return { ok: false, message: 'Enter the player invitation code from your Dungeon Master.' };
        const connection = await mysqlPool.getConnection();
        try {
          await connection.beginTransaction();
          const [invites] = await connection.execute(
            `SELECT id,role,expires_at,max_uses,use_count FROM room_invites
             WHERE room_id=? AND token_hash=? FOR UPDATE`,
            [mysqlRoomId, hashAuthValue(code)]
          );
          const invite = invites[0];
          const expiresAt = invite?.expires_at instanceof Date
            ? invite.expires_at.getTime()
            : Number(invite?.expires_at) || 0;
          if (!invite || invite.role !== 'PLAYER'
            || (expiresAt && expiresAt <= Date.now())
            || (invite.max_uses != null && Number(invite.use_count) >= Number(invite.max_uses))) {
            await connection.rollback();
            return { ok: false, message: 'That invitation code is invalid, expired, or already used.' };
          }
          const [result] = await connection.execute(
            'INSERT INTO users (username, display_name, password_hash, password_salt) VALUES (?, ?, ?, ?)',
            [username, name, passwordRecord.passwordHash, passwordRecord.salt]
          );
          userId = Number(result.insertId);
          await connection.execute(
            `INSERT INTO room_users (room_id,user_id,role) VALUES (?,?,?)
             ON DUPLICATE KEY UPDATE role=VALUES(role)`,
            [mysqlRoomId, userId, invite.role]
          );
          await connection.execute('UPDATE room_invites SET use_count=use_count+1 WHERE id=?', [invite.id]);
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        } finally {
          connection.release();
        }
      } else {
        await authQuery(
          'INSERT INTO player_accounts (username, display_name, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)',
          [username, name, passwordRecord.passwordHash, passwordRecord.salt, Date.now()]
        );
      }
      return {
        ok: true,
        role,
        name,
        username,
        userId,
        roomId: mysqlRoomId,
        credentialHash: passwordRecord.passwordHash
      };
    }
    const existingSalt = existing?.password_salt ?? existing?.salt;
    if (!existing || !(await verifyPassword(password, existingSalt, existing.password_hash))) {
      return { ok: false, message: 'The username or password is incorrect.' };
    }
    if (mysqlPool) {
      const inviteCode = String(payload.inviteCode || '').trim();
      if (inviteCode) {
        const connection = await mysqlPool.getConnection();
        try {
          await connection.beginTransaction();
          const [invites] = await connection.execute(
            `SELECT id,role,expires_at,max_uses,use_count FROM room_invites
             WHERE room_id=? AND token_hash=? FOR UPDATE`,
            [mysqlRoomId, hashAuthValue(inviteCode)]
          );
          const invite = invites[0];
          const expiresAt = invite?.expires_at instanceof Date
            ? invite.expires_at.getTime()
            : Number(invite?.expires_at) || 0;
          if (!invite || invite.role !== 'PLAYER'
            || (expiresAt && expiresAt <= Date.now())
            || (invite.max_uses != null && Number(invite.use_count) >= Number(invite.max_uses))) {
            await connection.rollback();
            return { ok: false, message: 'That invitation code is invalid, expired, or already used.' };
          }
          await connection.execute(
            `INSERT INTO room_users (room_id,user_id,role) VALUES (?,?,?)
             ON DUPLICATE KEY UPDATE role=VALUES(role)`,
            [mysqlRoomId, Number(existing.id), invite.role]
          );
          await connection.execute('UPDATE room_invites SET use_count=use_count+1 WHERE id=?', [invite.id]);
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        } finally {
          connection.release();
        }
      } else if (!(await isRoomMember(existing.id, 'PLAYER'))) {
        return { ok: false, message: 'This account is not a member of this room. Enter a room invitation from its DM to join.' };
      }
    }
    return {
      ok: true,
      role,
      name: String(existing.display_name).slice(0, 80),
      username,
      userId: mysqlPool ? Number(existing.id) : null,
      roomId: mysqlRoomId,
      credentialHash: String(existing.password_hash)
    };
  }

  async function createAuthSession(identity) {
    const token = crypto.randomBytes(32).toString('base64url');
    const createdAt = Date.now();
    const expiresAt = createdAt + AUTH_SESSION_DAYS * 24 * 60 * 60 * 1000;
    if (mysqlPool) {
      await mysqlPool.execute(
        `INSERT INTO sessions (user_id, token_hash, role, credential_hash, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [identity.userId || 1, hashAuthValue(token), identity.role, identity.credentialHash,
          new Date(createdAt), new Date(expiresAt)]
      );
      await mysqlPool.execute('DELETE FROM sessions WHERE expires_at <= ?', [new Date(createdAt)]);
    } else {
      await authQuery(`INSERT INTO auth_sessions
        (token_hash, role, username, display_name, credential_hash, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`, [
        hashAuthValue(token), identity.role, identity.username || null, identity.name,
        identity.credentialHash, createdAt, expiresAt
      ]);
      await authQuery('DELETE FROM auth_sessions WHERE expires_at <= ?', [createdAt]);
    }
    return { token, expiresAt };
  }

  async function authSessionIdentity(token) {
    const rawToken = String(token || '');
    if (!/^[A-Za-z0-9_-]{40,}$/.test(rawToken)) return null;
    const tokenHash = hashAuthValue(rawToken);
    const result = mysqlPool
      ? await authQuery('SELECT * FROM sessions WHERE token_hash = ?', [tokenHash])
      : await authQuery('SELECT * FROM auth_sessions WHERE token_hash = ?', [tokenHash]);
    const session = result.rows[0];
    if (!session || Number(session.expires_at) <= Date.now()) {
      if (session) await authQuery(mysqlPool
        ? 'DELETE FROM sessions WHERE token_hash = ?'
        : 'DELETE FROM auth_sessions WHERE token_hash = ?', [tokenHash]);
      return null;
    }
    if (session.role === 'dm') {
      if (String(session.credential_hash) !== hashAuthValue(dmPin)) {
        await authQuery(mysqlPool
          ? 'DELETE FROM sessions WHERE token_hash = ?'
          : 'DELETE FROM auth_sessions WHERE token_hash = ?', [tokenHash]);
        return null;
      }
      if (mysqlPool) {
        if (!(await isRoomMember(session.user_id, 'GM'))) {
          await authQuery('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
          return null;
        }
        const dmResult = await authQuery('SELECT display_name FROM users WHERE id = ?', [session.user_id]);
        return { role: 'dm', name: String(dmResult.rows[0]?.display_name || 'The DM').slice(0, 80), username: null, userId: Number(session.user_id), roomId: mysqlRoomId };
      }
      return { role: 'dm', name: String(session.display_name || 'The DM').slice(0, 80), username: null };
    }
    const accountResult = mysqlPool
      ? await authQuery('SELECT * FROM users WHERE id = ? AND is_system = FALSE', [session.user_id])
      : await authQuery('SELECT * FROM player_accounts WHERE username = ?', [String(session.username || '')]);
    const account = accountResult.rows[0];
    if (!account || String(account.password_hash) !== String(session.credential_hash)) {
      await authQuery(mysqlPool
        ? 'DELETE FROM sessions WHERE token_hash = ?'
        : 'DELETE FROM auth_sessions WHERE token_hash = ?', [tokenHash]);
      return null;
    }
    if (mysqlPool && !(await isRoomMember(account.id, 'PLAYER'))) {
      await authQuery('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
      return null;
    }
    return {
      role: 'player',
      name: String(account.display_name).slice(0, 80),
      username: String(account.username),
      userId: mysqlPool ? Number(account.id) : null,
      roomId: mysqlRoomId
    };
  }

  async function revokeAuthSession(token) {
    const rawToken = String(token || '');
    if (!rawToken) return;
    await authQuery(mysqlPool
      ? 'DELETE FROM sessions WHERE token_hash = ?'
      : 'DELETE FROM auth_sessions WHERE token_hash = ?', [hashAuthValue(rawToken)]);
  }

  async function revokeAuthSessionsForUsername(username) {
    if (mysqlPool) {
      await mysqlPool.execute(
        'DELETE s FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.role = ? AND u.username = ?',
        ['player', normalizeUsername(username)]
      );
    } else {
      await authQuery('DELETE FROM auth_sessions WHERE role = ? AND username = ?', ['player', normalizeUsername(username)]);
    }
  }

  async function listPlayerAccounts() {
    const result = mysqlPool
      ? await authQuery(
        `SELECT u.username,u.display_name,u.created_at FROM users u
         JOIN room_users ru ON ru.user_id=u.id
         WHERE ru.room_id=? AND ru.role='PLAYER' AND u.is_system=FALSE
         ORDER BY u.display_name`, [mysqlRoomId])
      : await authQuery('SELECT username, display_name, created_at FROM player_accounts ORDER BY display_name COLLATE NOCASE');
    return result.rows.map(row => ({
      username: String(row.username),
      displayName: String(row.display_name),
      createdAt: row.created_at instanceof Date ? row.created_at.getTime() : Number(row.created_at)
    }));
  }

  async function resetPlayerPassword(username, passwordRecord) {
    if (mysqlPool) {
      const [result] = await mysqlPool.execute(
        `UPDATE users u JOIN room_users ru ON ru.user_id=u.id
         SET u.password_hash=?,u.password_salt=?
         WHERE ru.room_id=? AND ru.role='PLAYER' AND u.username=? AND u.is_system=FALSE`,
        [passwordRecord.passwordHash, passwordRecord.salt, mysqlRoomId, normalizeUsername(username)]
      );
      if (!result.affectedRows) return false;
    } else {
      const existing = await authQuery('SELECT username FROM player_accounts WHERE username = ?', [normalizeUsername(username)]);
      if (!existing.rows.length) return false;
      await authQuery('UPDATE player_accounts SET password_hash = ?, salt = ? WHERE username = ?',
        [passwordRecord.passwordHash, passwordRecord.salt, normalizeUsername(username)]);
    }
    await revokeAuthSessionsForUsername(username);
    return true;
  }

  function isDm(socket) {
    return socket.data.identified && socket.data.role === 'dm';
  }

  function ownsCharacter(socket, character) {
    if (!socket.data.identified || !character) return false;
    if (isDm(socket)) return true;
    if (character.ownerUsername) return character.ownerUsername === socket.data.username;
    const legacyOwner = String(character.fields?.player || character.owner || '').trim().toLowerCase();
    return !!legacyOwner && [socket.data.name, socket.data.username]
      .map(value => String(value || '').trim().toLowerCase())
      .includes(legacyOwner);
  }

  function controlsToken(socket, token) {
    if (!socket.data.identified || !token) return false;
    if (isDm(socket)) return true;
    if (token.characterName) return ownsCharacter(socket, state.characters[token.characterName]);
    return token.kind === 'pc' && token.ownerUsername && token.ownerUsername === socket.data.username;
  }

  function deny(socket, message) {
    socket.emit('action:denied', { message });
  }

  function savedSceneMetadata() {
    return Object.values(state.savedScenes || {})
      .map(saved => ({
        name: saved.name,
        savedAt: saved.savedAt,
        mapName: saved.scene?.mapName || 'No map loaded',
        tokenCount: Array.isArray(saved.tokens) ? saved.tokens.length : 0
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  function publicCharacter(socket, character) {
    normalizeCharacter(character);
    const { ownerId, ownerUsername, ...safe } = character;
    return { ...safe, claimed: !!ownerUsername, legacyClaimed: !!ownerId, canManage: ownsCharacter(socket, character) };
  }

  function publicToken(socket, token) {
    const { ownerId, ownerUsername, ...safe } = token;
    if (token.characterName) {
      safe.pronouns = cleanPronouns(state.characters[token.characterName]?.pronouns || safe.pronouns);
    }
    if (!isDm(socket) && token.kind === 'npc') {
      delete safe.attacks;
      delete safe.spells;
      delete safe.spellcasting;
      delete safe.notes;
    }
    const characterCombat = token.characterName ? state.characters[token.characterName]?.combat : null;
    const conditionBadges = characterCombat ? {
      conditions: [...(characterCombat.conditions || [])],
      concentration: !!characterCombat.concentration,
      exhaustion: Number(characterCombat.exhaustion) || 0
    } : safe.conditionBadges;
    return { ...safe, conditionBadges, canControl: controlsToken(socket, token) };
  }

  function publicDoodlePath(doodlePath) {
    const { authorKey, ...safe } = doodlePath || {};
    return safe;
  }

  function publicScene() {
    return {
      ...state.scene,
      doodlePaths: (state.scene.doodlePaths || []).map(publicDoodlePath)
    };
  }

  function publicNpc(npc) {
    return cloneJson(normalizeNpc(npc));
  }

  function publicLibraryBroadcast() {
    const active = state.library?.broadcast;
    if (!active) return null;
    const file = state.library.files.find(entry => entry.id === active.fileId);
    if (!file) return null;
    return {
      fileId: file.id,
      name: file.name,
      url: file.url,
      mimeType: file.mimeType,
      size: file.size,
      kind: file.kind,
      startedAt: active.startedAt,
      expiresAt: active.expiresAt
    };
  }

  function publicLibrary() {
    return {
      folders: cloneJson(state.library?.folders || []),
      files: cloneJson(state.library?.files || []),
      broadcast: publicLibraryBroadcast()
    };
  }

  function cleanPuzzleState(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    try {
      const serialized = JSON.stringify(value);
      if (serialized.length > 100 * 1024) return null;
      return JSON.parse(serialized);
    } catch {
      return null;
    }
  }

  function emitPuzzleState(fileId, targetSocket) {
    const id = String(fileId || state.library?.broadcast?.fileId || '').trim();
    if (!id) return;
    const payload = {
      fileId: id,
      state: cleanPuzzleState(state.puzzleStates?.[id]) || null,
      updatedAt: Number(state.puzzleStates?.[`${id}:updatedAt`]) || 0
    };
    if (targetSocket) targetSocket.emit('puzzle:update', payload);
    else broadcastToRoom('puzzle:update', payload);
  }

  async function updatePuzzleState(fileId, value) {
    const id = String(fileId || '').trim();
    const cleaned = cleanPuzzleState(value);
    if (!id || !cleaned) return false;
    if (!state.puzzleStates || typeof state.puzzleStates !== 'object') state.puzzleStates = {};
    const storedIds = Object.keys(state.puzzleStates)
      .filter(key => !key.endsWith(':updatedAt'));
    if (!Object.prototype.hasOwnProperty.call(state.puzzleStates, id)
      && storedIds.length >= STATE_LIMITS.puzzleStates) return false;
    const updatedAt = Date.now();
    if (mysqlPool) {
      await mysqlPool.execute(
        `INSERT INTO puzzle_states (room_id,puzzle_key,state,updated_at) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE state=VALUES(state),updated_at=VALUES(updated_at)`,
        [mysqlRoomId, id.slice(0, 255), JSON.stringify(cleaned), new Date(updatedAt)]
      );
    }
    state.puzzleStates[id] = cleaned;
    state.puzzleStates[`${id}:updatedAt`] = updatedAt;
    persistState();
    emitPuzzleState(id);
    return true;
  }

  function emitLibraryUpdate() {
    for (const client of connectedSockets()) {
      if (isDm(client)) client.emit('library:update', publicLibrary());
    }
  }

  function emitLibraryBroadcast() {
    broadcastToRoom('library:broadcast', publicLibraryBroadcast());
  }

  function publicNotifications() {
    return cloneJson(state.notifications || []);
  }

  function onlineUsers() {
    const users = new Map();
    for (const client of connectedSockets()) {
      if (!client.data.identified) continue;
      const role = client.data.role === 'dm' ? 'dm' : 'player';
      const identity = role === 'player'
        ? (client.data.username || client.data.name || client.id)
        : (client.data.name || client.id);
      const key = `${role}:${identity}`;
      const existing = users.get(key);
      if (existing) {
        existing.connections += 1;
        continue;
      }
      users.set(key, {
        id: key,
        name: String(client.data.name || 'Unknown').slice(0, 100),
        role,
        connections: 1
      });
    }
    return [...users.values()].sort((a, b) => (
      (a.role === b.role ? 0 : a.role === 'dm' ? -1 : 1) || a.name.localeCompare(b.name)
    ));
  }

  function emitOnlineUsers() {
    const users = onlineUsers();
    for (const client of connectedSockets()) {
      if (isDm(client)) client.emit('presence:list', users);
    }
  }

  function emitNotifications() {
    const notifications = publicNotifications();
    for (const client of connectedSockets()) {
      if (isDm(client)) client.emit('notifications:update', notifications);
    }
  }

  function scheduleLibraryBroadcastExpiry() {
    clearTimeout(libraryBroadcastTimer);
    libraryBroadcastTimer = null;
    const expiresAt = Number(state.library?.broadcast?.expiresAt) || 0;
    if (!expiresAt) return;
    const delay = expiresAt - Date.now();
    if (delay <= 0) {
      state.library.broadcast = null;
      return;
    }
    libraryBroadcastTimer = setTimeout(() => {
      if (Number(state.library?.broadcast?.expiresAt) !== expiresAt) return;
      state.library.broadcast = null;
      libraryBroadcastTimer = null;
      persistLibrary().then(emitLibraryBroadcast).catch(error => {
        console.error('Could not persist expired library broadcast:', error.message);
      });
    }, delay);
  }

  async function clearLibraryBroadcast(persist = true) {
    if (!state.library?.broadcast) return false;
    state.library.broadcast = null;
    clearTimeout(libraryBroadcastTimer);
    libraryBroadcastTimer = null;
    if (persist) await persistLibrary();
    emitLibraryBroadcast();
    return true;
  }

  function removeLibraryFileAsset(file) {
    if (!libraryUploadDir || !file?.url) return;
    const encodedName = String(file.url).replace(/^\/uploads\//, '');
    let filename;
    try {
      filename = decodeURIComponent(encodedName);
    } catch {
      return;
    }
    if (!filename || filename !== path.basename(filename)) return;
    const target = path.join(libraryUploadDir, filename);
    if (path.dirname(target) !== libraryUploadDir) return;
    try {
      fs.unlinkSync(target);
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Could not remove library file:', error.message);
    }
  }

  function publicStateFor(socket) {
    const visibleCharacters = Object.entries(state.characters)
      .filter(([, character]) => isDm(socket) || ownsCharacter(socket, character));
    return {
      ...state,
      scene: publicScene(),
      characters: Object.fromEntries(visibleCharacters.map(([name, character]) => [name, publicCharacter(socket, character)])),
      tokens: state.tokens
        .filter(token => isDm(socket) || token.visibleToPlayers !== false)
        .map(token => publicToken(socket, token)),
      npcs: isDm(socket)
        ? Object.fromEntries(Object.entries(state.npcs).map(([id, npc]) => [id, publicNpc(npc)]))
        : {},
      savedScenes: isDm(socket) ? savedSceneMetadata() : [],
      library: isDm(socket) ? publicLibrary() : { broadcast: publicLibraryBroadcast() },
      notifications: isDm(socket) ? publicNotifications() : [],
      shopCatalog: publicShopCatalog(),
      onlineUsers: isDm(socket) ? onlineUsers() : []
    };
  }

  function broadcastState() {
    for (const client of connectedSockets()) {
      if (client.data.identified) client.emit('state:full', publicStateFor(client));
    }
  }

  function emitCharacterUpdate(character) {
    for (const client of connectedSockets()) {
      if (!client.data.identified) continue;
      if (isDm(client) || ownsCharacter(client, character)) {
        client.emit('character:update', publicCharacter(client, character));
      } else {
        client.emit('character:remove', { name: character.name });
      }
    }
  }

  function emitToken(event, token) {
    for (const client of connectedSockets()) {
      if (!client.data.identified) continue;
      if (!isDm(client) && token.visibleToPlayers === false) client.emit('token:remove', { id: token.id });
      else client.emit(event, publicToken(client, token));
    }
  }

  function emitNpcRoster() {
    for (const client of connectedSockets()) {
      if (!isDm(client)) continue;
      client.emit('npcs:update', Object.fromEntries(
        Object.entries(state.npcs).map(([id, npc]) => [id, publicNpc(npc)])
      ));
    }
  }

  function emitSavedScenes() {
    for (const client of connectedSockets()) {
      if (isDm(client)) client.emit('scenes:update', savedSceneMetadata());
    }
  }

  function emitSceneUpdate() {
    broadcastToRoom('scene:update', publicScene());
  }

  function setSceneDirty(dirty) {
    const next = !!dirty;
    if (state.sceneDirty === next) return;
    state.sceneDirty = next;
    if (mysqlPool) persistRoomSettings().catch(error => {
      console.error('Could not persist room settings:', error.message);
    });
    broadcastToRoom('scene:dirty', { dirty: next });
  }

  function markSceneDirty() {
    setSceneDirty(true);
  }

  function syncCharacterTokens(character) {
    const linkedTokens = state.tokens.filter(token => token.characterName === character.name);
    linkedTokens.forEach(token => {
      token.label = character.name;
      token.pronouns = character.pronouns;
      token.imageUrl = character.portraitUrl || token.imageUrl || null;
      token.hp = character.hp;
      token.maxHp = character.maxHp;
      token.tempHp = character.tempHp;
      token.conditionBadges = {
        conditions: [...(character.combat?.conditions || [])],
        concentration: !!character.combat?.concentration,
        exhaustion: Number(character.combat?.exhaustion) || 0
      };
      token.ownerUsername = character.ownerUsername || token.ownerUsername || null;
      token.ownerId = null;
      emitToken('token:update', token);
    });
    if (linkedTokens.length) markSceneDirty();
  }

  function refreshReactionForInitiativeEntry(entry) {
    if (!entry) return false;
    const token = entry.tokenId
      ? state.tokens.find(item => item.id === entry.tokenId)
      : null;
    const character = token?.characterName
      ? state.characters[token.characterName]
      : (!token ? state.characters[entry.name] : null);
    if (character) {
      normalizeCharacter(character);
      character.combat.reactionAvailable = true;
      syncCharacterTokens(character);
      emitCharacterUpdate(character);
      return true;
    }
    if (token?.kind !== 'npc') return false;
    normalizeToken(token);
    token.combat.reactionAvailable = true;
    syncNpcFromToken(token);
    emitToken('token:update', token);
    emitNpcRoster();
    return true;
  }

  function snapCoordinateToCell(value, gridSize, gridOffset = 0) {
    const v = Number(value) - gridOffset;
    return Math.floor(v / gridSize) * gridSize + gridSize / 2 + gridOffset;
  }

  function uniqueTokenLabel(baseLabel) {
    const base = String(baseLabel || 'Token').trim().slice(0, 90) || 'Token';
    const used = new Set(state.tokens.map(token => String(token.label || '').toLowerCase()));
    if (!used.has(base.toLowerCase())) return base;
    let number = 2;
    while (used.has(`${base} ${number}`.toLowerCase())) number += 1;
    return `${base} ${number}`.slice(0, 100);
  }

  function pointerColor(name) {
    let hash = 0;
    for (const char of String(name || 'Player')) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
    return `hsl(${Math.abs(hash) % 360} 68% 50%)`;
  }

  function doodleAuthorKey(socket) {
    return isDm(socket) ? `dm:${socket.id}` : `player:${socket.data.username}`;
  }

  function cleanDoodlePath(requested, socket) {
    if (!requested || !Array.isArray(requested.points)) return null;
    const points = requested.points.slice(0, 8000).map(point => ({
      x: Math.max(-5000, Math.min(50000, Number(point?.x) || 0)),
      y: Math.max(-5000, Math.min(50000, Number(point?.y) || 0))
    }));
    if (points.length < 2) return null;
    return {
      id: `d${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
      color: /^#[0-9a-f]{6}$/i.test(String(requested.color || '')) ? requested.color : '#d98a9e',
      width: Math.max(1, Math.min(20, Number(requested.width) || 3)),
      points,
      authorKey: doodleAuthorKey(socket)
    };
  }

  function pointToSegmentDistance(point, start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) return Math.hypot(point.x - start.x, point.y - start.y);
    const ratio = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
    return Math.hypot(point.x - (start.x + ratio * dx), point.y - (start.y + ratio * dy));
  }

  function cleanFogShape(requested) {
    if (!requested || !['reveal', 'hide'].includes(requested.mode)) return null;
    return {
      id: `f${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
      mode: requested.mode,
      x: Math.max(-5000, Math.min(50000, Number(requested.x) || 0)),
      y: Math.max(-5000, Math.min(50000, Number(requested.y) || 0)),
      width: Math.max(1, Math.min(50000, Number(requested.width) || 0)),
      height: Math.max(1, Math.min(50000, Number(requested.height) || 0))
    };
  }

  function removeInitiativeForTokenIds(tokenIds, initiative = state.initiative) {
    const ids = new Set(tokenIds);
    const currentId = initiative.entries[initiative.currentIndex]?.id || null;
    initiative.entries = initiative.entries.filter(entry => !ids.has(entry.tokenId));
    initiative.currentIndex = currentId ? initiative.entries.findIndex(entry => entry.id === currentId) : -1;
    if (initiative.currentIndex < 0 && initiative.entries.length) initiative.currentIndex = 0;
  }

  function upsertInitiativeEntry({ name, value, tokenId }) {
    const safeName = String(name || 'Unnamed').trim().slice(0, 100) || 'Unnamed';
    const currentId = state.initiative.entries[state.initiative.currentIndex]?.id || null;
    const normalizedName = safeName.toLowerCase();
    let entry = state.initiative.entries.find(item =>
      (tokenId && item.tokenId === tokenId) || String(item.name).toLowerCase() === normalizedName
    );
    if (entry) {
      entry.name = safeName;
      entry.value = Number(value) || 0;
      if (tokenId) entry.tokenId = tokenId;
    } else {
      if (state.initiative.entries.length >= STATE_LIMITS.initiativeEntries) return null;
      entry = {
        id: `i${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
        name: safeName,
        value: Number(value) || 0,
        tokenId: tokenId || null
      };
      state.initiative.entries.push(entry);
    }
    state.initiative.entries.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    state.initiative.currentIndex = currentId
      ? state.initiative.entries.findIndex(item => item.id === currentId)
      : -1;
    return entry;
  }

  return {
    io,
    db,
    dmPin,
    defaultState,
    CONDITIONS,
    STATE_LIMITS,
    ready,
    close,
    flush,
    broadcastToRoom,
    connectedSockets,
    joinRoomChannel,
    get state() { return state; },
    get roomId() { return mysqlRoomId; },
    applyNpcToToken,
    authenticateIdentity,
    authSessionIdentity,
    broadcastState,
    cleanDoodlePath,
    pointToSegmentDistance,
    cleanFogShape,
    cleanLibraryFile,
    cleanLibraryFolder,
    cleanNotification,
    clearLibraryBroadcast,
    cloneJson,
    controlsToken,
    createAuthSession,
    deny,
    doodleAuthorKey,
    emitCharacterUpdate,
    emitLibraryBroadcast,
    emitLibraryUpdate,
    emitPuzzleState,
    updatePuzzleState,
    emitNotifications,
    emitOnlineUsers,
    emitNpcRoster,
    emitSavedScenes,
    emitSceneUpdate,
    emitToken,
    isDm,
    makePasswordRecord,
    markSceneDirty,
    normalizeJukebox,
    persistJukebox,
    normalizeLibrary,
    persistLibrary,
    persistSavedScene,
    deleteSavedScene,
    normalizeNotifications,
    normalizeCharacter,
    normalizeNpc,
    normalizeToken,
    cleanInventory,
    resetLongRestItemUsage,
    resetLongRestFeatureUses,
    onlineUsers,
    normalizeUsername,
    npcFromToken,
    ownsCharacter,
    persistState,
    persistStateNow,
    persistNotifications,
    persistInitiative,
    persistRoll,
    decrementShopStock,
    pointerColor,
    persistenceStatus,
    publicDoodlePath,
    publicNotifications,
    publicStateFor,
    publicToken,
    revokeAuthSession,
    revokeAuthSessionsForUsername,
    listPlayerAccounts,
    listRoomsForUser,
    resolveInviteRoomId,
    resetPlayerPassword,
    removeLibraryFileAsset,
    removeInitiativeForTokenIds,
    refreshReactionForInitiativeEntry,
    scheduleLibraryBroadcastExpiry,
    setSceneDirty,
    snapCoordinateToCell,
    syncCharacterTokens,
    syncCombatFields,
    syncNpcFromToken,
    syncNpcRosterFromTokens,
    uniqueTokenLabel,
    upsertInitiativeEntry,
    validPassword,
    validUsername,
    barbarianCharacter,
    characterWearsHeavyArmor,
    barbarianRageMaxUses,
    barbarianRageDamageBonus,
    verifyPassword
  };
}

module.exports = { CONDITIONS, createRoom };

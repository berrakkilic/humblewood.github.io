const path = require('path');
const { pathToFileURL } = require('url');
const { createClient } = require('@libsql/client');
const mysql = require('mysql2/promise');

const IMPORT_VERSION = '004_import_room_features';

function json(value, fallback = null) {
  return JSON.stringify(value === undefined ? fallback : value);
}

function number(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function date(value, fallback = Date.now()) {
  return new Date(number(value, fallback));
}

async function main() {
  const mysqlUrl = String(process.env.MYSQL_URL || '').trim();
  if (!mysqlUrl) throw new Error('Set MYSQL_URL to the target MySQL database connection URL.');
  const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const source = createClient({ url: pathToFileURL(path.join(dataDir, 'local.db')).href });
  const target = await mysql.createConnection({ uri: mysqlUrl, timezone: 'Z' });

  try {
    const [versions] = await target.execute(
      'SELECT version FROM schema_migrations WHERE version IN (?, ?, ?, ?, ?)',
      ['001_initial_schema', '002_scene_initiative_entries', '003_room_active_file', '003_import_initial_room', IMPORT_VERSION]
    );
    const versionSet = new Set(versions.map(row => row.version));
    if (!versionSet.has('003_room_active_file')) {
      throw new Error('Run npm run migrate:mysql to apply all schema migrations first.');
    }
    if (!versionSet.has('003_import_initial_room')) {
      throw new Error('Run npm run import:room:mysql before importing room features.');
    }
    if (versionSet.has(IMPORT_VERSION)) {
      console.log('Initial room feature data has already been imported.');
      return;
    }

    const result = await source.execute('SELECT data FROM state WHERE id = 1');
    const state = result.rows[0] ? JSON.parse(result.rows[0].data) : {};
    const [roomRows] = await target.execute(
      `SELECT id, settings FROM rooms
       WHERE JSON_UNQUOTE(JSON_EXTRACT(settings, '$.sourceVersion')) = '1'
       ORDER BY id LIMIT 1`
    );
    const room = roomRows[0];
    if (!room) throw new Error('Could not find the initial imported campaign room.');
    const roomId = Number(room.id);

    await target.beginTransaction();
    try {
      const legacyFileIds = new Map();
      const folders = Array.isArray(state.library?.folders) ? state.library.folders : [];
      const pending = [...folders];
      while (pending.length) {
        let progress = false;
        for (let index = pending.length - 1; index >= 0; index -= 1) {
          const folder = pending[index] || {};
          const folderId = String(folder.id || `folder_${index}`);
          const parentId = folder.parentId ? legacyFileIds.get(String(folder.parentId)) : null;
          if (folder.parentId && !parentId && pending.some(candidate => String(candidate?.id || '') === String(folder.parentId))) continue;
          const [inserted] = await target.execute(
            `INSERT INTO room_files
              (room_id,file_path,name,file_type,mime_type,size_bytes,parent_id,legacy_key,created_by,created_at)
             VALUES (?,NULL,?,'FOLDER',NULL,0,?,?,1,?)`,
            [roomId, String(folder.name || 'Folder').slice(0, 255), parentId || null,
              `folder:${folderId}`, date(folder.createdAt)]
          );
          legacyFileIds.set(folderId, Number(inserted.insertId));
          pending.splice(index, 1);
          progress = true;
        }
        if (!progress) {
          for (const folder of pending.splice(0)) {
            const folderId = String(folder?.id || `folder_${legacyFileIds.size}`);
            const [inserted] = await target.execute(
              `INSERT INTO room_files
                (room_id,file_path,name,file_type,mime_type,size_bytes,parent_id,legacy_key,created_by,created_at)
               VALUES (?,NULL,?,'FOLDER',NULL,0,NULL,?,1,?)`,
              [roomId, String(folder?.name || 'Folder').slice(0, 255),
                `folder:${folderId}`, date(folder?.createdAt)]
            );
            legacyFileIds.set(folderId, Number(inserted.insertId));
          }
        }
      }

      const files = Array.isArray(state.library?.files) ? state.library.files : [];
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index] || {};
        const legacyKey = String(file.id || `file_${index}`);
        const [inserted] = await target.execute(
          `INSERT INTO room_files
            (room_id,file_path,name,file_type,mime_type,size_bytes,parent_id,legacy_key,created_by,created_at)
           VALUES (?,?,?,'FILE',?,?,?,?,1,?)`,
          [roomId, file.url ? String(file.url).slice(0, 512) : null, String(file.name || 'File').slice(0, 255),
            String(file.mimeType || 'application/octet-stream').slice(0, 120),
            Math.max(0, number(file.size)), legacyFileIds.get(String(file.folderId || '')) || null,
            `file:${legacyKey}`, date(file.createdAt)]
        );
        legacyFileIds.set(legacyKey, Number(inserted.insertId));
      }

      const broadcast = state.library?.broadcast;
      const broadcastFileId = broadcast?.fileId ? legacyFileIds.get(String(broadcast.fileId)) : null;
      if (broadcastFileId) {
        await target.execute('UPDATE rooms SET active_room_file_id=? WHERE id=?', [broadcastFileId, roomId]);
      }

      for (const [key, value] of Object.entries(state.puzzleStates || {})) {
        if (key.endsWith(':updatedAt')) continue;
        const updatedAt = state.puzzleStates[`${key}:updatedAt`];
        await target.execute(
          `INSERT INTO puzzle_states (room_id,puzzle_key,state,updated_at) VALUES (?,?,?,?)`,
          [roomId, key.slice(0, 255), json(value, null), date(updatedAt)]
        );
      }

      for (let index = 0; index < (state.rollLog || []).length; index += 1) {
        const roll = state.rollLog[index] || {};
        const description = [roll.characterName, roll.npcId, roll.label].filter(Boolean).join(' · ').slice(0, 255) || null;
        await target.execute(
          `INSERT INTO dice_rolls
            (room_id,user_id,name_display,description,dice_expression,raw_rolls,result,created_at)
           VALUES (?,NULL,?,?,?,?,?,?)`,
          [roomId, String(roll.name || 'Player').slice(0, 255), description,
            String(roll.expression || `${number(roll.count, 1)}d${number(roll.sides, 20)}`).slice(0, 255),
            json({ version: 1, sourceRoll: roll }, {}), number(roll.total), date(roll.ts)]
        );
      }

      for (const [itemKey, stockState] of Object.entries(state.shopStock || {})) {
        await target.execute(
          `INSERT INTO shop_stock (room_id,item_key,stock_state) VALUES (?,?,?)`,
          [roomId, itemKey.slice(0, 255), json(stockState, null)]
        );
      }

      for (let index = 0; index < (state.notifications || []).length; index += 1) {
        const notification = state.notifications[index] || {};
        const key = String(notification.id || `notification_${index}`).slice(0, 140);
        const kind = notification.type === 'safety' ? 'SAFETY' : 'QUESTION';
        await target.execute(
          `INSERT INTO notifications
            (room_id,notification_key,recipient_user_id,notification_type,payload,created_at,expires_at)
           VALUES (?,?,1,?,?,?,NULL)`,
          [roomId, key, kind, json({ version: 1, notification }, {}), date(notification.createdAt)]
        );
      }

      const settings = typeof room.settings === 'string' ? JSON.parse(room.settings) : room.settings;
      const roomSettings = {
        ...settings,
        legacyRoomFlags: { sceneDirty: !!state.sceneDirty, fog: state.fog || [] }
      };
      await target.execute(
        'UPDATE rooms SET settings_version=1, settings=? WHERE id=?',
        [json(roomSettings, {}), roomId]
      );
      await target.execute('INSERT INTO schema_migrations (version) VALUES (?)', [IMPORT_VERSION]);
      await target.commit();
      console.log(JSON.stringify({
        imported: true,
        roomId,
        diceRolls: (state.rollLog || []).length,
        libraryFolders: folders.length,
        libraryFiles: files.length,
        puzzleStates: Object.keys(state.puzzleStates || {}).filter(key => !key.endsWith(':updatedAt')).length,
        notifications: (state.notifications || []).length,
        shopStockItems: Object.keys(state.shopStock || {}).length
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
  console.error('MySQL room feature import failed:', error.message);
  process.exitCode = 1;
});

const path = require('path');
const { pathToFileURL } = require('url');
const { createClient } = require('@libsql/client');
const mysql = require('mysql2/promise');

const IMPORT_VERSION = '005_import_room_state_snapshot';

async function main() {
  const mysqlUrl = String(process.env.MYSQL_URL || '').trim();
  if (!mysqlUrl) throw new Error('Set MYSQL_URL to the target MySQL database connection URL.');
  const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const source = createClient({ url: pathToFileURL(path.join(dataDir, 'local.db')).href });
  const target = await mysql.createConnection({ uri: mysqlUrl });

  try {
    const [versions] = await target.execute(
      'SELECT version FROM schema_migrations WHERE version IN (?, ?, ?, ?)',
      ['003_import_initial_room', '004_import_room_features', '004_room_state_snapshots', IMPORT_VERSION]
    );
    const applied = new Set(versions.map(row => row.version));
    if (!applied.has('004_room_state_snapshots')) {
      throw new Error('Run npm run migrate:mysql before importing the room snapshot.');
    }
    if (!applied.has('003_import_initial_room')) {
      throw new Error('Run npm run import:room:mysql before importing the room snapshot.');
    }
    if (applied.has(IMPORT_VERSION)) {
      console.log('Initial room state snapshot has already been imported.');
      return;
    }

    const sourceResult = await source.execute('SELECT data FROM state WHERE id = 1');
    const state = sourceResult.rows[0] ? JSON.parse(sourceResult.rows[0].data) : {};
    const [roomRows] = await target.execute(
      `SELECT id FROM rooms
       WHERE JSON_UNQUOTE(JSON_EXTRACT(settings, '$.sourceVersion')) = '1'
       ORDER BY id LIMIT 1`
    );
    if (!roomRows.length) throw new Error('Could not find the initial imported campaign room.');
    const roomId = Number(roomRows[0].id);

    await target.beginTransaction();
    try {
      await target.execute(
        `INSERT INTO room_state_snapshots (room_id,schema_version,data) VALUES (?,1,?)
         ON DUPLICATE KEY UPDATE schema_version=VALUES(schema_version),data=VALUES(data)`,
        [roomId, JSON.stringify(state)]
      );
      await target.execute('INSERT INTO schema_migrations (version) VALUES (?)', [IMPORT_VERSION]);
      await target.commit();
      console.log(JSON.stringify({ imported: true, roomId, snapshotVersion: 1 }));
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
  console.error('MySQL room snapshot import failed:', error.message);
  process.exitCode = 1;
});

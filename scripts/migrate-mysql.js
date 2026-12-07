const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const MIGRATIONS = [
  '001_initial_schema',
  '002_scene_initiative_entries',
  '003_room_active_file',
  '004_room_state_snapshots',
  '005_jukebox_source',
  '006_character_class_uniqueness',
  '007_statblock_item_links'
];
const MIGRATION_DIR = path.join(__dirname, '..', 'migrations', 'mysql');

async function main() {
  const mysqlUrl = String(process.env.MYSQL_URL || '').trim();
  if (!mysqlUrl) throw new Error('Set MYSQL_URL to the target MySQL database connection URL.');

  const connection = await mysql.createConnection({ uri: mysqlUrl, multipleStatements: true });
  try {
    await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(190) NOT NULL PRIMARY KEY,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    for (const version of MIGRATIONS) {
      const [rows] = await connection.execute(
        'SELECT version FROM schema_migrations WHERE version = ?', [version]
      );
      if (rows.length) continue;

      if (version === '001_initial_schema') {
        const [existingTables] = await connection.execute(
          `SELECT table_name FROM information_schema.tables
           WHERE table_schema = DATABASE() AND table_name <> 'schema_migrations'`
        );
        if (existingTables.length) {
          throw new Error(
            'The target database is not empty but has no initial migration record. Inspect it before applying schema.'
          );
        }
      }

      let alreadyPresent = false;
      if (version === '002_scene_initiative_entries') {
        const [columns] = await connection.execute(
          `SELECT column_name FROM information_schema.columns
           WHERE table_schema = DATABASE() AND table_name = 'initiative_states' AND column_name = 'entries'`
        );
        alreadyPresent = columns.length > 0;
      }
      if (version === '003_room_active_file') {
        const [columns] = await connection.execute(
          `SELECT column_name FROM information_schema.columns
           WHERE table_schema = DATABASE() AND table_name = 'rooms' AND column_name = 'active_room_file_id'`
        );
        alreadyPresent = columns.length > 0;
      }
      if (version === '005_jukebox_source') {
        const [columns] = await connection.execute(
          `SELECT column_name FROM information_schema.columns
           WHERE table_schema = DATABASE() AND table_name = 'jukebox_songs' AND column_name = 'source'`
        );
        alreadyPresent = columns.length > 0;
      }
      if (version === '006_character_class_uniqueness') {
        const [indexes] = await connection.execute(
          `SELECT table_name,index_name FROM information_schema.statistics
           WHERE table_schema=DATABASE() AND index_name IN ('uq_character_classes_room_name','uq_subclasses_class_name')`
        );
        const present = new Set(indexes.map(index => String(index.index_name)));
        if (present.size > 0) {
          if (!present.has('uq_character_classes_room_name')) {
            await connection.query('ALTER TABLE character_classes ADD UNIQUE KEY uq_character_classes_room_name (room_id, name)');
          }
          if (!present.has('uq_subclasses_class_name')) {
            await connection.query('ALTER TABLE subclasses ADD UNIQUE KEY uq_subclasses_class_name (class_id, name)');
          }
          alreadyPresent = true;
        }
      }
      if (version === '007_statblock_item_links') {
        const [columns] = await connection.execute(
          `SELECT column_name FROM information_schema.columns
           WHERE table_schema=DATABASE() AND table_name='statblock_items'
             AND column_name IN ('id','ordering','container_statblock_item_id')`
        );
        const [constraints] = await connection.execute(
          `SELECT constraint_name FROM information_schema.key_column_usage
           WHERE constraint_schema=DATABASE() AND table_name='statblock_items'
             AND constraint_name='fk_statblock_items_container'`
        );
        alreadyPresent = columns.length === 3 && constraints.length > 0;
      }
      if (!alreadyPresent) {
        const sql = fs.readFileSync(path.join(MIGRATION_DIR, `${version}.sql`), 'utf8');
        await connection.query(sql);
      }
      await connection.execute('INSERT INTO schema_migrations (version) VALUES (?)', [version]);
      console.log(`Applied MySQL schema migration ${version}.`);
    }
  } finally {
    await connection.end();
  }
}

main().catch(error => {
  console.error('MySQL schema migration failed:', error.message);
  process.exitCode = 1;
});

const mysql = require('mysql2/promise');

function createMysqlClient(mysqlUrl) {
  if (!mysqlUrl) return null;

  const pool = mysql.createPool({
    uri: mysqlUrl,
    connectionLimit: 10,
    waitForConnections: true,
    queueLimit: 0,
    timezone: 'Z'
  });

  const ready = (async () => {
    await pool.query('SELECT 1');
    const [rows] = await pool.execute(
      'SELECT version FROM schema_migrations WHERE version = ?',
      ['006_character_class_uniqueness']
    );
    if (!rows.length) {
      throw new Error('MySQL schema is not current. Run npm run migrate:mysql first.');
    }
  })();

  return {
    pool,
    ready,
    async close() {
      await pool.end();
    }
  };
}

module.exports = { createMysqlClient };

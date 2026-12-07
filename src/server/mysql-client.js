const mysql = require('mysql2/promise');

const MYSQL_STARTUP_RETRIES = 30;
const MYSQL_STARTUP_RETRY_DELAY_MS = 1000;
const MYSQL_RETRYABLE_CONNECTION_ERRORS = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH',
  'ENOTFOUND', 'EAI_AGAIN', 'PROTOCOL_CONNECTION_LOST'
]);

function delay(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function waitForMysqlConnection(pool) {
  for (let attempt = 1; attempt <= MYSQL_STARTUP_RETRIES; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (error) {
      if (!MYSQL_RETRYABLE_CONNECTION_ERRORS.has(error.code) || attempt === MYSQL_STARTUP_RETRIES) {
        throw error;
      }
      await delay(MYSQL_STARTUP_RETRY_DELAY_MS);
    }
  }
}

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
    await waitForMysqlConnection(pool);
    let rows;
    try {
      [rows] = await pool.execute(
        'SELECT version FROM schema_migrations WHERE version = ?',
        ['007_statblock_item_links']
      );
    } catch (error) {
      if (error.code === 'ER_NO_SUCH_TABLE') {
        throw new Error('MySQL schema is not initialized. Run npm run migrate:mysql first.');
      }
      throw error;
    }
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

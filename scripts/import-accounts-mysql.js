const path = require('path');
const { createClient } = require('@libsql/client');
const mysql = require('mysql2/promise');

async function main() {
  const mysqlUrl = String(process.env.MYSQL_URL || '').trim();
  if (!mysqlUrl) throw new Error('Set MYSQL_URL to the target MySQL database connection URL.');

  const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const source = createClient({ url: require('url').pathToFileURL(path.join(dataDir, 'local.db')).href });
  const target = await mysql.createConnection({ uri: mysqlUrl, timezone: 'Z' });
  try {
    const [versions] = await target.execute(
      'SELECT version FROM schema_migrations WHERE version = ?',
      ['001_initial_schema']
    );
    if (!versions.length) throw new Error('Run npm run migrate:mysql before importing accounts.');

    const result = await source.execute('SELECT username, display_name, password_hash, salt, created_at FROM player_accounts');
    let imported = 0;
    let alreadyPresent = 0;
    for (const account of result.rows) {
      const [existingRows] = await target.execute(
        'SELECT password_hash, password_salt FROM users WHERE username = ? AND is_system = FALSE',
        [account.username]
      );
      const existing = existingRows[0];
      if (existing) {
        if (String(existing.password_hash) !== String(account.password_hash)
          || String(existing.password_salt) !== String(account.salt)) {
          throw new Error(`Account ${account.username} already exists in MySQL with different credentials; import stopped.`);
        }
        alreadyPresent += 1;
        continue;
      }
      await target.execute(
        `INSERT INTO users (username, display_name, password_hash, password_salt, is_system, created_at)
         VALUES (?, ?, ?, ?, FALSE, ?)`,
        [account.username, account.display_name, account.password_hash, account.salt,
          new Date(Number(account.created_at) || Date.now())]
      );
      imported += 1;
    }
    console.log(`Imported ${imported} player accounts; ${alreadyPresent} matching accounts were already present. Sessions were not imported.`);
  } finally {
    await source.close();
    await target.end();
  }
}

main().catch(error => {
  console.error('MySQL account import failed:', error.message);
  process.exitCode = 1;
});

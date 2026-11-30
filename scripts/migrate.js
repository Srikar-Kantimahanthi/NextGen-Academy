require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });

const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { getConnectionPool } = require('../backend/config/database');

async function run() {
  const databaseName = process.env.DB_NAME;
  if (!databaseName || !/^[A-Za-z0-9_]+$/.test(databaseName)) {
    throw new Error('DB_NAME must be configured and contain only letters, numbers, or underscores.');
  }
  const migrationCredentialsConfigured = Boolean(process.env.DB_MIGRATION_USER || process.env.DB_MIGRATION_PASSWORD);
  if (migrationCredentialsConfigured && (!process.env.DB_MIGRATION_USER || process.env.DB_MIGRATION_PASSWORD === undefined)) {
    throw new Error('Set both DB_MIGRATION_USER and DB_MIGRATION_PASSWORD, or leave both unset.');
  }
  const runtimeUser = process.env.DB_USER;
  const runtimePassword = process.env.DB_PASSWORD;
  const config = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: migrationCredentialsConfigured ? process.env.DB_MIGRATION_USER : runtimeUser,
    password: migrationCredentialsConfigured ? process.env.DB_MIGRATION_PASSWORD : runtimePassword
  };
  if (!config.host || !config.user || config.password === undefined
    || !Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error('Configure DB_HOST, DB_PORT, DB_USER, and DB_PASSWORD before running migrations.');
  }

  const bootstrap = await mysql.createConnection(config);
  try {
    await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  } finally {
    await bootstrap.end();
  }

  process.env.DB_USER = config.user;
  process.env.DB_PASSWORD = config.password;
  const pool = getConnectionPool();
  try {
    await pool.execute(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        migration_name VARCHAR(190) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    );
    const migrationDirectory = path.resolve(__dirname, '..', 'database', 'migrations');
    const migrations = (await fs.readdir(migrationDirectory))
      .filter(name => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
      .sort();
    for (const migrationName of migrations) {
      const [existing] = await pool.execute('SELECT migration_name FROM schema_migrations WHERE migration_name = ?', [migrationName]);
      if (existing.length) continue;
      const contents = await fs.readFile(path.join(migrationDirectory, migrationName), 'utf8');
      const statements = contents.split(';').map(statement => statement.trim()).filter(Boolean);
      for (const statement of statements) await pool.query(statement);
      await pool.execute('INSERT INTO schema_migrations (migration_name) VALUES (?)', [migrationName]);
      console.log(`Applied ${migrationName}`);
    }
    console.log('Database migrations completed.');
  } finally {
    await pool.end();
    process.env.DB_USER = runtimeUser;
    process.env.DB_PASSWORD = runtimePassword;
  }
}

run().catch(error => {
  console.error(error.message || 'Database migration failed.');
  process.exitCode = 1;
});

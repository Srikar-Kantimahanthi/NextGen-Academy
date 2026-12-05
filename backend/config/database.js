const mysql = require('mysql2/promise');

let pool;

function getConnectionPool() {
  if (pool) return pool;

  const required = ['DB_HOST', 'DB_USER', 'DB_NAME'];
  const missing = required.filter(name => !process.env[name]);
  if (process.env.DB_PASSWORD === undefined) missing.push('DB_PASSWORD');
  if (missing.length) {
    const error = new Error(`Missing database configuration: ${missing.join(', ')}`);
    error.code = 'DB_CONFIG_MISSING';
    throw error;
  }

  const port = Number(process.env.DB_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error('DB_PORT must be an integer between 1 and 65535.');
    error.code = 'DB_CONFIG_INVALID';
    throw error;
  }

  pool = mysql.createPool({
    host: process.env.DB_HOST,
    port,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
     ssl: process.env.DB_SSL === 'true'
      ? { minVersion: 'TLSv1.2' }
      : undefined,
    connectTimeout: 5000,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    multipleStatements: false
  });

  return pool;
}

async function checkDatabaseConnection() {
  const connectionPool = getConnectionPool();
  const [rows] = await connectionPool.query(
    'SELECT DATABASE() AS database_name, @@hostname AS server_name, @@port AS server_port'
  );
  return rows[0];
}

async function closeDatabasePool() {
  if (!pool) return;
  const currentPool = pool;
  pool = undefined;
  await currentPool.end();
}

module.exports = {
  getConnectionPool,
  checkDatabaseConnection,
  closeDatabasePool
};

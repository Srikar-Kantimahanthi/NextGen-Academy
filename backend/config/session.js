const crypto = require('node:crypto');
const session = require('express-session');
const MySQLSessionStore = require('../auth/mysql-session-store');
const { getConnectionPool } = require('./database');

const isProduction = process.env.NODE_ENV === 'production';
const configuredSecret = process.env.SESSION_SECRET;

if (isProduction && (!configuredSecret || Buffer.byteLength(configuredSecret, 'utf8') < 32)) {
  throw new Error('SESSION_SECRET must contain at least 32 bytes in production.');
}

const secret = configuredSecret || crypto.randomBytes(48).toString('hex');
if (!configuredSecret && !isProduction) {
  console.warn('SESSION_SECRET is unset; development sessions will expire when the server restarts.');
}

const sessionStore = new MySQLSessionStore(getConnectionPool);
const sessionMiddleware = session({
  name: 'nga.sid',
  secret,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/'
  }
});

module.exports = { sessionMiddleware, sessionStore };

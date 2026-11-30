const session = require('express-session');

class MySQLSessionStore extends session.Store {
  constructor(getPool) {
    super();
    this.getPool = getPool;
    this.lastCleanup = 0;
  }

  get(sessionId, callback) {
    if (Date.now() - this.lastCleanup > 15 * 60 * 1000) {
      this.lastCleanup = Date.now();
      this.getPool().execute('DELETE FROM sessions WHERE expires <= ?', [Math.floor(Date.now() / 1000)])
        .catch(() => console.warn('Expired session cleanup did not complete.'));
    }
    this.getPool().execute(
      'SELECT data FROM sessions WHERE session_id = ? AND expires > ?',
      [sessionId, Math.floor(Date.now() / 1000)]
    ).then(([rows]) => {
      if (!rows.length) return callback(null, null);
      callback(null, JSON.parse(rows[0].data));
    }).catch(callback);
  }

  set(sessionId, value, callback = () => {}) {
    const expires = value.cookie && value.cookie.expires
      ? Math.floor(new Date(value.cookie.expires).getTime() / 1000)
      : Math.floor((Date.now() + 8 * 60 * 60 * 1000) / 1000);
    this.getPool().execute(
      `INSERT INTO sessions (session_id, expires, data) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE expires = VALUES(expires), data = VALUES(data)`,
      [sessionId, expires, JSON.stringify(value)]
    ).then(() => callback()).catch(callback);
  }

  destroy(sessionId, callback = () => {}) {
    this.getPool().execute('DELETE FROM sessions WHERE session_id = ?', [sessionId])
      .then(() => callback())
      .catch(callback);
  }

  touch(sessionId, value, callback = () => {}) {
    const expires = value.cookie && value.cookie.expires
      ? Math.floor(new Date(value.cookie.expires).getTime() / 1000)
      : Math.floor((Date.now() + 8 * 60 * 60 * 1000) / 1000);
    this.getPool().execute('UPDATE sessions SET expires = ? WHERE session_id = ?', [expires, sessionId])
      .then(() => callback())
      .catch(callback);
  }
}

module.exports = MySQLSessionStore;

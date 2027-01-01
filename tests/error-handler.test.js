const assert = require('node:assert/strict');
const { test } = require('node:test');
const { errorHandler } = require('../backend/middleware/errorHandler');

function invokeErrorHandler(error) {
  const response = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  errorHandler(error, {}, response, () => {});
  return response;
}

test('database schema errors are distinguished from connection/configuration errors', () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const missingTable = invokeErrorHandler({ code: 'ER_NO_SUCH_TABLE' });
    assert.equal(missingTable.statusCode, 503);
    assert.equal(missingTable.body.message, 'Application database schema is incomplete. Contact the site administrator.');

    const missingColumn = invokeErrorHandler({ code: 'ER_BAD_FIELD_ERROR' });
    assert.equal(missingColumn.statusCode, 503);
    assert.equal(missingColumn.body.message, 'Application database schema is incomplete. Contact the site administrator.');

    const connectionError = invokeErrorHandler({ code: 'ECONNREFUSED' });
    assert.equal(connectionError.statusCode, 503);
    assert.equal(connectionError.body.message, 'Service unavailable. Check the server database configuration and connection.');
  } finally {
    console.warn = originalWarn;
  }
});

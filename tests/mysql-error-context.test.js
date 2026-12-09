const assert = require('node:assert/strict');
const { test } = require('node:test');
const { errorHandler } = require('../backend/middleware/errorHandler');
const { getMissingTableName } = require('../backend/utils/mysql-error');

test('missing-table diagnostics expose only the table identifier', () => {
  assert.equal(
    getMissingTableName({
      code: 'ER_NO_SUCH_TABLE',
      sqlMessage: "Table 'private_database.academy_trainers' doesn't exist"
    }),
    'academy_trainers'
  );
  assert.equal(
    getMissingTableName({
      code: 'ER_NO_SUCH_TABLE',
      message: "Table 'lms_assignment_reminders' doesn't exist"
    }),
    'lms_assignment_reminders'
  );
  assert.equal(
    getMissingTableName({
      code: 'ER_NO_SUCH_TABLE',
      sqlMessage: "Table 'private_database.bad-table' doesn't exist"
    }),
    undefined
  );
  assert.equal(
    getMissingTableName({
      code: 'ER_ACCESS_DENIED_ERROR',
      sqlMessage: "Table 'private_database.academy_trainers' doesn't exist"
    }),
    undefined
  );
});

test('API schema diagnostics log the missing table without database or SQL details', () => {
  const logged = [];
  const originalWarn = console.warn;
  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  console.warn = (...args) => logged.push(args);
  try {
    errorHandler({
      code: 'ER_NO_SUCH_TABLE',
      sqlMessage: "Table 'private_database.academy_trainers' doesn't exist",
      message: "Table 'private_database.academy_trainers' doesn't exist; sensitive SQL values"
    }, {}, response, () => {});
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(response.statusCode, 503);
  assert.equal(logged[0][1].missingTable, 'academy_trainers');
  assert.equal(JSON.stringify(logged).includes('private_database'), false);
  assert.equal(JSON.stringify(logged).includes('sensitive SQL values'), false);
});

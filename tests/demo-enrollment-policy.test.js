const assert = require('node:assert/strict');
const { test } = require('node:test');
const { isAdminDemoEnrollmentEnabled } = require('../backend/services/demo-enrollment-policy');

test('production demo enrollment requires its explicit production flag', () => {
  assert.equal(isAdminDemoEnrollmentEnabled({
    NODE_ENV: 'production',
    TEST_ENROLLMENT_ENABLED: 'true'
  }), false);
  assert.equal(isAdminDemoEnrollmentEnabled({
    NODE_ENV: 'production',
    ADMIN_DEMO_ENROLLMENT_ENABLED: 'true'
  }), true);
  assert.equal(isAdminDemoEnrollmentEnabled({
    NODE_ENV: 'production',
    ADMIN_DEMO_ENROLLMENT_ENABLED: 'false'
  }), false);
});

test('the isolated test enrollment flag remains limited to non-production environments', () => {
  assert.equal(isAdminDemoEnrollmentEnabled({
    NODE_ENV: 'test',
    TEST_ENROLLMENT_ENABLED: 'true'
  }), true);
  assert.equal(isAdminDemoEnrollmentEnabled({
    NODE_ENV: 'development',
    TEST_ENROLLMENT_ENABLED: 'false'
  }), false);
});

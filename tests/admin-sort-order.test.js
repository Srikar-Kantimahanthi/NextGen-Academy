'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const adminOperations = require('../backend/routes/admin-operations.routes');

const fields = ['name', 'sort_order'];

for (const operation of ['create', 'update']) {
  test(`${operation} defaults a missing sort_order to zero`, () => {
    const body = { name: 'Example' };
    assert.equal(adminOperations.normalizeSortOrder(body, fields), body);
    assert.equal(body.sort_order, 0);
  });

  test(`${operation} defaults a blank sort_order to zero`, () => {
    const body = { name: 'Example', sort_order: '  ' };
    adminOperations.normalizeSortOrder(body, fields);
    assert.equal(body.sort_order, 0);
  });

  test(`${operation} defaults a null sort_order to zero`, () => {
    const body = { name: 'Example', sort_order: null };
    adminOperations.normalizeSortOrder(body, fields);
    assert.equal(body.sort_order, 0);
  });

  test(`${operation} preserves zero and positive sort_order values`, () => {
    for (const value of [0, 7, '7']) {
      const body = { name: 'Example', sort_order: value };
      adminOperations.normalizeSortOrder(body, fields);
      assert.equal(body.sort_order, value);
    }
  });
}

test('does not add sort_order to records that do not use the field', () => {
  const body = { name: 'Example' };
  adminOperations.normalizeSortOrder(body, ['name']);
  assert.equal(Object.hasOwn(body, 'sort_order'), false);
});

const assert = require('node:assert/strict');
const path = require('node:path');
const { after, before, test } = require('node:test');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const app = require('../backend/app');
const { closeDatabasePool } = require('../backend/config/database');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
  await closeDatabasePool();
});

test('GET /api/health reports the running API', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 'ok',
    service: 'NextGen Academy API'
  });
});

test('GET /api/health/database reports a real configured connection or a safe unavailable status', async () => {
  const response = await fetch(`${baseUrl}/api/health/database`);
  const body = await response.json();

  if (response.status === 200) {
    const connected = body.status === 'ok' && body.database === 'connected';
    const unavailable = body.status === 'degraded' && body.database === 'unavailable';
    assert.ok(connected || unavailable, `Unexpected database health body: ${JSON.stringify(body)}`);
    assert.equal(JSON.stringify(body).includes(process.env.DB_PASSWORD || '\u0000'), false);
    return;
  }

  assert.fail(`Unexpected database health response: ${response.status} ${JSON.stringify(body)}`);
});

test('unknown API routes return a JSON 404', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    status: 'error',
    message: 'API route not found.'
  });
});

test('the public homepage is served by Express', async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.match(await response.text(), /data-page="home"/);
});

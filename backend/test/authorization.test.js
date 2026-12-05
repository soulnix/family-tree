import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  process.env.FRONTEND_ORIGIN = 'https://unit-test.example';
  delete process.env.DATABASE_URL;
  server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test('rejects unauthenticated admin operations', async () => {
  const requests = [
    ['/api/auth/me', 'GET'],
    ['/api/stats', 'GET'],
    ['/api/audit', 'GET'],
    ['/api/people?all=true', 'GET'],
    ['/api/castes', 'POST'],
    ['/api/gotras', 'POST'],
    ['/api/people', 'POST'],
    ['/api/people/1', 'PUT'],
    ['/api/people/1', 'DELETE'],
  ];

  for (const [path, method] of requests) {
    const response = await fetch(baseUrl + path, {
      method,
      headers: {
        Origin: 'https://unit-test.example',
        ...(method === 'POST' || method === 'PUT' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' || method === 'PUT' ? { body: '{}' } : {}),
    });
    assert.equal(response.status, 401, method + ' ' + path + ' must require authentication');
  }
});

test('rejects browser requests from origins outside the allowlist', async () => {
  const response = await fetch(baseUrl + '/api/castes', {
    headers: { Origin: 'https://unapproved.example' },
  });
  assert.equal(response.status, 403);
});

test('reports database unavailability with a service-unavailable status', async () => {
  const response = await fetch(baseUrl + '/api/health');
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    error: { code: 'DATABASE_UNAVAILABLE', message: 'The database is currently unavailable.' },
  });
});

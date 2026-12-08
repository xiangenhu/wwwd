import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { accessFor, installAccessRoutes } from '../src/access.js';
import { actorMiddleware } from '../src/auth.js';

test('administrator requires configured allowlist and verified central subject', () => {
  const env = { ADMIN_EMAILS: ' Admin@Example.com , second@example.com ' };
  const req = {
    gatewayUser: { sub: 'stable', email: 'admin@example.com' },
    studioSessionVerified: true,
  };
  assert.equal(accessFor(req, env).administrator, true);
  assert.equal(accessFor(req, {}).administrator, false, 'no implicit founder bypass');
  assert.equal(accessFor({ ...req, studioSessionVerified: false }, env).administrator, false);
  assert.equal(
    accessFor({ ...req, gatewayUser: { email: 'admin@example.com' } }, env).administrator,
    false,
  );
  assert.equal(
    accessFor({ ...req, gatewayUser: { sub: 'other', email: 'learner@example.com' } }, env).role,
    'learner',
  );
  assert.equal(
    accessFor(
      { body: req, headers: { 'x-role': 'administrator', email: 'admin@example.com' } },
      env,
    ).role,
    'anonymous',
  );
});

test('direct admin API denies spoofed, ordinary and revoked sessions', async (t) => {
  const previous = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = 'admin@example.com';
  t.after(() => {
    if (previous === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = previous;
  });
  let user = null;
  const app = express();
  app.use(actorMiddleware({ verifySession: async () => user }));
  installAccessRoutes(app);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = () =>
    fetch(base + '/api/admin/status', {
      headers: { 'x-role': 'administrator', email: 'admin@example.com' },
    });
  assert.equal((await call()).status, 401);
  user = { sub: 'learner', email: 'learner@example.com' };
  assert.equal((await call()).status, 403);
  user = { sub: 'admin', email: 'admin@example.com' };
  const allowed = await call();
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('cache-control'), 'no-store');
  assert.equal((await allowed.json()).role, 'administrator');
  user = null; // Same verifier used by real middleware, after revocation/cache expiry.
  assert.equal((await call()).status, 401);
  assert.equal((await (await fetch(base + '/api/access')).json()).administrator, false);
});

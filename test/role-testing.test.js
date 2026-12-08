import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { installRoleTesting } from '../src/role-testing.js';
import { installAccessRoutes } from '../src/access.js';

test('synthetic roles isolate actor, records, tabs, expiry and external operations', async (t) => {
  const previous = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = 'admin@example.com';
  t.after(() => {
    if (previous === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = previous;
  });
  let now = Date.now(),
    revoked = false;
  const audit = [];
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const email = req.headers['x-fixture-user'];
    if (email && !revoked) {
      req.gatewayUser = { sub: email, email };
      req.studioSessionVerified = true;
      req.studioSessionBinding = req.headers['x-fixture-binding'] || 'private-session-one';
      req.actor = { identity: 'pseudonymous-real-actor' };
    }
    next();
  });
  installRoleTesting(app, { now: () => now, audit: (event) => audit.push(event) });
  installAccessRoutes(app);
  let productionCalls = 0;
  app.use((_req, res) => {
    productionCalls++;
    res.status(500).json({ error: 'production path reached' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const tabId = crypto.randomUUID();
  const call = (
    path,
    { user = 'admin@example.com', token, tab = tabId, method = 'GET', body, binding } = {},
  ) =>
    fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(user ? { 'x-fixture-user': user } : {}),
        ...(token ? { 'x-wwwd-test-session': token, 'x-wwwd-test-tab': tab } : {}),
        ...(binding ? { 'x-fixture-binding': binding } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const start = (role, user) =>
    call('/api/testing/start', { user, method: 'POST', body: { role, tabId } });
  assert.equal((await start('learner', '')).status, 401);
  assert.equal((await start('learner', 'learner@example.com')).status, 403);
  assert.equal((await start('invented-role')).status, 422);
  for (const role of ['learner', 'administrator']) {
    const session = await (await start(role)).json();
    const token = session.token;
    assert.equal((await call('/api/access', { token, tab: crypto.randomUUID() })).status, 403);
    assert.equal(
      (await call('/api/access', { token, binding: 'other-central-session' })).status,
      403,
    );
    assert.equal((await call('/api/access', { token, user: 'other@example.com' })).status, 403);
    const access = await (await call('/api/access', { token })).json();
    const health = await call('/api/health', { token });
    assert.equal(health.status, 200);
    assert.equal((await health.json()).synthetic, true);
    assert.equal(access.role, role);
    assert.equal(access.testing.actorRole, 'administrator');
    assert.equal(
      (await call('/api/admin/status', { token })).status,
      role === 'learner' ? 403 : 200,
    );
    assert.equal(
      (await start('learner')).status,
      200,
      'another tab/session does not share the effective role',
    );
    const original = await (await call('/api/profile', { token })).json();
    assert.match(original.profile.identity.email, /@synthetic.invalid$/);
    const update = await call('/api/profile', {
      token,
      method: 'PUT',
      body: { interests: { themes: ['测试主题'] } },
    });
    assert.equal(update.status, 200);
    assert.deepEqual((await update.json()).profile.interests.themes, ['测试主题']);
    const isolated = await (await start(role)).json();
    const other = await (await call('/api/profile', { token: isolated.token })).json();
    assert.deepEqual(other.profile.interests.themes, []);
    const generated = await (
      await call('/api/scenario/generate', { token, method: 'POST', body: {} })
    ).json();
    const stream = await call('/api/deliberate', {
      token,
      method: 'POST',
      body: { scenario: generated.scenario.scenario },
    });
    assert.equal(stream.status, 200);
    assert.match(await stream.text(), /event: complete/);
    assert.equal(
      (await call('/api/email/summary', { token, method: 'POST', body: { body: 'never sent' } }))
        .status,
      403,
    );
    assert.equal((await call('/api/admin/anything-new', { token, method: 'POST' })).status, 403);
    assert.equal((await call('/api/testing/end', { token, method: 'POST' })).status, 200);
    assert.equal((await call('/api/profile', { token })).status, 410, 'ended token cannot replay');
  }
  const expires = await (await start('learner')).json();
  revoked = true;
  assert.equal((await call('/api/profile', { token: expires.token })).status, 403);
  revoked = false;
  now += 15 * 60 * 1000;
  assert.equal((await call('/api/profile', { token: expires.token })).status, 410);
  assert.equal(productionCalls, 0);
  assert.ok(
    audit.some((event) => event.event === 'start' && event.actor === 'pseudonymous-real-actor'),
  );
  assert.ok(audit.some((event) => event.event === 'end'));
  assert.ok(!JSON.stringify(audit).includes('admin@example.com'));
  assert.ok(!JSON.stringify(audit).includes('测试主题'));
});

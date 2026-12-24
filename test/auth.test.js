// Tests for src/auth.js. Uses a fixed salt so hashes are reproducible.
// The gateway client picks up globalThis.fetch at module load — we install
// a controllable fake *before* importing auth.js so the gateway path can
// be exercised without touching the network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seal, studioConfig, sessionUser } from '../src/studio-login.js';

process.env.ACTOR_SALT = 'test-salt-not-the-placeholder';
process.env.REQUIRE_AUTH = '0';
// NODE_ENV intentionally left as-is — production guards exit() the
// process, which would tear down the whole test runner.

const gatewayResponses = []; // queue of { status, body } for the fake fetch
function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
globalThis.fetch = async (url) => {
  if (typeof url === 'string' && url.includes('/auth/userinfo')) {
    const next = gatewayResponses.shift() || { status: 401, body: { error: 'unmocked' } };
    return jsonResponse(next.status, next.body);
  }
  throw new Error(`unmocked fetch: ${url}`);
};

const auth = await import('../src/auth.js');

test('Actor.toXapi returns a well-shaped account', () => {
  const a = new auth.Actor('abc123', 'google');
  const x = a.toXapi();
  assert.equal(x.objectType, 'Agent');
  assert.ok(x.account.homePage.startsWith('https://'));
  assert.equal(x.account.name, 'google:abc123');
});

test('resolveActor: no headers → ephemeral anon', async () => {
  const a = await auth.resolveActor({ headers: {} });
  assert.equal(a.source, 'anon');
  assert.equal(typeof a.identity, 'string');
  assert.equal(a.identity.length, 32);
});

test('resolveActor: X-Wwwd-Session → anon with stable hash', async () => {
  const a1 = await auth.resolveActor({ headers: { 'x-wwwd-session': 'abc' } });
  const a2 = await auth.resolveActor({ headers: { 'x-wwwd-session': 'abc' } });
  const a3 = await auth.resolveActor({ headers: { 'x-wwwd-session': 'def' } });
  assert.equal(a1.source, 'anon');
  assert.equal(a1.identity, a2.identity, 'same session must hash to same identity');
  assert.notEqual(a1.identity, a3.identity, 'different sessions must hash differently');
});

test('resolveActor: malformed Bearer falls through to anon when REQUIRE_AUTH=0', async () => {
  const a = await auth.resolveActor({
    headers: { authorization: 'Bearer not-a-jwt', 'x-wwwd-session': 'fallback-session' },
  });
  assert.equal(a.source, 'anon');
  // The session header is honored as fallback.
  assert.ok(a.identity);
});

test('authConfig reflects environment', () => {
  assert.equal(typeof auth.authConfig.requireAuth, 'boolean');
  assert.equal(typeof auth.authConfig.oauthConfigured, 'boolean');
  assert.equal(typeof auth.authConfig.gatewayEnabled, 'boolean');
});

test('resolveActor: encrypted app session preserves the existing actor identity and rejects CSRF', async () => {
  process.env.COOKIE_SECRET = 'test-stable-cookie-encryption-key-at-least-32-characters';
  const config = studioConfig();
  const user = {
    sub: 'studio-user-id',
    email: 'alice@example.com',
    name: 'Alice',
    provider: 'google',
  };
  const cookie = `__Host-wwwd_session=${seal({ user }, 'session', config, 60)}`;
  const request = { method: 'GET', headers: { cookie } };
  const verifySession = async (request) => sessionUser(request, config);
  const actor = await auth.resolveActor(request, { verifySession });
  assert.equal(actor.source, 'gateway');
  assert.equal(request.gatewayUser.email, user.email);
  assert.deepEqual(actor.toLrsAgent(), {
    objectType: 'Agent',
    name: 'Alice',
    mbox: 'mailto:alice@example.com',
  });
  assert.ok(!JSON.stringify(actor.toXapi()).includes(user.email));
  await assert.rejects(
    auth.resolveActor(
      { method: 'PUT', headers: { cookie, origin: 'https://other.example' } },
      { verifySession },
    ),
    (error) => error.status === 403,
  );
  const sameOrigin = await auth.resolveActor(
    {
      method: 'PUT',
      headers: { cookie, origin: config.origin },
    },
    { verifySession },
  );
  assert.equal(sameOrigin.identity, actor.identity);
});

test('resolveActor: gateway path attaches gatewayUser and returns gateway actor', async () => {
  gatewayResponses.push({
    status: 200,
    body: { user: { email: 'Alice@Example.com', name: 'Alice', picture: '', provider: 'google' } },
  });
  const req = { headers: { authorization: 'Bearer gw-token-aaaaaaaaaa' } };
  const a = await auth.resolveActor(req);
  assert.equal(a.source, 'gateway');
  assert.equal(a.email, 'alice@example.com');
  assert.deepEqual(a.toLrsAgent(), {
    objectType: 'Agent',
    name: 'Alice',
    mbox: 'mailto:alice@example.com',
  });
  assert.equal(req.gatewayUser.email, 'alice@example.com');
  assert.equal(req.gatewayToken, 'gw-token-aaaaaaaaaa');
  assert.equal(a.identity.length, 32);
});

test('resolveActor: same email → same gateway actor identity across providers', async () => {
  gatewayResponses.push({
    status: 200,
    body: { user: { email: 'bob@example.com', name: 'Bob', picture: '', provider: 'google' } },
  });
  gatewayResponses.push({
    status: 200,
    body: { user: { email: 'bob@example.com', name: 'Bob', picture: '', provider: 'microsoft' } },
  });
  const a1 = await auth.resolveActor({ headers: { authorization: 'Bearer gw-token-bbbbbbbb-1' } });
  const a2 = await auth.resolveActor({ headers: { authorization: 'Bearer gw-token-bbbbbbbb-2' } });
  assert.equal(a1.identity, a2.identity, 'identity must key off email, not provider');
});

test('resolveActor: gateway 401 falls through to anon when REQUIRE_AUTH=0', async () => {
  gatewayResponses.push({ status: 401, body: { error: 'nope' } });
  const a = await auth.resolveActor({
    headers: {
      authorization: 'Bearer bad-gw-token-cccccccc',
      'x-wwwd-session': 'fallback',
    },
  });
  assert.equal(a.source, 'anon');
});

test('Actor profile is limited to the forwarded statement, never stdout or guest records', async (t) => {
  process.env.PROXY_CLIENT_ID = 'fixture';
  process.env.PROXY_CLIENT_SECRET = 'fixture';
  const submitted = [];
  const logs = [];
  t.mock.method(console, 'log', (line) => logs.push(line));
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    submitted.push(JSON.parse(options.body));
    return new Response(null, { status: 204 });
  });
  const api = await import('../src/lrs.js?actor-test');
  const profile = { email: 'example@example.org', name: 'Test Learner' };
  for (const source of ['gateway', 'anon']) {
    api.completedDeliberation(
      new auth.Actor('local-subject', source, profile),
      1000,
      4,
      'test-session',
    );
  }
  assert.deepEqual(submitted[0].actor, {
    objectType: 'Agent',
    name: profile.name,
    mbox: 'mailto:' + profile.email,
  });
  assert.deepEqual(submitted[1].actor, JSON.parse(logs[1]).statement.actor);
  assert.ok(!logs.join('').includes(profile.email) && !logs.join('').includes(profile.name));
});

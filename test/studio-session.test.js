import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import {
  createSessionVerifier,
  installStudioLogin,
  seal,
  studioConfig,
} from '../src/studio-login.js';

const config = studioConfig({
  APP_URL: 'https://wwwd.skoonline.org',
  PROXY_CLIENT_ID: 'fixture',
  PROXY_CLIENT_SECRET: 'fixture-client-secret',
  COOKIE_SECRET: 'fixture-cookie-key-at-least-32-characters',
});
const handle = 'h'.repeat(43),
  user = { sub: 'subject-one', email: 'synthetic@example.invalid', name: 'Synthetic' };
const request = () => ({
  headers: {
    cookie: `__Host-wwwd_session=${seal({ user, studio_session: handle }, 'session', config, 600)}`,
  },
});
const active = () => ({
  active: true,
  iss: config.gateway,
  aud: config.clientId,
  sub: user.sub,
  exp: Math.floor(Date.now() / 1000) + 600,
});

test('central authorization refresh is bounded, cached, and fails closed after revocation/outage', async () => {
  let now = Date.now(),
    calls = 0,
    revoked = false,
    outage = false;
  const verifier = createSessionVerifier({
    config,
    now: () => now,
    fetchImpl: async () => {
      calls++;
      if (outage) throw new Error('offline');
      return Response.json(revoked ? { active: false } : active());
    },
  });
  const req = request();
  for (let i = 0; i < 25; i++) assert.equal((await verifier.verify(req)).sub, user.sub);
  assert.equal(calls, 1, 'normal inference requests must not introspect every prompt');
  revoked = true;
  now += 60001;
  assert.equal(await verifier.verify(req), null);
  revoked = false;
  assert.ok(await verifier.verify(req));
  now += 60001;
  outage = true;
  assert.equal(await verifier.verify(req), null, 'outage cannot extend stale authority');
});

test('wrong issuer, client audience, subject and expired claims never authorize a cookie', async () => {
  for (const patch of [
    { iss: 'https://other.example' },
    { aud: 'other-client' },
    { sub: 'other-user' },
    { exp: 1 },
    { active: false },
  ]) {
    const verifier = createSessionVerifier({
      config,
      fetchImpl: async () => Response.json({ ...active(), ...patch }),
    });
    assert.equal(await verifier.verify(request()), null);
  }
  const verifier = createSessionVerifier({
    config,
    fetchImpl: async () => {
      throw new Error('must not be called');
    },
  });
  const old = {
    headers: { cookie: `__Host-wwwd_session=${seal({ user }, 'session', config, 600)}` },
  };
  assert.equal(
    await verifier.verify(old),
    null,
    'old sessions need fresh verified central authority',
  );
});

test('local versus Studio revocation uses the exact client-bound protocol and drops cached authority', async () => {
  let revoked = false;
  const calls = [];
  const verifier = createSessionVerifier({
    config,
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      if (url.endsWith('/oauth/revoke')) {
        revoked = true;
        return Response.json({ ok: true });
      }
      return Response.json(revoked ? { active: false } : active());
    },
  });
  const req = request();
  assert.ok(await verifier.verify(req));
  await verifier.revoke(req, 'application');
  assert.equal(calls[1].body.scope, 'application');
  assert.equal(await verifier.verify(req), null);
  await verifier.revoke(req, 'studio');
  assert.equal(calls.at(-1).body.scope, 'studio');
  await assert.rejects(verifier.revoke(req, 'unknown'), /scope/);
});

test('anonymous SSO recognition returns to the safe local page without a loop or a code exchange', async (t) => {
  const calls = [];
  const app = express();
  installStudioLogin(app, {
    config,
    fetchImpl: async (url, init) => {
      calls.push(JSON.parse(init.body));
      return Response.json({
        url: config.gateway + '/genai/services/oauth/authorize?ticket=fixture',
      });
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const start = await fetch(base + '/api/auth/login?automatic=1&returnTo=%2F%23cases', {
    redirect: 'manual',
  });
  assert.equal(calls[0].prompt, 'none');
  const cookie = start.headers.get('set-cookie').split(';')[0];
  const callback = await fetch(base + `/?error=login_required&state=${calls[0].state}`, {
    headers: { cookie },
    redirect: 'manual',
  });
  assert.equal(callback.status, 303);
  assert.equal(callback.headers.get('location'), '/?login=anonymous#cases');
  assert.equal(calls.length, 1, 'an anonymous central session must not exchange a code');
});

test('failed central sign-out still clears local cookies and reports incomplete revocation', async (t) => {
  const app = express();
  installStudioLogin(app, {
    config,
    fetchImpl: async () => {
      throw new Error('upstream offline');
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/logout`, {
    method: 'POST',
    headers: { ...request().headers, origin: config.origin },
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).localSignedOut, true);
  assert.ok(
    response.headers.getSetCookie().some((cookie) => cookie.startsWith('__Host-wwwd_session=;')),
  );
});

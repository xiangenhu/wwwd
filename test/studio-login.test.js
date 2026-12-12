import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import { installStudioLogin, studioConfig, seal, open, sessionUser } from '../src/studio-login.js';

const config = studioConfig({
  APP_URL: 'https://wwwd.skoonline.org',
  PROXY_CLIENT_ID: 'wwwd',
  PROXY_CLIENT_SECRET: 'test-client-secret',
  COOKIE_SECRET: 'test-encryption-secret-at-least-32-characters',
});

async function fixture(t, fetchImpl) {
  const app = express();
  installStudioLogin(app, { config, fetchImpl });
  app.get('/', (req, res) => res.send('home'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  return (path, options = {}) => fetch(url + path, { redirect: 'manual', ...options });
}

test('cookie envelopes reject tampering, expired data and cross-purpose reuse', () => {
  const token = seal({ user: { email: 'alice@example.com' } }, 'session', config, 60);
  assert.equal(open(token, 'session', config).user.email, 'alice@example.com');
  assert.equal(open(token, 'flow', config), null);
  assert.equal(open('X' + token.slice(1), 'session', config), null);
  assert.equal(open(seal({}, 'session', config, -1), 'session', config), null);
  assert.equal(open(token, 'session', { ...config, cookieSecret: 'different'.repeat(8) }), null);
});

test('login binds state and PKCE, exchanges server-side and sets a private session', async (t) => {
  const calls = [];
  const request = await fixture(t, async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, init, body });
    if (url.endsWith('/oauth/start')) {
      return Response.json({
        url: 'https://oauth.skoonline.org/genai/services/oauth/authorize?ticket=test',
      });
    }
    if (url.endsWith('/oauth/introspect'))
      return Response.json({
        active: true,
        iss: config.gateway,
        aud: config.clientId,
        sub: 'opaque-stable-id',
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
    return Response.json({
      studio_session: 'a'.repeat(43),
      studio_expires_in: 3600,
      user: {
        sub: 'opaque-stable-id',
        email: 'Alice@Example.com',
        name: 'Alice',
        emailVerified: true,
      },
      sso_receipt: 'must-not-reach-the-browser',
    });
  });
  const start = await request('/api/auth/login?returnTo=%2F%23cases');
  assert.equal(start.status, 303);
  const flowCookie = start.headers.get('set-cookie').split(';')[0];
  assert.match(start.headers.get('set-cookie'), /HttpOnly/);
  assert.match(start.headers.get('set-cookie'), /Secure/);
  assert.match(start.headers.get('set-cookie'), /SameSite=Lax/);
  assert.ok(!start.headers.get('location').includes(config.clientSecret));
  const wrong = await request('/?code=test&state=wrong', { headers: { cookie: flowCookie } });
  assert.equal(wrong.status, 400);
  assert.equal(calls.length, 1, 'invalid state must not exchange a code');
  const callback = await request(`/?code=test&state=${calls[0].body.state}`, {
    headers: { cookie: flowCookie },
  });
  assert.equal(callback.status, 303);
  assert.equal(callback.headers.get('location'), '/#cases');
  const tokenCall = calls[1];
  assert.equal(tokenCall.url, 'https://oauth.skoonline.org/genai/services/oauth/token');
  assert.equal(tokenCall.body.redirect_uri, 'https://wwwd.skoonline.org/');
  assert.equal(
    crypto.createHash('sha256').update(tokenCall.body.code_verifier).digest('base64url'),
    calls[0].body.code_challenge,
  );
  assert.equal(
    tokenCall.init.headers.Authorization,
    `Basic ${Buffer.from('wwwd:test-client-secret').toString('base64')}`,
  );
  const sessionCookie = callback.headers
    .getSetCookie()
    .find((s) => s.startsWith('__Host-wwwd_session='));
  assert.equal(
    sessionUser({ headers: { cookie: sessionCookie } }, config).email,
    'alice@example.com',
  );
  assert.ok(!sessionCookie.includes('alice@example.com'));
  assert.ok(!sessionCookie.includes('must-not-reach-the-browser'));
  const identity = await request('/api/auth/session', { headers: { cookie: sessionCookie } });
  assert.equal(identity.headers.get('cache-control'), 'no-store');
  const state = await identity.json();
  assert.equal(state.authenticated, true);
  assert.equal(state.user.sub, 'opaque-stable-id');
  assert.ok(!JSON.stringify(state).includes('must-not-reach-the-browser'));
  const noBrowserFlow = await request(`/?code=test&state=${calls[0].body.state}`);
  assert.equal(noBrowserFlow.status, 400);
});

test('unverified identities and rejected client credentials do not create sessions', async (t) => {
  let state;
  const request = await fixture(t, async (url, init) => {
    if (url.endsWith('/oauth/start')) {
      state = JSON.parse(init.body).state;
      return Response.json({
        url: 'https://oauth.skoonline.org/genai/services/oauth/authorize?ticket=test',
      });
    }
    return Response.json({ user: { sub: 'id', email: 'alice@example.com', emailVerified: false } });
  });
  const start = await request('/api/auth/login');
  const response = await request(`/?code=test&state=${state}`, {
    headers: { cookie: start.headers.get('set-cookie').split(';')[0] },
  });
  assert.equal(response.status, 401);
  assert.ok(!response.headers.get('set-cookie').includes('wwwd_session'));
  const rejected = await fixture(t, async () =>
    Response.json({ error: 'invalid_client' }, { status: 401 }),
  );
  assert.equal((await rejected('/api/auth/login')).status, 503);
});

test('logout rejects cross-origin requests and clears local session cookies', async (t) => {
  const request = await fixture(t, async () => {
    throw new Error('no gateway call expected');
  });
  assert.equal(
    (
      await request('/api/auth/logout', {
        method: 'POST',
        headers: { origin: 'https://other.example' },
      })
    ).status,
    403,
  );
  const response = await request('/api/auth/logout', {
    method: 'POST',
    headers: { origin: config.origin },
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
});

test('an explicit email sign-in request preserves PKCE and delegates to central email instead of Google', async (t) => {
  let submitted;
  const request = await fixture(t, async (url, init) => {
    assert(url.endsWith('/oauth/start'));
    submitted = JSON.parse(init.body);
    return Response.json({
      url: 'https://oauth.skoonline.org/genai/services/oauth/authorize?ticket=fixture',
    });
  });
  const response = await request('/api/auth/login?method=email');
  assert.equal(response.status, 303);
  assert.equal(submitted.login_method, 'email');
  assert.equal(submitted.code_challenge_method, 'S256');
  assert.equal(submitted.redirect_uri, 'https://wwwd.skoonline.org/');
  assert.match(submitted.code_challenge, /^[A-Za-z0-9_-]{43}$/);
});

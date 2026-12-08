// Anonymous smoke check: never signs in, generates AI, sends mail or writes data.
import assert from 'node:assert/strict';

const origin = new URL(process.env.WWWD_BASE_URL || 'https://wwwd.skoonline.org').origin;
const evidence = { checkedAt: new Date().toISOString(), origin, checks: [] };
for (const path of ['/', '/factsheet.html', '/teasers/about.html']) {
  const response = await fetch(origin + path, { signal: globalThis.AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type'), /^text\/html/);
  const csp = response.headers.get('content-security-policy') || '';
  const framing = csp.split(';').find((part) => part.startsWith('frame-ancestors '));
  if (path === '/') {
    assert.equal(framing, "frame-ancestors 'self'");
    assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
  } else {
    assert.equal(framing, "frame-ancestors 'self' https://web.skoonline.org");
    assert.equal(response.headers.get('x-frame-options'), null);
  }
  evidence.checks.push({ path, status: response.status, framing });
}
const probe = await fetch(origin + '/health-check', {
  signal: globalThis.AbortSignal.timeout(15000),
});
assert.equal(probe.status, 200, 'the health route must reach the deployed container');
assert.equal((await probe.json()).status, 'ok');
evidence.checks.push({ path: '/health-check', status: probe.status });
const profile = await fetch(origin + '/api/profile', {
  signal: globalThis.AbortSignal.timeout(15000),
});
assert.equal(profile.status, 401, 'an anonymous request must not receive a private profile');
evidence.checks.push({ path: '/api/profile', status: profile.status });
console.log(JSON.stringify(evidence, null, 2));

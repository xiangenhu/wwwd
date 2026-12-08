import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearLegacyTokens } from '../frontend/session.js';
import { safeReturnTo } from '../src/studio-login.js';

test('legacy browser tokens are removed rather than accepted as authentication', () => {
  const removed = [];
  let replacement;
  const token = clearLegacyTokens(
    'https://wwwd.skoonline.org/?token=untrusted#token=also-untrusted',
    { removeItem: (key) => removed.push(key) },
    (url) => (replacement = url),
  );
  assert.equal(token, '');
  assert.equal(replacement, '/');
  assert.deepEqual(removed, ['wwwd_gateway_token']);
});

test('normal navigation survives browser-token cleanup and denied storage', () => {
  let changed = false;
  assert.equal(
    clearLegacyTokens(
      'https://wwwd.skoonline.org/#cases',
      {
        removeItem() {
          throw new Error('blocked');
        },
      },
      () => {
        changed = true;
      },
    ),
    '',
  );
  assert.equal(changed, false);
});

test('OAuth return locations stay local and cannot replay sensitive parameters', () => {
  const origin = 'https://wwwd.skoonline.org';
  assert.equal(safeReturnTo('/#cases', origin), '/#cases');
  for (const value of [
    '//other.example/',
    '/%2fother.example/',
    '/\\other.example',
    '/api/auth/login',
    '/?token=secret',
    '/#token=secret',
    '/%0a',
  ]) {
    assert.equal(safeReturnTo(value, origin), '/', value);
  }
});

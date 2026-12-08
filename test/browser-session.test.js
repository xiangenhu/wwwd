import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearLegacyTokens, clearPrivateCache, userCacheKey } from '../frontend/session.js';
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

test('private result cache keys are isolated by verified app user and reject anonymous owners', async () => {
  const first = await userCacheKey('same private scenario', 'classical', 'standard', 'user-one');
  const second = await userCacheKey('same private scenario', 'classical', 'standard', 'user-two');
  assert.notEqual(first, second);
  assert.equal(await userCacheKey('scenario', 'classical', 'standard'), null);
  assert.equal(await userCacheKey('scenario', 'classical', 'standard', 'name@example.com'), null);
  assert.ok(!first.includes('same private scenario'));
});

test('sign-out cache cleanup preserves unrelated preferences', () => {
  const values = new Map([
    ['wwwd:user:v2:old', 'private'],
    ['wwwd:demo:v2:old', 'private'],
    ['wwwd_style', 'classical'],
  ]);
  clearPrivateCache({
    length: values.size,
    key: (index) => [...values.keys()][index],
    removeItem: (key) => values.delete(key),
  });
  assert.deepEqual([...values], [['wwwd_style', 'classical']]);
});

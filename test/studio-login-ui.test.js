import test from 'node:test';
import assert from 'node:assert/strict';
import { bindWWWDLogin, studioLoginPath } from '../frontend/studio-login-binding.mjs';
test('shared chooser delegates both methods and retains the exact same-origin continuation', async () => {
  let options,
    opened = 0,
    destroyed = 0,
    locale;
  const paths = [],
    here = { pathname: '/work', search: '?class=fixture', hash: '#cases' };
  const binding = bindWWWDLogin(
    {},
    { language: 'zh-Hant', signIn: (method) => paths.push(studioLoginPath(method, here)) },
    async () => ({
      mountLogin(_host, value) {
        options = value;
        return {
          open: async () => ++opened,
          update: (v) => (locale = v.language),
          destroy: () => destroyed++,
        };
      },
    }),
  );
  await binding.ready;
  assert.deepEqual(paths, []);
  assert.equal(options.appId, 'wwwd');
  assert.equal(options.language, 'zh-Hant');
  options.onSignIn('google');
  options.onSignIn('email');
  assert.deepEqual(paths, [
    '/api/auth/login?returnTo=%2Fwork%3Fclass%3Dfixture%23cases&method=google',
    '/api/auth/login?returnTo=%2Fwork%3Fclass%3Dfixture%23cases&method=email',
  ]);
  const cancelled = new AbortController();
  cancelled.abort();
  options.onSignIn('email', { signal: cancelled.signal });
  assert.equal(paths.length, 2);
  assert.equal(await binding.open(), 1);
  binding.update({ language: 'zh-Hans' });
  assert.equal(locale, 'zh-Hans');
  binding.destroy();
  binding.destroy();
  options.onSignIn('google');
  assert.equal(paths.length, 2);
  assert.equal(destroyed, 1);
  assert.throws(() => studioLoginPath('other', here));
});
test('late import and failed SDK never navigate through a competing provider fallback', async () => {
  let mounted = 0;
  const late = bindWWWDLogin({}, { signIn: () => assert.fail() }, async () => ({
    mountLogin() {
      mounted++;
    },
  }));
  late.destroy();
  await late.ready;
  assert.equal(mounted, 0);
  const failed = bindWWWDLogin({}, { signIn: () => assert.fail() }, async () => {
    throw Error('unavailable');
  });
  await assert.rejects(failed.open());
});

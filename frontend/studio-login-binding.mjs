export function studioLoginPath(method, here) {
  if (!['google', 'email'].includes(method)) throw Error('Unsupported Studio sign-in method');
  const returnTo = here.pathname + here.search + here.hash;
  return '/api/auth/login?returnTo=' + encodeURIComponent(returnTo) + '&method=' + method;
}
export function bindWWWDLogin(
  host,
  { language, t, signIn },
  load = () => import('https://oauth.skoonline.org/sdk/studio.js'),
) {
  let disposed = false,
    control;
  const ready = Promise.resolve()
    .then(load)
    .then((sdk) => {
      if (disposed) return;
      if (typeof sdk.mountLogin !== 'function') throw Error('Shared sign-in unavailable');
      control = sdk.mountLogin(host, {
        emailStart: ({ signal }) => signIn('email', { signal, returnOnly: true }),
        appId: 'wwwd',
        appName: 'WWWD',
        language,
        t,
        onSignIn: (method, options = {}) => {
          if (disposed || options.signal?.aborted) return;
          return signIn(method, options);
        },
      });
    })
    .catch(() => {
      if (!disposed) {
        host.setAttribute?.('role', 'status');
        host.textContent = 'Shared sign-in is unavailable. Reload to retry.';
      }
    });
  return {
    ready,
    async open() {
      await ready;
      if (disposed || !control) throw Error('Shared sign-in unavailable');
      return control.open();
    },
    update: (value) => control?.update(value),
    destroy() {
      if (disposed) return;
      disposed = true;
      control?.destroy();
    },
  };
}

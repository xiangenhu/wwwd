import { mountStudioHeader, mountStudioFooter } from 'https://oauth.skoonline.org/sdk/studio.js';
const doc = globalThis.document;
const api = async (path, body) => {
  const r = await fetch('/api/studio/public-demo/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const v = await r.json();
  if (!r.ok) throw Error(v.error || 'The service is unavailable.');
  return v;
};
const status = doc.querySelector('[data-status]'),
  button = doc.querySelector('button'),
  output = doc.querySelector('pre');
button.disabled = true;
try {
  const config = await api('config');
  if (config.personalChat) {
    const r = await fetch('/api/studio/session');
    const v = await r.json();
    if (v.user) doc.querySelector('[data-personal]').hidden = false;
  }
  mountStudioHeader(doc.querySelector('header'), {
    appId: config.clientId,
    appUrl: globalThis.location.origin,
    identity: { name: doc.title, home: '/' },
    auth: { authenticated: false },
    navigation: [
      { id: 'home', label: 'Application home', href: '/' },
      { id: 'demo', label: 'Public AI demo', href: '/guest-demo.html' },
    ],
  });
  mountStudioFooter(doc.querySelector('footer'), {
    appUrl: globalThis.location.origin,
    language: 'en',
  });
  const { createGuestAI } = await import('https://oauth.skoonline.org/genai/guest/client.js');
  let captured;
  const storage = {
    getItem(key) {
      try {
        captured = globalThis.localStorage.getItem(key);
      } catch {}
      return captured;
    },
    setItem(key, value) {
      captured = value;
      try {
        globalThis.localStorage.setItem(key, value);
      } catch {}
    },
  };
  const guest = createGuestAI({ clientId: config.clientId, storage });
  const guestId = guest.getGuestId?.() || captured;
  const refresh = async () => {
    const v = await api('status', { guestId });
    status.textContent = v.available
      ? 'Studio guest AI ready. Browser/app allowance: ' +
        v.allowance?.remaining +
        ' / ' +
        v.allowance?.limit +
        ' tokens remaining. This identifier can be reset by clearing browser storage.'
      : 'Studio guest AI unavailable: ' + (v.reason || 'not configured');
    button.disabled = v.available !== true || v.allowance?.remaining <= 0;
  };
  await refresh();
  doc.querySelector('[data-personal] input').addEventListener('change', (event) => {
    button.disabled = event.target.checked ? false : status.textContent.includes('unavailable');
  });
  doc.querySelector('form').addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    output.textContent = 'Generating one public draft…';
    try {
      let r;
      if (doc.querySelector('[data-personal] input').checked) {
        const response = await fetch('/api/llm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: [{ role: 'user', content: doc.querySelector('textarea').value }],
            maxTokens: 1024,
          }),
        });
        r = await response.json();
        if (!response.ok) throw Error(r.error || 'Personal text model unavailable.');
      } else
        r = await api('execute', {
          guestId,
          requestId: globalThis.crypto.randomUUID(),
          topic: doc.querySelector('textarea').value,
        });
      output.textContent = r.content;
      await refresh();
    } catch (error) {
      output.textContent =
        error.message +
        ' No automatic retry was attempted. Reload to check status before making a new request.';
    }
  });
} catch (error) {
  status.textContent = error.message;
}

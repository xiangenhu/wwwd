// Migration cleanup only. Authentication belongs to the HttpOnly app session.
// Never accept URL bearer tokens or recover them from browser storage.
export function clearLegacyTokens(location, storage, replace) {
  const url = new URL(location);
  let changed = false;
  for (const key of ['wwwd_token', 'token', 'access_token', 'id_token']) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (['wwwd_token', 'token', 'access_token', 'id_token'].some((key) => fragment.has(key))) {
    url.hash = '';
    changed = true;
  }
  try {
    storage.removeItem('wwwd_gateway_token');
  } catch {
    // Cookie sign-in still works when browser storage is unavailable.
  }
  if (changed) replace(url.pathname + url.search + url.hash);
  return '';
}

export function clearPrivateCache(storage) {
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) {
      if (/^wwwd:(?:user|demo):/.test(key || '')) storage.removeItem(key);
    }
  } catch {
    // No persistent authentication is stored here.
  }
}

export async function userCacheKey(scenario, style, mode, owner) {
  if (!crypto.subtle || typeof owner !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(owner))
    return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scenario.trim()));
  const hash = Array.from(new Uint8Array(bytes).slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `wwwd:user:v3:${owner}:${hash}:${style}:${mode}`;
}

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

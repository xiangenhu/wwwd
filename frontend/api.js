const params = new URLSearchParams(window.location.search);
const backend = window.WWWD_BACKEND_URL || params.get('api') || window.location.origin;

export function api(path, options) {
  return fetch(backend + path, options);
}

export function authHeaders(token) {
  let session = localStorage.getItem('wwwd_session_id');
  if (!session) {
    session =
      crypto.randomUUID?.() ||
      ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (digit) =>
        (digit ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (digit / 4)))).toString(16),
      );
    localStorage.setItem('wwwd_session_id', session);
  }
  return {
    'X-Wwwd-Session': session,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function streamDeliberation({ token, signal, onChunk, ...body }) {
  const response = await api('/api/deliberate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new Error(`后端错误 ${response.status}: ${await response.text()}`);

  const stream = response.body.pipeThrough(new TextDecoderStream());
  const reader = stream.getReader();
  let pending = '';
  let complete = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        if (complete) return;
        throw new Error('问心结果未完整返回');
      }
      pending += value;
      const blocks = pending.split(/\r?\n\r?\n/);
      pending = blocks.pop();
      for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        const event = lines
          .find((line) => line.startsWith('event:'))
          ?.slice(6)
          .trim();
        if (!['stage_chunk', 'complete', 'error'].includes(event)) continue;
        const data = JSON.parse(
          lines
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trimStart())
            .join('\n'),
        );
        if (event === 'error') throw new Error(data.message || '问心受阻');
        if (event === 'complete') {
          complete = true;
          continue;
        }
        if (
          Number.isInteger(data.stage) &&
          data.stage >= 1 &&
          data.stage <= 4 &&
          typeof data.text === 'string'
        ) {
          onChunk(data.stage - 1, data.text);
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function readCache(key) {
  try {
    const entry = JSON.parse(sessionStorage.getItem(key));
    if (
      typeof entry?.scenario === 'string' &&
      entry.stages?.length === 4 &&
      Array.isArray(entry.stages) &&
      entry.stages.every((stage) => typeof stage === 'string')
    ) {
      return entry;
    }
  } catch {
    // Storage can be unavailable or contain malformed entries.
  }
  return null;
}

export function writeCache(key, scenario, stages, extra = {}) {
  if (!key || !stages.every(Boolean)) return;
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ scenario, stages, ...extra, cachedAt: Date.now() }),
    );
  } catch {
    // Storage can be unavailable or full.
  }
}

export async function userCacheKey(scenario, style, mode) {
  if (!crypto.subtle) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scenario.trim()));
  const hash = Array.from(new Uint8Array(bytes).slice(0, 8), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `wwwd:user:v2:${hash}:${style}:${mode}`;
}

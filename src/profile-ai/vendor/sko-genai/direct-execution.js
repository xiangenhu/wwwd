'use strict';
// Keep this downloadable SDK standalone. Match server/ai-credit.js.
// A generic 429, a token context limit and an uncertain payment are not evidence
// of exhausted funds. Never return the provider's raw text or account details.
const codes = new Set([
  'credit_required',
  'provider_credit_exhausted',
  'guest_credit_exhausted',
  'insufficient_quota',
  'insufficient_credits',
  'insufficient_balance',
  'billing_hard_limit_reached',
  'quota_exhausted',
  'built_in_token_limit',
  'guest_token_limit',
  'guest_limit',
]);
const creditCode = (value) => typeof value === 'string' && codes.has(value.toLowerCase());
function isCredit(e) {
  if ([e?.code, e?.type, e?.error?.code, e?.error?.type, e?.error?.error?.type].some(creditCode))
    return true;
  return [e?.message, e?.error?.message, e?.error?.error?.message].some(
    (m) =>
      typeof m === 'string' &&
      /\b(?:no (?:api )?credits? (?:left|remaining)|insufficient (?:credit(?:s| balance)?|balance)|credit balance is too low|(?:credits?|credit balance) (?:is |are |has been )?(?:depleted|exhausted)|exceeded your current quota,? please check your plan and billing)\b|余额不足|餘額不足/i.test(
        m.slice(0, 1024),
      ),
  );
}
const creditNotice = (guest = false) =>
  guest
    ? {
        code: 'guest_credit_exhausted',
        message:
          'Guest AI has run out of credit. Sign in to use your own AI connection or contact the app administrator.',
      }
    : {
        code: 'provider_credit_exhausted',
        message:
          'This AI connection has insufficient credit. Choose another connection in Profile & AI, replenish your provider balance, or contact the administrator if the connection is shared.',
      };

function creditError() {
  const notice = creditNotice();
  return Object.assign(new Error(notice.message), {
    code: notice.code,
    status: 402,
    retryable: false,
  });
}
// Read only a bounded provider error envelope. Never echo it, even when a
// provider includes prompts, credentials or an account identifier.
async function creditEnvelope(response) {
  if (![400, 402, 403, 429].includes(response.status)) return false;
  let reader;
  try {
    reader = response.body?.getReader();
    if (!reader) return false;
    const decoder = new TextDecoder();
    let bytes = 0,
      text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return isCredit(JSON.parse(text + decoder.decode()));
      bytes += value.byteLength;
      if (bytes > 16384) return false;
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return false;
  } finally {
    reader?.cancel().catch(() => {});
  }
}

const crypto = require('node:crypto');

// Server-only cache. The caller supplies an authenticated local session identity;
// no provider key or OAuth token is used as a Map key or persisted to disk.
class ExecutionSessions {
  constructor({ now = Date.now, maxEntries = 256 } = {}) {
    this.now = now;
    this.maxEntries = maxEntries;
    this.entries = new Map();
  }
  cacheKey(owner, session) {
    if (!owner || !session) throw Error('An authenticated owner and session are required.');
    return crypto
      .createHash('sha256')
      .update(JSON.stringify([owner, session]))
      .digest('hex');
  }
  invalidate(owner) {
    for (const [key, entry] of this.entries) {
      if (owner === undefined || entry.owner === owner) {
        clearTimeout(entry.timer);
        this.entries.delete(key);
      }
    }
  }
  async get(owner, session, load) {
    const key = this.cacheKey(owner, session),
      now = this.now();
    const previous = this.entries.get(key);
    if (previous && previous.expiresAt > now) return previous.promise;
    if (previous) {
      clearTimeout(previous.timer);
      this.entries.delete(key);
    }
    if (this.entries.size >= this.maxEntries) {
      const first = this.entries.keys().next().value;
      clearTimeout(this.entries.get(first).timer);
      this.entries.delete(first);
    }
    const entry = { owner, expiresAt: now + 30000, timer: null };
    entry.promise = Promise.resolve()
      .then(load)
      .then((value) => {
        if (this.entries.get(key) !== entry) throw Error('AI configuration changed during setup.');
        if (
          value?.execution !== 'direct' ||
          !Number.isFinite(value.expiresAt) ||
          value.expiresAt <= this.now() ||
          value.expiresAt > this.now() + 15 * 60000 ||
          !value.connection?.apiKey ||
          !['text', 'speech', 'transcription', 'image', 'video', 'realtime', 'embeddings'].includes(
            value.connection.capability || 'text',
          ) ||
          ((value.connection.capability || 'text') === 'text' &&
            (!Number.isInteger(value.connection.maxTokens) || value.connection.maxTokens < 1))
        )
          throw Error('Invalid or expired direct execution configuration.');
        entry.expiresAt = value.expiresAt;
        entry.timer = setTimeout(
          () => {
            if (this.entries.get(key) === entry) this.entries.delete(key);
          },
          Math.max(1, value.expiresAt - this.now()),
        );
        entry.timer.unref?.();
        return value;
      })
      .catch((error) => {
        if (this.entries.get(key) === entry) this.entries.delete(key);
        throw error;
      });
    this.entries.set(key, entry);
    return entry.promise;
  }
}

// safeFetch must validate the public HTTPS origin at socket lookup, reject
// redirects and bind DNS validation to the connected address. Never use a
// browser fetch or an unrestricted backend fetch with provider credentials.
async function directComplete(session, { messages, maxTokens = 'max' }, onChunk, safeFetch) {
  const durable = session?.credentialStorage === 'application' && session.expiresAt === null;
  if (session?.execution !== 'direct' || (!durable && session.expiresAt <= Date.now()))
    throw Error('Direct execution session expired.');
  if (typeof safeFetch !== 'function')
    throw Error('A validated server-side provider transport is required.');
  const p = session.connection;
  if ((p.capability || 'text') !== 'text')
    throw Error('Use the provider adapter for this AI capability.');
  const max = maxTokens === 'max' ? p.maxTokens : maxTokens;
  if (
    !Number.isInteger(max) ||
    max < 1 ||
    max > 1000000 ||
    (p.maxTokens != null && max > p.maxTokens)
  )
    throw Error('Invalid output ceiling.');
  if (
    !Array.isArray(messages) ||
    !messages.length ||
    messages.some(
      (m) => !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string',
    )
  )
    throw Error('Provide text messages with supported roles.');
  const base = new URL(p.endpoint);
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash)
    throw Error('Invalid provider endpoint.');
  const anthropic = p.provider === 'anthropic',
    azure = p.provider === 'azure';
  let url = p.endpoint.replace(/\/$/, '') + (anthropic ? '/messages' : '/chat/completions');
  if (azure)
    url =
      p.endpoint.replace(/\/$/, '') +
      '/openai/deployments/' +
      encodeURIComponent(p.model) +
      '/chat/completions?api-version=' +
      encodeURIComponent(p.apiVersion);
  const headers = {
    'Content-Type': 'application/json',
    ...(anthropic
      ? { 'x-api-key': p.apiKey, 'anthropic-version': '2023-06-01' }
      : azure
        ? { 'api-key': p.apiKey }
        : { Authorization: 'Bearer ' + p.apiKey }),
  };
  const body = anthropic
    ? {
        model: p.model,
        max_tokens: max,
        system: messages
          .filter((m) => m.role === 'system')
          .map((m) => m.content)
          .join('\n'),
        messages: messages.filter((m) => m.role !== 'system'),
      }
    : {
        model: p.model,
        messages,
        [p.provider === 'openai' ? 'max_completion_tokens' : 'max_tokens']: max,
      };
  if (onChunk) {
    body.stream = true;
    if (!anthropic) body.stream_options = { include_usage: true };
  }
  const response = await safeFetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(600000),
  });
  if (!response.ok) {
    if (await creditEnvelope(response)) throw creditError();
    // Provider bodies can echo request data. Keep errors free of keys/prompts.
    const error = new Error(
      'Direct provider request failed (HTTP ' +
        response.status +
        '). No automatic retry was attempted.',
    );
    error.status = response.status;
    throw error;
  }
  let content = '',
    usage = null,
    finishReason = null,
    stopReason = null;
  const measured = (u) => {
    const input = anthropic
      ? Number.isSafeInteger(u?.input_tokens)
        ? u.input_tokens + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0)
        : null
      : u?.prompt_tokens;
    const output = anthropic ? u?.output_tokens : u?.completion_tokens;
    return Number.isSafeInteger(input) && input >= 0 && Number.isSafeInteger(output) && output >= 0
      ? { input, output }
      : null;
  };
  if (!onChunk) {
    const value = await response.json();
    if ((value.error || value.type === 'error') && isCredit(value)) throw creditError();
    content = anthropic
      ? (value.content || [])
          .filter((b) => b.type === 'text')
          .map((b) => b.text)
          .join('')
      : value.choices?.[0]?.message?.content || '';
    usage = measured(value.usage);
    finishReason = value.choices?.[0]?.finish_reason || null;
    stopReason = value.stop_reason || null;
  } else {
    const decoder = new TextDecoder();
    let buffer = '',
      terminal = false,
      rawUsage = {};
    const block = async (value) => {
      const data = value
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (!data) return;
      if (data === '[DONE]') {
        terminal = true;
        return;
      }
      const event = JSON.parse(data);
      if ((event.error || event.type === 'error') && isCredit(event)) throw creditError();
      if (event.error || event.type === 'error')
        throw Error('The provider interrupted the stream. No automatic retry was attempted.');
      let delta;
      if (anthropic) {
        if (event.type === 'message_start') rawUsage = { ...event.message?.usage };
        if (event.type === 'message_delta') {
          rawUsage = { ...rawUsage, ...event.usage };
          stopReason = event.delta?.stop_reason || stopReason;
        }
        if (event.type === 'message_stop') terminal = true;
        if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta')
          delta = event.delta.text;
        usage = measured(rawUsage);
      } else {
        delta = event.choices?.[0]?.delta?.content;
        finishReason = event.choices?.[0]?.finish_reason || finishReason;
        if (event.usage) usage = measured(event.usage);
      }
      if (delta) {
        content += delta;
        await onChunk(delta);
      }
    };
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true });
      buffer = buffer.replace(/\r\n/g, '\n');
      let index;
      while ((index = buffer.indexOf('\n\n')) >= 0) {
        const value = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        await block(value);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) await block(buffer);
    if (!terminal)
      throw Error('Provider stream ended before completion. No automatic retry was attempted.');
  }
  return {
    content,
    usage,
    finishReason,
    stopReason,
    maxTokens: max,
    truncated: finishReason === 'length' || stopReason === 'max_tokens',
    execution: 'direct',
  };
}
function createProviderFetch(endpoint) {
  const https = require('node:https'),
    dns = require('node:dns'),
    net = require('node:net');
  const { Readable } = require('node:stream');
  const ipaddr = require('ipaddr.js');
  const origin = new URL(endpoint).origin;
  const privateAddress = (address) => {
    try {
      let ip = ipaddr.parse(address.replace(/^\[|\]$/g, ''));
      if (ip.kind() === 'ipv6' && ip.isIPv4MappedAddress()) ip = ip.toIPv4Address();
      return ip.range() !== 'unicast';
    } catch (_) {
      return true;
    }
  };
  return async (input, init) => {
    const url = new URL(input),
      hostname = url.hostname.replace(/^\[|\]$/g, '');
    if (
      url.protocol !== 'https:' ||
      url.origin !== origin ||
      url.username ||
      url.password ||
      (net.isIP(hostname) && privateAddress(hostname))
    )
      throw Error('Blocked provider address.');
    return new Promise((resolve, reject) => {
      const request = https.request(
        url,
        {
          method: init.method,
          headers: { ...init.headers, 'accept-encoding': 'identity' },
          signal: init.signal,
          agent: false,
          timeout: 120000,
          lookup(host, options, callback) {
            dns.lookup(host, { all: true }, (error, addresses) => {
              if (error) return callback(error);
              if (!addresses?.length || addresses.some((a) => privateAddress(a.address)))
                return callback(Error('Blocked provider address.'));
              return options.all
                ? callback(null, addresses)
                : callback(null, addresses[0].address, addresses[0].family);
            });
          },
        },
        (response) => {
          if (response.statusCode >= 300 && response.statusCode < 400) {
            response.destroy();
            reject(Error('Provider redirects are not allowed.'));
            return;
          }
          const headers = new Headers();
          for (const [key, value] of Object.entries(response.headers))
            if (value !== undefined)
              headers.set(key, Array.isArray(value) ? value.join(', ') : value);
          const noBody = [204, 205].includes(response.statusCode);
          if (noBody) response.resume();
          resolve(
            new Response(noBody ? null : Readable.toWeb(response), {
              status: response.statusCode,
              headers,
            }),
          );
        },
      );
      request.on('timeout', () => request.destroy(Error('Provider timed out.')));
      request.on('error', reject);
      request.end(init.body);
    });
  };
}
module.exports = { ExecutionSessions, directComplete, createProviderFetch };

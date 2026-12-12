'use strict';
// Server-side only. Store app credentials and refresh tokens in your app's secret store.
const crypto = require('node:crypto');
class GenAIClient {
  constructor({
    origin,
    clientId,
    clientSecret,
    fetchImpl = fetch,
    executionMode = 'direct',
    providerFetch,
  }) {
    if (!['direct', 'proxy'].includes(executionMode))
      throw Error('Choose direct or proxy execution.');
    this.executionMode = executionMode;
    this.providerFetch =
      providerFetch || ((endpoint) => require('./direct-execution').createProviderFetch(endpoint));
    this.executionSessions = new (require('./direct-execution').ExecutionSessions)();
    const u = new URL(origin);
    if (u.protocol !== 'https:' || u.pathname !== '/' || u.search || u.hash)
      throw Error('An HTTPS proxy origin is required');
    this.origin = u.origin + '/genai';
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.fetch = fetchImpl;
  }
  link(redirectUri, { intendedUses } = {}) {
    const verifier = crypto.randomBytes(32).toString('base64url'),
      state = crypto.randomBytes(32).toString('base64url');
    const query = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: redirectUri,
      state,
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    if (intendedUses !== undefined) {
      if (
        !Array.isArray(intendedUses) ||
        !intendedUses.length ||
        intendedUses.some(
          (x) =>
            ![
              'text',
              'image',
              'speech',
              'transcription',
              'realtime',
              'video',
              'embeddings',
            ].includes(x),
        )
      )
        throw Error('Unsupported intended uses');
      query.set('intended_uses', [...new Set(intendedUses)].join(','));
    }
    return { url: this.origin + '/connect?' + query, state, verifier };
  }
  async exchange({ code, redirectUri, verifier }) {
    return this.token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    });
  }
  async refresh(refreshToken) {
    return this.token({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });
  }
  async token(body) {
    return this.request('/oauth/token', {
      method: 'POST',
      headers: {
        Authorization:
          'Basic ' + Buffer.from(this.clientId + ':' + this.clientSecret).toString('base64'),
      },
      body,
    });
  }
  async request(path, { accessToken, method = 'GET', headers = {}, body } = {}) {
    const r = await this.fetch(this.origin + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Authorization':
          'Basic ' + Buffer.from(this.clientId + ':' + this.clientSecret).toString('base64'),
        ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}),
        ...headers,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(120000),
      redirect: 'error',
    });
    const data = await r.json();
    if (!r.ok) {
      const e = new Error(data.message || 'GenAI proxy request failed');
      e.status = r.status;
      e.code = data.code;
      throw e;
    }
    return data;
  }
  selectConnection(accessToken, connection, capability = 'text') {
    this.executionSessions.invalidate();
    return this.request('/v1/selection', {
      accessToken,
      method: 'PUT',
      body: { connection, capability },
    });
  }
  setRouting(accessToken, { capability, primary, backups, inherit }) {
    this.executionSessions.invalidate();
    return this.request('/v1/routing', {
      method: 'PUT',
      accessToken,
      body: { capability, primary, backups, inherit },
    });
  }
  connections(accessToken) {
    return this.request('/v1/connections', { accessToken });
  }
  capacities(accessToken) {
    return this.request('/v2/capacities', { accessToken });
  }
  saveCapacities(accessToken, configuration) {
    this.executionSessions.invalidate();
    return this.request('/v2/capacities', { accessToken, method: 'PUT', body: configuration });
  }
  guestStatus(guestId, capability = 'text') {
    return this.request('/services/guest/status', {
      method: 'POST',
      body: { guestId, capability },
      headers: {
        Authorization:
          'Basic ' + Buffer.from(this.clientId + ':' + this.clientSecret).toString('base64'),
      },
    });
  }
  completeGuest({ guestId, messages, maxTokens, requestId = crypto.randomUUID() }) {
    return this.request('/services/guest/chat/completions', {
      method: 'POST',
      headers: {
        Authorization:
          'Basic ' + Buffer.from(this.clientId + ':' + this.clientSecret).toString('base64'),
      },
      body: { guestId, messages, maxTokens, requestId },
    });
  }
  executeGuest({
    guestId,
    capability,
    input,
    messages,
    maxTokens,
    requestId = crypto.randomUUID(),
  }) {
    return this.request('/services/guest/execute', {
      method: 'POST',
      headers: {
        Authorization:
          'Basic ' + Buffer.from(this.clientId + ':' + this.clientSecret).toString('base64'),
      },
      body: { guestId, capability, input, messages, maxTokens, requestId },
    });
  }
  guestJob({ guestId, requestId, download = false }) {
    return this.request('/services/guest/jobs/status', {
      method: 'POST',
      headers: {
        Authorization:
          'Basic ' + Buffer.from(this.clientId + ':' + this.clientSecret).toString('base64'),
      },
      body: { guestId, requestId, download },
    });
  }
  operation(accessToken, requestId) {
    return this.request('/v1/operations/' + encodeURIComponent(requestId), {
      accessToken,
    });
  }
  requestId() {
    return new Date().toISOString().slice(0, 7) + '_' + crypto.randomUUID();
  }
  executionSession(accessToken, connection) {
    return this.request('/v1/execution-session', {
      accessToken,
      method: 'POST',
      body: { connection },
    });
  }
  exportConnection(accessToken, connection) {
    return this.request('/v1/execution-session', {
      accessToken,
      method: 'POST',
      body: { connection, credentialStorage: 'application' },
    });
  }
  async completeDirect(accessToken, body, onChunk) {
    const session = await this.executionSessions.get(
      'grant',
      accessToken + ':' + (body.connection || 'default'),
      () => this.executionSession(accessToken, body.connection),
    );
    if (session.appId !== this.clientId)
      throw Error('Execution configuration belongs to another application.');
    return require('./direct-execution').directComplete(
      session,
      body,
      onChunk,
      this.providerFetch(session.connection.endpoint),
    );
  }
  complete(
    accessToken,
    { messages, connection, maxTokens = this.executionMode === 'proxy' ? 1024 : 'max', requestId },
  ) {
    if (this.executionMode === 'direct')
      return this.completeDirect(accessToken, { messages, connection, maxTokens, requestId });
    if (!requestId) throw Error('Generate and persist a requestId before calling complete.');
    return this.request('/v1/chat/completions', {
      accessToken,
      method: 'POST',
      body: { messages, connection, maxTokens, requestId },
    });
  }
  async stream(
    accessToken,
    { messages, connection, maxTokens = this.executionMode === 'proxy' ? 1024 : 'max', requestId },
    onEvent,
  ) {
    if (this.executionMode === 'direct') {
      const result = await this.completeDirect(
        accessToken,
        { messages, connection, maxTokens, requestId },
        (text) => onEvent('delta', { text }),
      );
      const { content: _content, ...metadata } = result;
      await onEvent('done', metadata);
      return;
    }
    if (!requestId) throw Error('Generate and persist a requestId before streaming.');
    const r = await this.fetch(this.origin + '/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Authorization':
          'Basic ' + Buffer.from(this.clientId + ':' + this.clientSecret).toString('base64'),
        Authorization: 'Bearer ' + accessToken,
      },
      body: JSON.stringify({
        messages,
        connection,
        maxTokens,
        requestId,
        stream: true,
      }),
      signal: AbortSignal.timeout(120000),
      redirect: 'error',
    });
    if (!r.ok) {
      const data = await r.json();
      const e = new Error(data.message);
      e.code = data.code;
      e.status = r.status;
      throw e;
    }
    const decoder = new TextDecoder();
    let buffer = '',
      done = false;
    for await (const chunk of r.body) {
      buffer += decoder.decode(chunk, { stream: true });
      let split;
      while ((split = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, split);
        buffer = buffer.slice(split + 2);
        const lines = block.split('\n'),
          event = lines.find((l) => l.startsWith('event: '))?.slice(7),
          data = lines
            .filter((l) => l.startsWith('data: '))
            .map((l) => l.slice(6))
            .join('\n');
        if (!event || !data) continue;
        const value = JSON.parse(data);
        await onEvent(event, value);
        if (event === 'error') {
          const e = new Error(value.message);
          e.code = value.code;
          throw e;
        }
        if (event === 'done') done = true;
      }
    }
    if (!done)
      throw Error(
        'Stream ended without a final usage event. Check the operation status before retrying.',
      );
  }
}
module.exports = { GenAIClient };

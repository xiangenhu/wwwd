'use strict';
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { GenAIClient } = require('./vendor/sko-genai');
const fail = (status, message) => Object.assign(Error(message), { status });
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
// Stable configured vault/session keys take precedence. Purpose-separated legacy
// keys remain readable; the next confirmed save migrates the owner-bound record.
function makeProfileAI({ env = process.env, client, store, sessions, now = Date.now } = {}) {
  const origin = (env.OAUTH_BASE_URL || 'https://oauth.skoonline.org').replace(/\/$/, '');
  const configured = !!(env.PROXY_CLIENT_ID && env.PROXY_CLIENT_SECRET);
  const refreshes = new Map();
  let storage = store,
    api = client;
  const sdk = () => {
    if (!configured) throw fail(503, 'The application AI client is not configured.');
    return (
      api ||
      (api = new GenAIClient({
        origin,
        clientId: env.PROXY_CLIENT_ID,
        clientSecret: env.PROXY_CLIENT_SECRET,
      }))
    );
  };
  function key(material) {
    if (!configured) throw fail(503, 'The application AI client is not configured.');
    return crypto.hkdfSync(
      'sha256',
      material || env.GENAI_TOKEN_ENCRYPTION_KEY || env.COOKIE_SECRET || env.PROXY_CLIENT_SECRET,
      env.PROXY_CLIENT_ID,
      'wwwd:personal-ai:v1',
      32,
    );
  }
  function seal(value, owner) {
    const iv = crypto.randomBytes(12),
      c = crypto.createCipheriv('aes-256-gcm', key(), iv);
    c.setAAD(Buffer.from(owner));
    const body = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
  }
  function open(cipher, owner) {
    let failure;
    for (const material of new Set(
      [env.GENAI_TOKEN_ENCRYPTION_KEY, env.COOKIE_SECRET, env.PROXY_CLIENT_SECRET].filter(Boolean),
    )) {
      try {
        const b = Buffer.from(cipher, 'base64url'),
          d = crypto.createDecipheriv('aes-256-gcm', key(material), b.subarray(0, 12));
        d.setAAD(Buffer.from(owner));
        d.setAuthTag(b.subarray(12, 28));
        return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString());
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  }
  function io() {
    if (storage) return storage;
    if (!env.GCS_BUCKET_NAME) throw fail(503, 'Private shared AI storage is unavailable.');
    const { Storage } = require('@google-cloud/storage');
    const bucket = new Storage({
      projectId: env.GCS_PROJECT_ID || undefined,
      keyFilename: env.GCS_KEY_FILE || undefined,
    }).bucket(env.GCS_BUCKET_NAME);
    storage = {
      async get(name) {
        const snapshot = await require('./gcsSnapshot').readJSONSnapshot(bucket, name);
        return snapshot.generation === 0
          ? null
          : { generation: snapshot.generation, value: snapshot.data };
      },
      async put(name, value, generation) {
        await bucket.file(name).save(JSON.stringify(value), {
          resumable: false,
          contentType: 'application/json',
          metadata: { cacheControl: 'no-store' },
          preconditionOpts: { ifGenerationMatch: generation },
        });
      },
    };
    return storage;
  }
  const name = (owner) =>
    'wwwd/personal-ai/v1/' + hash(env.PROXY_CLIENT_ID + ':' + owner) + '.json';
  async function read(owner) {
    const r = await io().get(name(owner));
    return r
      ? { generation: r.generation, value: open(r.value.cipher, owner) }
      : { generation: 0, value: { version: 0 } };
  }
  async function mutate(owner, change) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = await read(owner),
        value = change(current.value);
      try {
        await io().put(name(owner), { cipher: seal(value, owner) }, current.generation);
        return value;
      } catch (e) {
        if (e.code !== 412) throw e;
      }
    }
    throw fail(409, 'AI settings changed. Refresh and try again.');
  }
  function actor(req) {
    const owner = req.user?.subject;
    if (!owner || !req.appSession?.record.central)
      throw fail(409, 'Sign in through the central account before configuring personal AI.');
    return owner;
  }
  async function access(owner) {
    if (refreshes.has(owner)) return refreshes.get(owner);
    const value = (await read(owner)).value;
    if (refreshes.has(owner)) return refreshes.get(owner);
    if (!value.tokens?.access_token || value.refreshUncertain)
      throw fail(409, 'Connect or reconnect your personal AI account.');
    if (value.expiresAt > now() + 60000) return value.tokens.access_token;
    const task = (async () => {
      const lock = crypto.randomUUID();
      let active;
      await mutate(owner, (current) => {
        if (current.version !== value.version || current.refreshUncertain)
          throw fail(409, 'AI access changed. Refresh this page.');
        active = current;
        return { ...current, refreshUncertain: true, refreshLock: lock };
      });
      // The durable marker precedes this rotating exchange. A lost response never
      // causes a second refresh-token exchange from another instance.
      const tokens = await sdk().refresh(active.tokens.refresh_token);
      if (!tokens.access_token || !tokens.refresh_token || !(tokens.expires_in > 0))
        throw fail(409, 'Reconnect your personal AI account.');
      await mutate(owner, (current) => {
        if (current.refreshLock !== lock || current.version !== value.version)
          throw fail(409, 'AI access changed. Reconnect.');
        return {
          ...current,
          tokens,
          expiresAt: now() + tokens.expires_in * 1000,
          refreshUncertain: false,
          refreshLock: null,
        };
      });
      return tokens.access_token;
    })().finally(() => refreshes.delete(owner));
    refreshes.set(owner, task);
    return task;
  }
  function publicSettings(data) {
    const profiles = [
      ...(Array.isArray(data.connections) ? data.connections : data.providers || []),
      ...(data.hosted || []).map((p) => ({
        ...p,
        id: String(p.id).startsWith('hosted:') ? p.id : 'hosted:' + p.id,
        source: 'hosted',
      })),
    ];
    const providers = profiles
      .filter((p) => (p.capability || 'text') === 'text')
      .map((p) => ({
        id: p.id,
        name: p.name || p.displayName || p.label || p.id,
        model: p.model,
        provider: p.provider,
        capability: 'text',
        source: p.source || (String(p.id).startsWith('hosted:') ? 'hosted' : 'personal'),
        available: p.available !== false,
      }));
    return {
      configured: true,
      linked: true,
      providers,
      defaults: data.defaults || {},
      routing: data.routing || {},
      selectedProviderId:
        data.capacityConfiguration?.capacities?.text?.defaultConnectionId ||
        data.defaults?.text ||
        data.defaultConnection ||
        '',
      capacityConfiguration: data.capacityConfiguration,
    };
  }
  async function settings(owner) {
    if (!configured)
      return {
        configured: false,
        linked: false,
        providers: [],
        message: 'The application AI client is not configured.',
      };
    const saved = (await read(owner)).value;
    if (!saved.tokens)
      return {
        configured: true,
        linked: false,
        providers: [],
        message: 'Connect your personal AI account to authorize text models for WWWD.',
      };
    const result = publicSettings(await sdk().connections(await access(owner)));
    if (saved.syncPending)
      result.message =
        'AI execution is paused because the last settings update was not confirmed. Save again or reconnect to authorize the displayed choices.';
    if (saved.proxyBlocked)
      result.message =
        'Hosted operation ' +
        saved.proxyOperation?.requestId +
        ' requires review. No automatic retry was attempted. Confirm its status before explicitly resaving choices.';
    return result;
  }
  async function invalidate(owner) {
    return mutate(owner, (current) => ({
      ...current,
      version: current.version + 1,
      runtime: null,
      syncPending: true,
      updateId: null,
    }));
  }
  async function synchronize(owner, token, expectedVersion) {
    const updateId = crypto.randomUUID();
    let before;
    await mutate(owner, (current) => {
      if (expectedVersion !== undefined && current.version !== expectedVersion)
        throw fail(409, 'AI choices changed during this update. Refresh and save again.');
      before = current;
      return { ...current, runtime: null, syncPending: true, updateId };
    });
    const data = await sdk().connections(token);
    const explicit =
      data.capacityConfiguration?.capacities &&
      Object.hasOwn(data.capacityConfiguration.capacities, 'text');
    const id = explicit
      ? data.capacityConfiguration.capacities.text.defaultConnectionId
      : data.routing?.text?.primary || data.defaults?.text || data.defaultConnection;
    let runtime = null;
    if (id) {
      const candidate = [
        ...(data.connections || data.providers || []),
        ...(data.hosted || []).map((p) => ({
          ...p,
          id: String(p.id).startsWith('hosted:') ? p.id : 'hosted:' + p.id,
          source: 'hosted',
        })),
        ...(data.capacityConfiguration?.connections || []),
      ].find((c) => c.id === id);
      if (String(id).startsWith('hosted:') || candidate?.source === 'hosted') {
        if (
          !candidate ||
          candidate.available === false ||
          (candidate.capability || 'text') !== 'text'
        )
          throw fail(409, 'The selected hosted text connection is unavailable.');
        runtime = {
          appId: env.PROXY_CLIENT_ID,
          execution: 'proxy',
          connection: {
            id,
            model: candidate.model || id,
            provider: candidate.provider || 'hosted',
            capability: 'text',
            maxTokens: candidate.maxTokens || 16384,
          },
        };
      } else {
        runtime = await sdk().exportConnection(token, id);
        const c = runtime.connection;
        if (
          runtime.appId !== env.PROXY_CLIENT_ID ||
          runtime.execution !== 'direct' ||
          runtime.credentialStorage !== 'application' ||
          runtime.expiresAt !== null ||
          !c?.apiKey ||
          (c.capability || 'text') !== 'text' ||
          String(c.id || id).startsWith('hosted:')
        )
          throw fail(
            409,
            'Authorize a durable personal text connection before using it in this application.',
          );
        const endpoint = new URL(c.endpoint);
        if (
          endpoint.protocol !== 'https:' ||
          endpoint.username ||
          endpoint.password ||
          endpoint.search ||
          endpoint.hash
        )
          throw fail(409, 'The selected provider endpoint is invalid.');
      }
    }
    await mutate(owner, (current) => {
      if (current.version !== before.version || current.updateId !== updateId)
        throw fail(409, 'AI access changed during setup. Refresh and try again.');
      return {
        ...current,
        runtime,
        proxyBlocked: false,
        proxyOperation: null,
        syncPending: false,
        updateId: null,
        updatedAt: new Date(now()).toISOString(),
      };
    });
    return publicSettings(data);
  }
  async function begin(req, res) {
    const owner = actor(req),
      callback =
        env.OAUTH_CALLBACK_URL ||
        (
          env.APP_URL || `${env.NODE_ENV === 'production' ? 'https' : 'http'}://${req.get('host')}`
        ).replace(/\/$/, '') + '/';
    const link = sdk().link(callback, { intendedUses: ['text'] });
    const current = (await read(owner)).value;
    const session = sessions;
    if (!session) throw fail(503, 'The Studio session bridge is unavailable.');
    await session.begin(req, res, {
      mode: 'genai',
      callback,
      owner,
      session: hash(req.appSession.key),
      state: link.state,
      verifier: link.verifier,
      version: current.version,
    });
    const proof = req.appSession.record.central;
    if (typeof proof.handle !== 'string' || typeof req.user.email !== 'string')
      throw fail(409, 'Sign in again to renew the Studio setup proof.');
    const handoff = await sdk().request('/services/sso/start', {
      method: 'POST',
      headers: {
        Authorization:
          'Basic ' +
          Buffer.from(env.PROXY_CLIENT_ID + ':' + env.PROXY_CLIENT_SECRET).toString('base64'),
      },
      body: {
        studio_session: proof.handle,
        expected_email: req.user.email,
        redirect_uri: callback,
        state: link.state,
        code_challenge: crypto.createHash('sha256').update(link.verifier).digest('base64url'),
        code_challenge_method: 'S256',
        intended_uses: ['text'],
        setup_action: 'manage',
        setup_capability: 'text',
        credential_storage: 'application',
      },
    });
    if (
      handoff.action !== origin + '/genai/services/sso/consume' ||
      !/^[A-Za-z0-9_-]{32,128}$/.test(handoff.ticket || '')
    )
      throw fail(502, 'The Studio setup handoff is invalid.');
    return handoff;
  }
  function finish(res, ok) {
    if (typeof res.send !== 'function')
      return res.redirect(
        303,
        ok ? '/?profileAI=connected#profile' : '/?profileAI=reconnect#profile',
      );
    res.status(ok ? 200 : 400);
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'self'; base-uri 'none'",
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(
      '<!doctype html><html lang="en"><title>AI setup</title><p id="sko-link-result" data-result="' +
        (ok ? 'connected' : 'failed') +
        '">' +
        (ok
          ? 'AI connected. You can close this panel.'
          : 'AI setup failed or expired. Close this panel and reopen Profile & AI.') +
        '</p><a href="/">Return to the application</a></html>',
    );
  }
  async function complete(req, res, tx) {
    try {
      const session = sessions;
      if (!session) throw fail(503, 'The Studio session bridge is unavailable.');
      req.user = await session.load(req);
      const owner = actor(req);
      if (
        tx.owner !== owner ||
        tx.session !== hash(req.appSession.key) ||
        typeof req.query.code !== 'string' ||
        req.query.code.length > 1024
      )
        throw fail(400, 'The AI consent session did not match.');
      const tokens = await sdk().exchange({
        code: req.query.code,
        redirectUri: tx.callback,
        verifier: tx.verifier,
      });
      if (!tokens.access_token || !tokens.refresh_token || !(tokens.expires_in > 0))
        throw fail(409, 'AI authorization was incomplete.');
      const updated = await mutate(owner, (current) => {
        if (current.version !== tx.version)
          throw fail(409, 'AI access changed during consent. Try again.');
        return {
          version: current.version + 1,
          tokens,
          expiresAt: now() + tokens.expires_in * 1000,
          runtime: null,
          syncPending: true,
        };
      });
      await synchronize(owner, tokens.access_token, updated.version);
      finish(res, true);
    } catch {
      finish(res, false);
    }
  }
  async function save(owner, configuration) {
    if (
      configuration?.schemaVersion !== '2.0.0' ||
      !configuration.capacities ||
      (Object.keys(configuration.capacities).some((id) => id !== 'text') &&
        (!Array.isArray(configuration.connections) ||
          !configuration.scope ||
          !Number.isInteger(configuration.revision)))
    )
      throw fail(400, 'WWWD supports LLM / Chat only.');
    const token = await access(owner);
    const current = (await sdk().connections(token)).capacityConfiguration;
    if (!current?.capacities)
      throw fail(503, 'Refresh the authorized AI capacity document before saving.');
    const extra = new Set(
      [...Object.keys(current.capacities), ...Object.keys(configuration.capacities)].filter(
        (id) => !(id === 'text'),
      ),
    );
    if (
      [...extra].some(
        (id) => !isDeepStrictEqual(configuration.capacities[id], current.capacities[id]),
      )
    )
      throw fail(
        400,
        'This application cannot edit or remove an undeclared AI capacity. Refresh its complete saved document.',
      );
    const pending = await invalidate(owner);
    await sdk().saveCapacities(token, configuration);
    return synchronize(owner, token, pending.version);
  }
  async function select(owner, connection, capability) {
    if (capability !== 'text' || typeof connection !== 'string' || !connection)
      throw fail(400, 'Choose an authorized text connection.');
    const token = await access(owner);
    const pending = await invalidate(owner);
    await sdk().selectConnection(token, connection, 'text');
    return synchronize(owner, token, pending.version);
  }
  async function disconnect(owner) {
    await mutate(owner, (current) => ({ version: current.version + 1, disconnected: true }));
    return { configured, linked: false, providers: [] };
  }

  async function proxyText(owner, input) {
    const snapshot = (await read(owner)).value;
    if (snapshot.syncPending || snapshot.proxyBlocked || snapshot.runtime?.execution !== 'proxy')
      throw fail(
        409,
        'The previous hosted operation is unresolved. Inspect its status and explicitly confirm settings before generating again.',
      );
    const token = await access(owner),
      requestId =
        typeof sdk().requestId === 'function'
          ? sdk().requestId()
          : new Date().toISOString().slice(0, 7) + '_' + crypto.randomUUID();
    await mutate(owner, (current) => {
      if (current.version !== snapshot.version || current.syncPending || current.proxyBlocked)
        throw fail(409, 'AI settings changed. Refresh before generating.');
      return {
        ...current,
        proxyBlocked: true,
        proxyOperation: {
          requestId,
          state: 'pending',
          connection: snapshot.runtime.connection.id,
          startedAt: new Date(now()).toISOString(),
        },
      };
    });
    try {
      const result = await sdk().request('/v1/chat/completions', {
        accessToken: token,
        method: 'POST',
        body: {
          messages: input.messages,
          connection: snapshot.runtime.connection.id,
          maxTokens: input.maxTokens,
          requestId,
        },
      });
      if (typeof result.content !== 'string')
        throw fail(
          502,
          'The hosted response was incomplete. Inspect the recorded operation before another generation.',
        );
      await mutate(owner, (current) =>
        current.proxyOperation?.requestId === requestId
          ? {
              ...current,
              proxyBlocked: result.state !== 'completed',
              proxyOperation: {
                ...current.proxyOperation,
                state: result.state || 'uncertain',
                usage: result.usage || null,
              },
            }
          : current,
      );
      return result;
    } catch (error) {
      let observed;
      try {
        observed = await sdk().operation(token, requestId);
      } catch {}
      await mutate(owner, (current) =>
        current.proxyOperation?.requestId === requestId
          ? {
              ...current,
              proxyBlocked: true,
              proxyOperation: {
                ...current.proxyOperation,
                state: observed?.state || 'uncertain',
                inspected: true,
              },
            }
          : current,
      );
      const failure = fail(
        409,
        'Hosted execution was not safely confirmed. Operation ' +
          requestId +
          ' was inspected; no retry or fallback was attempted. Check Profile & AI before explicitly saving settings again.',
      );
      failure.requestId = requestId;
      throw failure;
    }
  }

  async function runtime(owner) {
    if (!configured || !owner) return null;
    const saved = (await read(owner)).value;
    if (!saved.tokens) return null;
    if (saved.syncPending)
      throw fail(
        409,
        'Save or reconnect the displayed AI choices before generating; the previous update was not confirmed.',
      );
    if (!saved.runtime)
      throw fail(409, 'Select a personal text model in Profile & AI before generating.');
    return saved.runtime.execution === 'proxy'
      ? { ...saved.runtime, proxyComplete: (input) => proxyText(owner, input) }
      : saved.runtime;
  }
  function install(app, { requireAuth } = {}) {
    const route = (fn) => async (req, res) => {
      res.set('Cache-Control', 'no-store');
      try {
        res.json(await fn(req, res));
      } catch (e) {
        res.status(e.status || 503).json({
          error: e.status
            ? e.message
            : 'Personal AI settings are temporarily unavailable. Please retry.',
        });
      }
    };
    app.get(
      '/api/studio/genai/settings',
      requireAuth,
      route((req) => settings(actor(req))),
    );
    app.post('/api/studio/genai/connect', requireAuth, route(begin));
    app.put(
      '/api/studio/genai/capacities',
      requireAuth,
      route((req) => save(actor(req), req.body)),
    );
    app.put(
      '/api/studio/genai/selection',
      requireAuth,
      route((req) => select(actor(req), req.body.connection, req.body.capability)),
    );
    app.delete(
      '/api/studio/genai/connection',
      requireAuth,
      route((req) => disconnect(actor(req))),
    );
  }
  return { install, complete, begin, settings, save, select, disconnect, runtime, read, mutate };
}
module.exports = { makeProfileAI };

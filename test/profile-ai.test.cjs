const test = require('node:test');
const assert = require('node:assert/strict');
const { makeProfileAI } = require('../src/profile-ai/index.js');
function fixture() {
  const records = new Map(),
    calls = [];
  let clock = 1000,
    tx;
  const store = {
    async get(k) {
      return records.has(k) ? structuredClone(records.get(k)) : null;
    },
    async put(k, value, generation) {
      const current = records.get(k);
      if ((current?.generation || 0) !== generation)
        throw Object.assign(Error('conflict'), { code: 412 });
      records.set(k, { generation: generation + 1, value: structuredClone(value) });
    },
  };
  const env = {
    PROXY_CLIENT_ID: 'survey-test',
    PROXY_CLIENT_SECRET: 'mock-private-application-secret',
    APP_URL: 'https://survey.test',
  };
  let configuration = {
    schemaVersion: '2.0.0',
    revision: 1,
    scope: { kind: 'application', appId: 'survey-test' },
    connections: [],
    capacities: {
      text: {
        connectionIds: ['text-a', 'text-b'],
        defaultConnectionId: 'text-a',
        fallbackConnectionIds: [],
        fallbackMode: 'manual',
      },
    },
  };
  const providers = ['a', 'b'].map((id) => ({
    id: 'text-' + id,
    provider: 'openai',
    model: 'model-' + id,
    capability: 'text',
  }));
  const client = {
    link: (callback, options) => {
      calls.push({ operation: 'link', callback, options });
      return {
        url: 'https://oauth.skoonline.org/genai/connect?mock=1',
        state: 's'.repeat(43),
        verifier: 'v'.repeat(43),
      };
    },
    request: async (path, options) => {
      calls.push({ operation: 'handoff', options });
      assert.equal(path, '/services/sso/start');
      assert.equal(options.body.expected_email, 'alice@example.org');
      assert.equal(options.body.studio_session, 'h'.repeat(43));
      assert.equal(options.body.credential_storage, 'application');
      assert.equal(options.body.setup_action, 'manage');
      return {
        action: 'https://oauth.skoonline.org/genai/services/sso/consume',
        ticket: 't'.repeat(43),
      };
    },
    exchange: async (value) => {
      calls.push({ operation: 'exchange', value });
      return {
        access_token: 'mock-alice-access',
        refresh_token: 'mock-alice-refresh',
        expires_in: 3600,
      };
    },
    refresh: async (value) => {
      calls.push({ operation: 'refresh', value });
      return {
        access_token: 'mock-alice-access',
        refresh_token: 'mock-rotated-refresh',
        expires_in: 3600,
      };
    },
    connections: async (token) => {
      assert.equal(token, 'mock-alice-access');
      return {
        connections: [...providers, { id: 'image-a', capability: 'image' }],
        defaults: { text: configuration.capacities.text.defaultConnectionId },
        capacityConfiguration: structuredClone(configuration),
      };
    },
    exportConnection: async (token, id) => {
      assert.equal(token, 'mock-alice-access');
      return {
        appId: 'survey-test',
        execution: 'direct',
        credentialStorage: 'application',
        expiresAt: null,
        connection: {
          ...providers.find((p) => p.id === id),
          apiKey: 'mock-private-provider-key',
          endpoint: 'https://api.openai.com/v1',
        },
      };
    },
    saveCapacities: async (token, value) => {
      assert.equal(token, 'mock-alice-access');
      calls.push({ operation: 'save', value });
      assert.equal(value.revision, configuration.revision);
      configuration = { ...structuredClone(value), revision: value.revision + 1 };
    },
    selectConnection: async (token, id, cap) => {
      assert.equal(token, 'mock-alice-access');
      assert.equal(cap, 'text');
      configuration.capacities.text.defaultConnectionId = id;
    },
  };
  const sessions = {
    begin: async (req, res, value) => {
      tx = value;
    },
    load: async (req) => ({ subject: req.account || 'alice' }),
  };
  const options = { env, client, store, sessions, now: () => clock };
  const bridge = () => makeProfileAI(options);
  const req = (account = 'alice') => ({
    account,
    user: { subject: account, email: account + '@example.org' },
    appSession: {
      key: 'session-' + account,
      record: { central: { active: true, handle: 'h'.repeat(43) } },
    },
    query: { code: 'mock-code' },
    get: () => 'survey.test',
  });
  const consent = async (api, account = 'alice') => {
    const request = req(account);
    await api.begin(request, {});
    let destination;
    await api.complete(
      request,
      {
        redirect: (status, path) => {
          assert.equal(status, 303);
          destination = path;
        },
      },
      tx,
    );
    return destination;
  };
  return {
    bridge,
    req,
    consent,
    calls,
    records,
    client,
    env,
    get tx() {
      return tx;
    },
    expire: () => {
      clock += 4000000;
    },
  };
}
test('owner-bound consent, encrypted shared persistence and saved text choices survive new instances', async () => {
  const f = fixture(),
    a = f.bridge();
  assert.equal(await f.consent(a), '/?profileAI=connected#profile');
  assert.equal(f.calls[0].callback, 'https://survey.test/');
  assert.deepEqual(f.calls[0].options, { intendedUses: ['text'] });
  assert.equal(f.calls.find((c) => c.operation === 'exchange').value.verifier, 'v'.repeat(43));
  const b = f.bridge(),
    initial = await b.settings('alice');
  assert.equal(initial.providers.length, 2);
  const config = initial.capacityConfiguration;
  config.capacities.text.defaultConnectionId = 'text-b';
  await b.save('alice', config);
  const c = f.bridge();
  assert.equal(
    (await c.settings('alice')).capacityConfiguration.capacities.text.defaultConnectionId,
    'text-b',
  );
  assert.equal((await c.runtime('alice')).connection.model, 'model-b');
  assert.ok(!JSON.stringify([...f.records.values()]).includes('mock-alice-access'));
  assert.ok(!JSON.stringify([...f.records.values()]).includes('mock-private-provider-key'));
  assert.ok(!JSON.stringify(initial).includes('mock-private-provider-key'));
});
test('another account and legacy sessions cannot consume consent or save another owner choices', async () => {
  const f = fixture(),
    a = f.bridge();
  await a.begin(f.req(), {});
  let destination;
  await a.complete(
    f.req('bob'),
    {
      redirect: (status, path) => {
        destination = path;
      },
    },
    f.tx,
  );
  assert.equal(destination, '/?profileAI=reconnect#profile');
  assert.equal(f.calls.filter((c) => c.operation === 'exchange').length, 0);
  assert.equal((await a.settings('bob')).linked, false);
  await assert.rejects(() => a.save('bob', { schemaVersion: '2.0.0', capacities: { text: {} } }), {
    status: 409,
  });
  const req = f.req();
  delete req.appSession.record.central;
  await assert.rejects(() => a.begin(req, {}), { status: 409 });
  await assert.rejects(
    () => a.save('alice', { schemaVersion: '2.0.0', capacities: { speech: {} } }),
    { status: 400 },
  );
  assert.equal(f.calls.filter((c) => c.operation === 'save').length, 0);
});
test('explicitly clearing a default removes retained runtime and disconnect blocks stale consent', async () => {
  const f = fixture(),
    a = f.bridge();
  await f.consent(a);
  const config = (await a.settings('alice')).capacityConfiguration;
  config.capacities.text = {
    connectionIds: [],
    defaultConnectionId: null,
    fallbackConnectionIds: [],
    fallbackMode: 'manual',
  };
  await a.save('alice', config);
  await assert.rejects(() => a.runtime('alice'), { status: 409 });
  await a.begin(f.req(), {});
  const stale = f.tx;
  await a.disconnect('alice');
  let destination;
  await a.complete(
    f.req(),
    {
      redirect: (status, path) => {
        destination = path;
      },
    },
    stale,
  );
  assert.equal(destination, '/?profileAI=reconnect#profile');
  assert.equal((await f.bridge().settings('alice')).linked, false);
});
test('rotating refresh is single-flight and an uncertain exchange cannot be replayed after restart', async () => {
  const f = fixture(),
    a = f.bridge();
  await f.consent(a);
  f.expire();
  await Promise.all([a.settings('alice'), a.settings('alice')]);
  assert.equal(f.calls.filter((c) => c.operation === 'refresh').length, 1);
  f.expire();
  let failed = 0;
  f.client.refresh = async () => {
    failed++;
    throw Error('mock interrupted exchange');
  };
  await assert.rejects(() => a.settings('alice'));
  await assert.rejects(() => f.bridge().settings('alice'), { status: 409 });
  assert.equal(failed, 1);
});

test('embedded consent completion emits only the canonical same-origin result marker after owner validation', async () => {
  const f = fixture(),
    api = f.bridge();
  await api.begin(f.req(), {});
  const headers = new Map();
  let html, status;
  const response = {
    status: (value) => {
      status = value;
    },
    setHeader: (key, value) => headers.set(key, value),
    send: (value) => {
      html = value;
    },
  };
  await api.complete(f.req(), response, f.tx);
  assert.equal(status, 200);
  assert.match(html, /id="sko-link-result" data-result="connected"/);
  assert.equal(headers.get('X-Frame-Options'), 'SAMEORIGIN');
  assert.ok(!html.includes('mock-private-provider-key'));
});

test('an uncertain capacity write or failed credential export cannot keep executing the previous model', async () => {
  const f = fixture(),
    api = f.bridge();
  await f.consent(api);
  assert.equal((await api.runtime('alice')).connection.model, 'model-a');
  const configuration = (await api.settings('alice')).capacityConfiguration;
  configuration.capacities.text.defaultConnectionId = 'text-b';
  const original = f.client.exportConnection;
  f.client.exportConnection = async () => {
    throw Error('Mock interrupted credential export');
  };
  await assert.rejects(() => api.save('alice', configuration), /interrupted credential export/);
  await assert.rejects(() => f.bridge().runtime('alice'), { status: 409 });
  assert.match((await f.bridge().settings('alice')).message, /not confirmed/);
  f.client.exportConnection = original;
  await api.save('alice', (await api.settings('alice')).capacityConfiguration);
  assert.equal((await f.bridge().runtime('alice')).connection.model, 'model-b');
  const save = f.client.saveCapacities;
  f.client.saveCapacities = async () => {
    throw Error('Mock lost save response');
  };
  await assert.rejects(() => api.save('alice', configuration), /lost save response/);
  await assert.rejects(() => f.bridge().runtime('alice'), { status: 409 });
  f.client.saveCapacities = save;
});

test('stable configured vault keys preserve legacy records and survive registered-client secret rotation after save', async () => {
  const f = fixture(),
    api = f.bridge();
  await f.consent(api);
  f.env.COOKIE_SECRET = 'mock-existing-native-stable-key-'.repeat(2);
  assert.equal((await f.bridge().runtime('alice')).connection.model, 'model-a');
  await f.bridge().save('alice', (await api.settings('alice')).capacityConfiguration);
  f.env.GENAI_TOKEN_ENCRYPTION_KEY = 'mock-stable-independent-vault-key-'.repeat(2);
  assert.equal((await f.bridge().runtime('alice')).connection.model, 'model-a');
  await f.bridge().save('alice', (await api.settings('alice')).capacityConfiguration);
  f.env.PROXY_CLIENT_SECRET = 'mock-rotated-confidential-client-secret';
  assert.equal((await f.bridge().runtime('alice')).connection.model, 'model-a');
  assert.ok(!JSON.stringify([...f.records.values()]).includes('mock-private-provider-key'));
});

test('complete v2 saves preserve unchanged legacy capacities and reject hidden edits or removal', async () => {
  const f = fixture(),
    api = f.bridge();
  await f.consent(api);
  const legacy = {
    connectionIds: ['legacy-image'],
    defaultConnectionId: 'legacy-image',
    fallbackConnectionIds: [],
    fallbackMode: 'manual',
  };
  const connections = f.client.connections;
  f.client.connections = async (token) => {
    const data = await connections(token);
    return {
      ...data,
      capacityConfiguration: {
        ...data.capacityConfiguration,
        capacities: { ...data.capacityConfiguration.capacities, image: structuredClone(legacy) },
      },
    };
  };
  const draft = structuredClone((await api.settings('alice')).capacityConfiguration);
  draft.capacities.text.defaultConnectionId = 'text-b';
  await api.save('alice', draft);
  assert.equal((await api.runtime('alice')).connection.model, 'model-b');
  assert.deepEqual((await api.settings('alice')).capacityConfiguration.capacities.image, legacy);
  const writes = f.calls.filter((call) => call.operation === 'save').length;
  const changed = structuredClone((await api.settings('alice')).capacityConfiguration);
  changed.capacities.image.defaultConnectionId = null;
  await assert.rejects(() => api.save('alice', changed), { status: 400 });
  const removed = structuredClone((await api.settings('alice')).capacityConfiguration);
  delete removed.capacities.image;
  await assert.rejects(() => api.save('alice', removed), { status: 400 });
  assert.equal(f.calls.filter((call) => call.operation === 'save').length, writes);
  assert.equal((await api.runtime('alice')).connection.model, 'model-b');
});

test('hosted text uses encrypted owner grant and a durable operation ID; uncertain calls are inspected and never replayed', async () => {
  const f = fixture(),
    api = f.bridge();
  await f.consent(api);
  const connections = f.client.connections;
  f.client.connections = async (token) => {
    const d = await connections(token);
    return {
      ...d,
      hosted: [
        {
          id: 'funded',
          provider: 'openai',
          model: 'centrally-funded-model',
          capability: 'text',
          available: true,
        },
      ],
    };
  };
  await api.select('alice', 'hosted:funded', 'text');
  assert(
    (await api.settings('alice')).providers.some(
      (p) => p.id === 'hosted:funded' && p.source === 'hosted',
    ),
  );
  assert.equal((await api.runtime('alice')).execution, 'proxy');
  let paid = 0,
    inspected = 0,
    uncertain = false;
  const original = f.client.request;
  f.client.request = async (path, options) => {
    if (path !== '/v1/chat/completions') return original(path, options);
    paid++;
    assert.equal(options.accessToken, 'mock-alice-access');
    assert.equal(options.body.connection, 'hosted:funded');
    assert.match(options.body.requestId, /^\d{4}-\d{2}_[A-Za-z0-9_-]{16,80}$/);
    const persisted = (await api.read('alice')).value;
    assert.equal(persisted.proxyOperation.requestId, options.body.requestId);
    assert.equal(persisted.proxyOperation.state, 'pending');
    if (uncertain) throw Error('lost hosted response');
    return {
      content: 'Mock funded response',
      state: 'completed',
      model: 'centrally-funded-model',
      usage: { input: 4, output: 3 },
    };
  };
  f.client.operation = async (token, id) => {
    inspected++;
    assert.equal(token, 'mock-alice-access');
    assert.equal(id, (await api.read('alice')).value.proxyOperation.requestId);
    return { state: 'uncertain' };
  };
  const input = { messages: [{ role: 'user', content: 'Public learning topic' }], maxTokens: 200 };
  assert.equal(
    (await (await api.runtime('alice')).proxyComplete(input)).content,
    'Mock funded response',
  );
  assert.equal(paid, 1);
  uncertain = true;
  await assert.rejects(
    (await api.runtime('alice')).proxyComplete(input),
    (e) => e.status === 409 && /inspected/.test(e.message),
  );
  assert.equal(paid, 2);
  assert.equal(inspected, 1);
  await assert.rejects(
    (await f.bridge().runtime('alice')).proxyComplete(input),
    (e) => e.status === 409,
  );
  assert.equal(paid, 2);
  assert.equal((await api.settings('bob')).linked, false);
  const saved = (await api.settings('alice')).capacityConfiguration;
  await api.save('alice', saved);
  uncertain = false;
  assert.equal(
    (await (await api.runtime('alice')).proxyComplete(input)).content,
    'Mock funded response',
  );
  assert.equal(paid, 3);
  assert(!JSON.stringify([...f.records.values()]).includes('mock-alice-access'));
});

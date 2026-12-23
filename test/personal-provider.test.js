import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRetainedProvider, providerForStudioRequest } from '../src/personal-provider.js';
test('deliberation and scenario adapters use only retained private text configuration and preserve streaming without retries', async () => {
  let calls = 0;
  const runtime = {
    connection: {
      model: 'retained-model',
      provider: 'openai',
      endpoint: 'https://provider.test/v1',
      maxTokens: 2000,
    },
  };
  const provider = makeRetainedProvider(runtime, {
    transport: () => () => {},
    complete: async (session, input, onChunk) => {
      calls++;
      assert.equal(session, runtime);
      assert.equal(input.messages[0].role, 'system');
      assert.equal(input.maxTokens, 1024);
      await onChunk('fixture');
      await onChunk(' answer');
      return { finishReason: 'stop' };
    },
  });
  const chunks = [];
  for await (const chunk of provider.streamText({
    system: 'fixture system',
    messages: [{ role: 'user', content: 'fixture' }],
  }))
    chunks.push(chunk);
  assert.equal(provider.model, 'retained-model');
  assert.equal(chunks.join(''), 'fixture answer');
  assert.equal(calls, 1);
});

test('registered native AI never falls back to an application provider or another owner', async () => {
  const calls = [],
    legacy = { name: 'old-application-key' },
    loadRuntime = async (owner) => {
      calls.push(owner);
      return null;
    };
  assert.equal(
    await providerForStudioRequest({ registered: false, legacyProvider: legacy, loadRuntime }),
    legacy,
  );
  assert.equal(calls.length, 0);
  await assert.rejects(
    providerForStudioRequest({
      registered: true,
      verified: false,
      owner: 'forged',
      loadRuntime,
      legacyProvider: legacy,
    }),
    (e) => e.status === 409 && e.code === 'studio_ai_setup',
  );
  assert.equal(calls.length, 0);
  await assert.rejects(
    providerForStudioRequest({
      registered: true,
      verified: true,
      owner: 'verified-owner',
      loadRuntime,
      legacyProvider: legacy,
    }),
    (e) => e.status === 409 && e.code === 'studio_ai_setup',
  );
  assert.deepEqual(calls, ['verified-owner']);
  const runtime = {
    connection: {
      provider: 'openai',
      model: 'owner-selected',
      endpoint: 'https://api.openai.com/v1',
    },
  };
  const result = await providerForStudioRequest({
    registered: true,
    verified: true,
    owner: 'verified-owner',
    loadRuntime: async (owner) => {
      assert.equal(owner, 'verified-owner');
      return runtime;
    },
    legacyProvider: legacy,
  });
  assert.equal(result.model, 'owner-selected');
  assert.notEqual(result, legacy);
});

test('hosted selected provider consumes only its central proxy and preserves native chunk contract', async () => {
  let calls = 0;
  const runtime = {
    execution: 'proxy',
    connection: { id: 'hosted:fixture', model: 'hosted-fixture', provider: 'openai' },
    proxyComplete: async (input) => {
      calls++;
      assert.equal(input.maxTokens, 1024);
      return {
        content: 'Buffered central text',
        usage: { input: 3, output: 2 },
        state: 'completed',
      };
    },
  };
  const selected = makeRetainedProvider(runtime, {
    transport: () => {
      throw Error('No hosted key export or direct endpoint');
    },
  });
  const chunks = [];
  for await (const chunk of selected.streamText({
    system: 'Formative hint',
    messages: [{ role: 'user', content: 'Topic' }],
  }))
    chunks.push(chunk);
  assert.equal(chunks.join(''), 'Buffered central text');
  assert.equal(calls, 1);
});

test('actual retained streaming adapter surfaces confirmed credit refusal without retry or private details', async () => {
  const runtime = {
    execution: 'direct',
    credentialStorage: 'application',
    expiresAt: null,
    connection: {
      model: 'fixture-model',
      provider: 'deepseek',
      endpoint: 'https://provider.test/v1',
      apiKey: 'synthetic-key',
      maxTokens: 2000,
    },
  };
  let calls = 0;
  const provider = makeRetainedProvider(runtime, {
    transport: () => async () => {
      calls++;
      return new Response(
        JSON.stringify({
          error: { code: 'insufficient_balance', message: 'fixture private detail' },
        }),
        { status: 402 },
      );
    },
  });
  await assert.rejects(
    async () => {
      for await (const chunk of provider.streamText({
        system: 'fixture system',
        messages: [{ role: 'user', content: 'fixture' }],
      }))
        assert.fail('A credit refusal cannot yield successful text');
    },
    (e) =>
      e.code === 'provider_credit_exhausted' &&
      e.status === 402 &&
      e.retryable === false &&
      !e.message.includes('fixture private'),
  );
  assert.equal(calls, 1);
});

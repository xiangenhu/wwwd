import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRetainedProvider } from '../src/personal-provider.js';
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

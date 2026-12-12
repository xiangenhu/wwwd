const test = require('node:test');
const assert = require('node:assert/strict');
const { createPublicDemo } = require('../src/public-demo.cjs');
const origin = 'https://public.example.test',
  secret = 'mock-backend-secret';
function fixture() {
  const calls = [];
  let exhausted = false,
    uncertain = false;
  const demo = createPublicDemo({
    clientId: 'test-app',
    clientSecret: secret,
    origin,
    prompt: 'Fixed application-specific educational task.',
    fetchImpl: async (url, options) => {
      const b = JSON.parse(options.body);
      calls.push({ url, options, b });
      assert.equal(
        options.headers.Authorization,
        'Basic ' + Buffer.from('test-app:' + secret).toString('base64'),
      );
      assert.equal(options.redirect, 'error');
      if (url.endsWith('/status'))
        return Response.json({
          available: !exhausted,
          reason: exhausted ? 'guest_token_limit' : null,
          model: 'central-configured-model',
          maxTokens: 512,
          allowance: {
            limit: 200000,
            used: exhausted ? 200000 : 0,
            remaining: exhausted ? 0 : 200000,
            resets: false,
          },
        });
      if (uncertain) throw Error('lost response');
      return Response.json({
        content: 'One mocked educational draft',
        model: 'central-configured-model',
        usage: { input: 10, output: 6 },
      });
    },
  });
  const req = { headers: { origin }, socket: { remoteAddress: '127.0.0.1' } },
    input = {
      guestId: 'mock-browser-1234567890',
      requestId: 'mock-request-1234567890',
      topic: 'Public learning topic',
    };
  return {
    demo,
    calls,
    req,
    input,
    exhaust: () => (exhausted = true),
    uncertain: () => (uncertain = true),
  };
}
test('public demo status is free, confidential and centrally app/browser scoped', async () => {
  const f = fixture();
  const v = await f.demo.status(f.req, { guestId: f.input.guestId });
  assert.equal(v.allowance.limit, 200000);
  assert.equal(v.allowance.resets, false);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://oauth.skoonline.org/genai/services/guest/status');
  assert.deepEqual(f.calls[0].b, { guestId: f.input.guestId, capability: 'text' });
  assert(!JSON.stringify(f.demo.config()).includes(secret));
});
test('explicit bounded public input reaches only the fixed central text contract', async () => {
  const f = fixture(),
    result = await f.demo.execute(f.req, f.input);
  assert.equal(result.publicDemo, true);
  assert.equal(result.content, 'One mocked educational draft');
  assert.equal(f.calls.length, 2);
  const b = f.calls[1].b;
  assert.equal(b.requestId, f.input.requestId);
  assert.equal(b.maxTokens, 512);
  assert.equal(b.capability, 'text');
  assert.match(b.messages[0].content, /Fixed application-specific/);
  assert.equal(b.messages[1].content, f.input.topic);
  assert(!JSON.stringify(b).includes('cookie'));
});
test('cross-origin, oversized topics and private-record selector fields never execute', async () => {
  const f = fixture();
  for (const input of [
    { ...f.input, topic: 'x'.repeat(501) },
    { ...f.input, journalId: 'private' },
    { ...f.input, model: 'browser-override' },
    { ...f.input, guestId: 'short' },
  ])
    await assert.rejects(f.demo.execute(f.req, input), (e) => e.status === 400);
  await assert.rejects(
    f.demo.execute({ headers: { origin: 'https://other.example' }, socket: {} }, f.input),
    (e) => e.status === 403,
  );
  assert.equal(f.calls.length, 0);
});
test('central exhaustion stops before execution and does not substitute an application key', async () => {
  const f = fixture();
  f.exhaust();
  await assert.rejects(f.demo.execute(f.req, f.input), (e) => e.status === 429);
  assert.equal(f.calls.length, 1);
  assert(!f.calls.some((c) => c.url.endsWith('/execute')));
});
test('uncertain paid execution is attempted once without automatic replay', async () => {
  const f = fixture();
  f.uncertain();
  await assert.rejects(f.demo.execute(f.req, f.input), /uncertain/);
  assert.equal(f.calls.filter((c) => c.url.endsWith('/execute')).length, 1);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendEmail, summaryRequestId } from '../src/email.js';

const config = { clientId: 'fixture-client', clientSecret: 'fixture-secret' };
const base = {
  to: 'synthetic@example.invalid',
  subject: 'Synthetic summary',
  body: 'Isolated fixture',
  config,
  requestId: 'fixture-request-0001',
};

test('summary retry identifiers are stable for one actor and isolated across users', () => {
  assert.equal(
    summaryRequestId('actor-one', 'action-identifier-1'),
    summaryRequestId('actor-one', 'action-identifier-1'),
  );
  assert.notEqual(
    summaryRequestId('actor-one', 'action-identifier-1'),
    summaryRequestId('actor-two', 'action-identifier-1'),
  );
  assert.throws(() => summaryRequestId('actor-one', 'short'), /request_id/);
});

test('the deployed common-client SMTP path preserves its stable id and requires the exact receipt', async () => {
  const calls = [];
  const request = async (path, body, receivedConfig) => {
    calls.push({ path, body, receivedConfig });
    return { success: true, requestId: body.requestId };
  };
  const result = await sendEmail({ ...base, request });
  assert.equal(result.requestId, base.requestId);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, 'smtp/send');
  assert.equal(calls[0].receivedConfig, config);
  assert.deepEqual(calls[0].body, {
    to: base.to,
    subject: base.subject,
    body: base.body,
    requestId: base.requestId,
  });
  await assert.rejects(
    sendEmail({ ...base, request: async () => ({ success: true, requestId: 'wrong' }) }),
    /could not be confirmed/,
  );
});

test('explicit replay retains idempotency and acknowledges a matching duplicate receipt', async () => {
  const ids = [];
  const request = async (_path, body) => {
    ids.push(body.requestId);
    return { success: true, requestId: body.requestId, duplicate: ids.length > 1 };
  };
  await sendEmail({ ...base, request });
  const second = await sendEmail({ ...base, request });
  assert.deepEqual(ids, [base.requestId, base.requestId]);
  assert.equal(second.duplicate, true);
});

test('unknown delivery, quota rejection and network errors do not trigger automatic retry', async () => {
  for (const status of [409, 429, 502]) {
    let calls = 0;
    await assert.rejects(
      sendEmail({
        ...base,
        request: async () => {
          calls++;
          throw new Error('upstream ' + status);
        },
      }),
      /Do not automatically retry/,
    );
    assert.equal(calls, 1);
  }
});

test('unsupported templates/recipients and header injection fail before SMTP transport', async () => {
  let calls = 0;
  const request = async () => {
    calls++;
    throw new Error('must not send');
  };
  for (const patch of [
    { html: '<p>body</p>' },
    { cc: 'another@example.invalid' },
    { bcc: 'another@example.invalid' },
    { subject: 'unsafe\r\nBcc: other@example.invalid' },
    { to: 'one@example.invalid,two@example.invalid' },
    { requestId: 'short' },
  ]) {
    await assert.rejects(
      sendEmail({ ...base, ...patch, request }),
      (error) => error.status === 422,
    );
  }
  assert.equal(calls, 0);
});

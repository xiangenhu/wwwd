import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runtimeFailure } from '../src/runtime-errors.js';

test('runtime failures never serialize provider messages, stack, tokens or private content', () => {
  const events = [];
  const secret = 'private-scenario user@example.com Bearer provider-secret';
  const error = Object.assign(new Error(secret), {
    status: 429,
    stack: secret,
    headers: { authorization: secret },
    response: secret,
  });
  const result = runtimeFailure(error, secret, {
    log: (event) => events.push(event),
    now: () => 0,
  });
  assert.equal(events.length, 1);
  assert.equal(events[0].operation, 'request');
  assert.equal(events[0].code, 'rate-limited');
  assert.equal(events[0].at, '1970-01-01T00:00:00.000Z');
  assert.equal(result.errorId, events[0].id);
  assert.ok(!JSON.stringify({ events, result }).includes(secret));
  assert.deepEqual(Object.keys(events[0]).sort(), ['app', 'at', 'code', 'id', 'kind', 'operation']);
});

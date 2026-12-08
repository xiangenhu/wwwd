import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { setTimeout as delay } from 'node:timers/promises';
import { requestAbortController } from '../src/request-lifecycle.js';

test(
  'completed POST bodies do not abort healthy work; response cancellation does',
  { timeout: 5000 },
  async (t) => {
    let resolveAbort;
    const aborted = new Promise((resolve) => {
      resolveAbort = resolve;
    });
    const app = express();
    app.use(express.json());
    app.post('/normal', async (req, res) => {
      const controller = requestAbortController(req, res);
      await delay(20); // Let actual IncomingMessage close after its body is read.
      res.json({ aborted: controller.signal.aborted });
    });
    app.post('/stream', (req, res) => {
      const controller = requestAbortController(req, res);
      controller.signal.addEventListener('abort', resolveAbort, { once: true });
      res.set('Content-Type', 'text/event-stream');
      res.write('data: first\n\n');
    });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    t.after(() => {
      server.closeAllConnections();
      server.close();
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"scenario":"fixture"}',
    };
    const normal = await fetch(base + '/normal', options);
    assert.deepEqual(await normal.json(), { aborted: false });
    const stream = await fetch(base + '/stream', options);
    const reader = stream.body.getReader();
    assert.equal((await reader.read()).done, false);
    await reader.cancel();
    await aborted;
  },
);

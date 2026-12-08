import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { devNull } from 'node:os';

test(
  'startup, readiness and anonymous routes never invoke the configured provider',
  { timeout: 15000 },
  async (t) => {
    let calls = 0;
    const provider = createServer((_req, res) => {
      calls++;
      res.writeHead(503);
      res.end();
    });
    await new Promise((resolve) => provider.listen(0, '127.0.0.1', resolve));
    t.after(() => provider.close());
    const child = spawn(process.execPath, ['server.js'], {
      cwd: new URL('../', import.meta.url),
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        DOTENV_CONFIG_PATH: devNull,
        PORT: '0',
        ACTOR_SALT: 'isolated-inference-fixture',
        CORPUS_DEFER_LOAD: '1',
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'fixture-only',
        OPENAI_BASE_URL: `http://127.0.0.1:${provider.address().port}/v1`,
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    t.after(() => child.kill());
    const lines = createInterface({ input: child.stdout });
    let base;
    for await (const line of lines) {
      const match = line.match(/门户已立 · http:\/\/localhost:(\d+)/);
      if (match) {
        base = `http://127.0.0.1:${match[1]}`;
        break;
      }
    }
    assert.ok(base);
    assert.equal((await fetch(base + '/')).status, 200);
    const health = await fetch(base + '/api/health?probe=fresh');
    assert.equal(health.status, 200);
    assert.equal((await health.json()).llm.probed, false);
    assert.equal((await fetch(base + '/api/scenario/demo')).status, 401);
    assert.equal(
      (
        await fetch(base + '/api/deliberate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenario: 'A valid synthetic scenario for an isolated test.' }),
        })
      ).status,
      401,
    );
    assert.equal(
      calls,
      0,
      'passive browsing and unauthorized requests must spend no provider credits',
    );
  },
);

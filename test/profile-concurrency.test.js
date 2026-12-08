import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProfileStore } from '../src/profile-store.js';

function fixture() {
  const objects = new Map();
  let generation = 0,
    conflicts = 0;
  const bucket = {
    file(path) {
      return {
        async getMetadata() {
          const object = objects.get(path);
          if (!object) throw Object.assign(new Error('missing'), { code: 404 });
          return [{ generation: String(object.generation) }];
        },
        async download() {
          return [Buffer.from(objects.get(path).json)];
        },
        async save(json, options) {
          await new Promise((resolve) => setTimeout(resolve, 1));
          const expected = Number(options.preconditionOpts.ifGenerationMatch);
          const actual = objects.get(path)?.generation || 0;
          if (actual !== expected) {
            conflicts++;
            throw Object.assign(new Error('conflict'), { code: 412 });
          }
          objects.set(path, { json, generation: ++generation });
        },
      };
    },
  };
  function store() {
    const s = new ProfileStore({
      backend: { kind: 'gcs', bucket: 'isolated-test-bucket' },
      salt: 'isolated-test',
    });
    s._bucket = bucket;
    return s;
  }
  return { store, conflicts: () => conflicts };
}

const user = { email: 'synthetic@example.invalid', name: 'Fixture' };

test('independent instances retry conflicting profile creation without losing history', async () => {
  const f = fixture(),
    first = f.store(),
    second = f.store();
  await Promise.all([
    first.appendHistory(user, { session_id: 'one' }),
    second.appendHistory(user, { session_id: 'two' }),
  ]);
  const profile = await first.getOrCreate(user);
  assert.deepEqual(new Set(profile.history.map((row) => row.session_id)), new Set(['one', 'two']));
  assert.ok(f.conflicts() > 0, 'fixture must exercise a real stale-generation conflict');
  assert.equal(first._locks.size, 0);
  assert.equal(second._generations.size, 0);
});

test('independent updates preserve unrelated fields after a generation conflict', async () => {
  const f = fixture(),
    first = f.store(),
    second = f.store();
  await first.getOrCreate(user);
  await Promise.all([
    first.update(user, { demographics: { locale: 'zh-Hant' } }),
    second.update(user, { interests: { themes: ['learning'] } }),
  ]);
  const profile = await first.getOrCreate(user);
  assert.equal(profile.demographics.locale, 'zh-Hant');
  assert.deepEqual(profile.interests.themes, ['learning']);
});

test('persistent conflicts stop after a bounded number of attempts', async () => {
  const f = fixture(),
    s = f.store();
  let attempts = 0;
  s._writeRaw = async () => {
    attempts++;
    throw Object.assign(new Error('conflict'), { code: 412 });
  };
  await assert.rejects(s.getOrCreate(user), (error) => error.status === 409);
  assert.equal(attempts, 5);
  assert.equal(s._locks.size, 0);
});

test('storage outages propagate without blind retry or losing the process lock', async () => {
  const s = fixture().store();
  let attempts = 0;
  s._readRaw = async () => {
    attempts++;
    throw Object.assign(new Error('outage'), { code: 503 });
  };
  await assert.rejects(s.getOrCreate(user), /outage/);
  assert.equal(attempts, 1);
  assert.equal(s._locks.size, 0);
});

test('delivery timestamps cannot re-enable summaries after a concurrent opt-out', async () => {
  const f = fixture(),
    first = f.store(),
    second = f.store();
  await first.update(user, { email_prefs: { receive_summaries: true } });
  await Promise.all([
    first.recordEmailSent(user),
    second.update(user, { email_prefs: { receive_summaries: false } }),
  ]);
  const profile = await first.getOrCreate(user);
  assert.equal(profile.email_prefs.receive_summaries, false);
  assert.ok(profile.email_prefs.last_sent_at);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GCSCorpusLoader } from '../src/corpus/gcs.js';

test('GCS cache isolates buckets/versions, publishes atomically and recovers after outage', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'wwwd-cache-fixture-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  let fail = false,
    downloads = 0;
  const storage = {
    bucket: (bucket) => ({
      file: (name) => ({
        exists: async () => [true],
        download: async ({ destination }) => {
          downloads++;
          await fs.writeFile(destination, 'partial');
          if (fail) throw new Error('isolated outage');
          await fs.writeFile(destination, JSON.stringify({ bucket, name }));
        },
      }),
    }),
  };
  const make = (bucket, version = 'v1') =>
    new GCSCorpusLoader({ bucket, version, storage, cacheDir: directory });
  const a = make('bucket-a'),
    b = make('bucket-b'),
    a2 = make('bucket-a', 'v2');
  const [first, duplicate] = await Promise.all([a.loadCorpus(), a.loadCorpus()]);
  assert.deepEqual(first, duplicate);
  assert.equal(downloads, 1);
  assert.equal((await b.loadCorpus()).bucket, 'bucket-b');
  assert.equal((await a2.loadCorpus()).name, 'corpus/v2/corpus.json');
  assert.equal((await make('bucket-a').loadCorpus()).bucket, 'bucket-a');
  assert.equal(downloads, 3, 'deterministic cache reuse across loader instances');
  await a.invalidateCache();
  fail = true;
  await assert.rejects(a.loadCorpus(), /isolated outage/);
  assert.ok(!(await fs.readdir(directory)).some((name) => name.endsWith('.tmp')));
  fail = false;
  assert.equal(
    (await a.loadCorpus()).bucket,
    'bucket-a',
    'partial download never becomes a cache hit',
  );
  assert.equal(
    (await b.loadCorpus()).bucket,
    'bucket-b',
    'invalidation never removes other bucket cache',
  );
  assert.throws(() => make('bucket-a', '../../private'), /Invalid corpus version/);
  assert.throws(() => a._cachePath('../../private'), /Invalid corpus resource/);
});

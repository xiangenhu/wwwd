// GCS-backed corpus loader.
//
// GCS layout (matches the Python sample / DEPLOYMENT.md):
//   gs://{bucket}/corpus/{version}/corpus.json
//   gs://{bucket}/corpus/{version}/embeddings.json    ← Node version uses .json
//   gs://{bucket}/corpus/{version}/manifest.json
//
// Cold start: download blobs to the cache dir (default /tmp/wwwd-cache),
// reuse on subsequent reads within the container's lifetime.
//
// The Python sample uses embeddings.npy. To stay native Node-friendly,
// this loader uses embeddings.json with the same schema as LocalCorpusLoader
// produces. If you only have an .npy from the Python pipeline, run
// `npm run precompute` against the same corpus.json to regenerate as JSON.

import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { Storage } from '@google-cloud/storage';

const CACHE_DIR = process.env.CACHE_DIR || path.join(os.tmpdir(), 'wwwd-cache');

export class GCSCorpusLoader {
  constructor({ bucket, version = 'v1', keyFilename, projectId, storage, cacheDir = CACHE_DIR }) {
    if (!bucket) throw new Error('GCSCorpusLoader: bucket is required');
    this.bucket = bucket;
    this.version = version;
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(version))
      throw new Error('Invalid corpus version');
    this.cacheDir = cacheDir;
    this._downloads = new Map();
    this.keyFilename = keyFilename || null;
    const opts = {};
    if (keyFilename) opts.keyFilename = keyFilename;
    if (projectId) opts.projectId = projectId;
    this.storage = storage || new Storage(opts);
    this._bucket = this.storage.bucket(bucket);
  }

  get name() {
    return 'gcs';
  }

  _blobPath(name) {
    if (!['corpus.json', 'embeddings.json', 'manifest.json'].includes(name))
      throw new Error('Invalid corpus resource');
    return `corpus/${this.version}/${name}`;
  }

  _cachePath(name) {
    const identity = crypto
      .createHash('sha256')
      .update(`${this.bucket}\0${this._blobPath(name)}`)
      .digest('hex');
    return path.join(this.cacheDir, `${identity}.json`);
  }

  async _download(name) {
    if (this._downloads.has(name)) return this._downloads.get(name);
    const pending = this._downloadAtomic(name);
    this._downloads.set(name, pending);
    try {
      return await pending;
    } finally {
      this._downloads.delete(name);
    }
  }

  async _downloadAtomic(name) {
    const blobPath = this._blobPath(name);
    const cachePath = this._cachePath(name);
    try {
      const stat = await fs.stat(cachePath);
      if (stat.size > 0) return cachePath;
    } catch (_) {
      /* miss — fall through */
    }

    const blob = this._bucket.file(blobPath);
    const [exists] = await blob.exists();
    if (!exists) return null;

    await fs.mkdir(this.cacheDir, { recursive: true });
    const temporary = cachePath + '.' + crypto.randomUUID() + '.tmp';
    try {
      await blob.download({ destination: temporary });
      JSON.parse(await fs.readFile(temporary, 'utf8'));
      await fs.rename(temporary, cachePath);
    } finally {
      await fs.rm(temporary, { force: true });
    }
    return cachePath;
  }

  async _writeCache(name, payload) {
    const target = this._cachePath(name);
    await fs.mkdir(this.cacheDir, { recursive: true });
    const temporary = target + '.' + crypto.randomUUID() + '.tmp';
    try {
      await fs.writeFile(temporary, payload);
      await fs.rename(temporary, target);
    } finally {
      await fs.rm(temporary, { force: true });
    }
  }

  async invalidateCache() {
    await Promise.allSettled(this._downloads.values());
    await Promise.all(
      ['corpus.json', 'embeddings.json', 'manifest.json'].map((name) =>
        fs.rm(this._cachePath(name), { force: true }),
      ),
    );
  }

  async loadCorpus() {
    const local = await this._download('corpus.json');
    if (!local) {
      throw new Error(
        `corpus.json not found at gs://${this.bucket}/${this._blobPath('corpus.json')}`,
      );
    }
    const raw = await fs.readFile(local, 'utf8');
    return JSON.parse(raw);
  }

  async loadEmbeddings() {
    const local = await this._download('embeddings.json');
    if (!local) return null;
    const raw = await fs.readFile(local, 'utf8');
    return JSON.parse(raw);
  }

  async saveEmbeddings(payload) {
    // Write through to GCS so the next container start sees them.
    await this._bucket
      .file(this._blobPath('embeddings.json'))
      .save(JSON.stringify(payload), { contentType: 'application/json' });
    await this._writeCache('embeddings.json', JSON.stringify(payload));
  }

  async saveCorpus(corpus) {
    const json = JSON.stringify(corpus, null, 2);
    await this._bucket
      .file(this._blobPath('corpus.json'))
      .save(json, { contentType: 'application/json' });
    await this._writeCache('corpus.json', json);
  }

  async saveManifest(manifest) {
    const json = JSON.stringify(manifest, null, 2);
    await this._bucket
      .file(this._blobPath('manifest.json'))
      .save(json, { contentType: 'application/json' });
    await this._writeCache('manifest.json', json);
  }

  async loadManifest() {
    const local = await this._download('manifest.json');
    if (!local) return {};
    const raw = await fs.readFile(local, 'utf8');
    return JSON.parse(raw);
  }

  describe() {
    return {
      source: 'gcs',
      bucket: this.bucket,
      version: this.version,
      cacheDir: this.cacheDir,
      keyFilename: this.keyFilename || '(ADC)',
    };
  }

  // Lightweight reachability check used by scripts/check-gcs.js.
  async probe() {
    const [exists] = await this._bucket.exists();
    if (!exists) {
      return {
        ok: false,
        reason: `bucket gs://${this.bucket} does not exist or is not visible to this service account`,
      };
    }
    const prefix = `corpus/${this.version}/`;
    const [files] = await this._bucket.getFiles({ prefix, maxResults: 10 });
    return {
      ok: true,
      bucket: this.bucket,
      version: this.version,
      objects: files.map((f) => ({ name: f.name, size: Number(f.metadata.size || 0) })),
    };
  }
}

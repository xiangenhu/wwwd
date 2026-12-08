// Corpus loader factory
//
// Selection: CORPUS_SOURCE (default: local)
//   local  — read from disk; paths via CORPUS_PATH / EMBEDDINGS_PATH
//   gcs    — read from gs://{GCS_BUCKET_NAME}/corpus/{CORPUS_VERSION}/
//
// Both loaders implement: loadCorpus(), loadEmbeddings(), saveEmbeddings(payload),
// describe().

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LocalCorpusLoader } from './local.js';
import { GCSCorpusLoader } from './gcs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');

export function createCorpusLoader(env = process.env) {
  const src = (env.CORPUS_SOURCE || 'local').trim().toLowerCase();
  if (src === 'gcs') {
    const bucket = env.GCS_BUCKET_NAME;
    if (!bucket) throw new Error('CORPUS_SOURCE=gcs requires GCS_BUCKET_NAME');
    return new GCSCorpusLoader({
      bucket,
      version: env.CORPUS_VERSION || 'v1',
      keyFilename: env.GCS_KEY_FILE || env.GOOGLE_APPLICATION_CREDENTIALS || undefined,
      projectId: env.GCS_PROJECT_ID || undefined,
    });
  }
  if (src !== 'local') {
    throw new Error(`Unknown CORPUS_SOURCE='${src}'. Expected: local | gcs`);
  }
  return new LocalCorpusLoader({
    corpusPath: env.CORPUS_PATH || path.join(projectRoot, 'data/corpus.json'),
    embeddingsPath: env.EMBEDDINGS_PATH || path.join(projectRoot, 'data/embeddings.json'),
  });
}

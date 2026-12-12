// Bind JSON bytes to the exact generation used by subsequent conditional writes.
// Concurrent metadata/download calls can pair old bytes with a newer generation.
async function readJSONSnapshot(bucket, object, { attempts = 5 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    let metadata;
    try {
      [metadata] = await bucket.file(object).getMetadata();
    } catch (e) {
      if (e.code === 404) return { data: {}, generation: 0 };
      throw e;
    }
    const generation = metadata.generation;
    if (!/^[0-9]+$/.test(String(generation || '')))
      throw Error('Storage did not return a valid object generation.');
    let contents;
    try {
      [contents] = await bucket.file(object, { generation }).download();
    } catch (e) {
      if (e.code === 404 || e.code === 412) continue;
      throw e;
    }
    const raw = contents.toString('utf8');
    if (!raw.trim()) throw Error('Existing storage object is empty; refusing to replace it.');
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw Error('Storage object must contain a JSON map.');
    return { data, generation };
  }
  throw Error('Storage changed during every read. Please retry.');
}
module.exports = { readJSONSnapshot };

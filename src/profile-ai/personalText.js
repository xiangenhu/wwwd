'use strict';
const { directComplete, createProviderFetch } = require('./vendor/sko-genai/direct-execution');
// Execute only an already retained, owner-authorized snapshot. Generation never
// loads gateway inventory, renews grants or exports provider credentials.
function makePersonalText({ complete = directComplete, transport = createProviderFetch } = {}) {
  return async function request(params, runtime) {
    const maxTokens = Math.min(
      params.config?.maxTokens ?? 500,
      16384,
      runtime.connection.maxTokens || 1000000,
    );
    const input = { messages: params.messages, maxTokens };
    const safeFetch = runtime.execution === 'proxy' ? null : transport(runtime.connection.endpoint);
    const run = (input, onChunk) =>
      runtime.execution === 'proxy'
        ? runtime.proxyComplete(input).then((result) => {
            if (onChunk) onChunk(result.content);
            return result;
          })
        : complete(runtime, input, onChunk, safeFetch);
    if (!params.stream) {
      const result = await run(input, null);
      const usage = result.usage
        ? {
            prompt_tokens: result.usage.input,
            completion_tokens: result.usage.output,
            total_tokens: result.usage.input + result.usage.output,
          }
        : null;
      return {
        content: result.content,
        model: runtime.connection.model,
        usage,
        cached: false,
        payer: runtime.execution === 'proxy' ? 'studio-hosted' : 'personal',
        responseTime: 0,
      };
    }
    async function* stream() {
      const queue = [];
      let finished = false,
        error,
        wake;
      const signal = () => {
        const waiting = wake;
        wake = null;
        waiting?.();
      };
      const pending = run(input, (text) => {
        queue.push({ choices: [{ delta: { content: text } }] });
        signal();
      })
        .then((result) => {
          queue.push({
            choices: [{ delta: {}, finish_reason: result.finishReason || 'stop' }],
            model: runtime.connection.model,
          });
        })
        .catch((failure) => {
          error = failure;
        })
        .finally(() => {
          finished = true;
          signal();
        });
      while (!finished || queue.length) {
        if (queue.length) yield queue.shift();
        else
          await new Promise((resolve) => {
            wake = resolve;
          });
      }
      await pending;
      if (error) throw error;
    }
    return {
      stream: stream(),
      cached: false,
      payer: runtime.execution === 'proxy' ? 'studio-hosted' : 'personal',
    };
  };
}
module.exports = { makePersonalText, requestPersonalText: makePersonalText() };

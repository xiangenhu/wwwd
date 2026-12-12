import execution from './profile-ai/personalText.js';
import direct from './profile-ai/vendor/sko-genai/direct-execution.js';
import { flattenSystem } from './prompts.js';
export function makeRetainedProvider(
  runtime,
  { complete = direct.directComplete, transport = direct.createProviderFetch } = {},
) {
  return {
    name: runtime.connection.provider,
    model: runtime.connection.model,
    async *streamText({ system, messages, maxTokens = 1024, signal }) {
      const request = execution.makePersonalText({
        complete,
        transport: (endpoint) => {
          const send = transport(endpoint);
          return (url, options) =>
            send(url, {
              ...options,
              signal: signal
                ? AbortSignal.any([options.signal, signal].filter(Boolean))
                : options.signal,
            });
        },
      });
      const content = flattenSystem(system);
      const result = await request(
        {
          messages: content ? [{ role: 'system', content }, ...messages] : messages,
          config: { maxTokens },
          stream: true,
        },
        runtime,
      );
      for await (const chunk of result.stream) {
        if (signal?.aborted) throw signal.reason || Error('Request cancelled.');
        const text = chunk.choices?.[0]?.delta?.content;
        if (text) yield text;
      }
    },
  };
}

export async function providerForStudioRequest({
  registered,
  verified,
  owner,
  loadRuntime,
  legacyProvider,
}) {
  if (!registered) return legacyProvider;
  if (!verified || !owner)
    throw Object.assign(Error('Sign in through the Studio account before using personal AI.'), {
      status: 409,
      code: 'studio_ai_setup',
    });
  const runtime = await loadRuntime(owner);
  if (!runtime)
    throw Object.assign(
      Error(
        'Save a personal text model in Profile & AI before generating. No application-key fallback is used.',
      ),
      { status: 409, code: 'studio_ai_setup' },
    );
  return makeRetainedProvider(runtime);
}

import crypto from 'node:crypto';

const OPERATIONS = new Set(['scenario', 'deliberation', 'corpus', 'profile-history', 'request']);
// Deliberately do not serialize error.message/stack, request URLs, bodies,
// headers, provider responses or credentials. An ID connects a safe user notice
// to the metadata-only server event without exporting private learning content.
export function runtimeFailure(
  error,
  operation,
  { log = (event) => console.error(JSON.stringify(event)), now = Date.now } = {},
) {
  const event = {
    kind: 'runtime-error',
    app: 'wwwd',
    id: crypto.randomUUID(),
    operation: OPERATIONS.has(operation) ? operation : 'request',
    code:
      error?.name === 'AbortError'
        ? 'aborted'
        : error?.status === 429
          ? 'rate-limited'
          : 'operation-failed',
    at: new Date(now()).toISOString(),
  };
  log(event);
  return {
    error:
      error?.code === 'studio_ai_setup' && error?.status === 409
        ? 'Sign in through Studio and save a personal text model in Profile & AI before generating. No application-key fallback is used.'
        : 'This operation could not be completed. Please try again later.',
    errorId: event.id,
  };
}

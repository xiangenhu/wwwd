# Public guest AI demonstration

`/guest-demo.html` offers one bounded, explicitly submitted public educational topic. It is separate from research, classroom, instrument, journal, profile and experiment stores; the backend has no record-reading dependencies. Existing private feature guards and participant model conditions are unchanged. The canonical Studio header links the demonstration.

The page obtains the canonical per-application guest browser ID through `/genai/guest/client.js`; the backend uses only registered confidential Basic credentials against the central guest status/execute services. The central service owns actual models, per-app browser allowance (200,000 lifetime tokens), funding and capacity availability. Clearing browser storage resets the local identifier; this is not an immutable physical device identity. Status checks do not execute models. There is no app-local provider-key fallback or automatic retry after uncertain execution.

Input is limited to a 2–500-character public topic. The server fixes the educational system prompt, permits text only, clamps output to the central ceiling and 1,024 tokens, rejects record/model/credential selector fields and cross-origin submissions, and adds a supplemental six-per-minute IP guard. Central accounting remains authoritative across instances. Output is rendered as plain text and never automatically saved or published. Paid execution and real email are not used in audit tests.

## Registered native AI

A configured Studio client requires a verified owner and a saved selected personal text connection for private native AI features. An absent or uncertain selection fails closed; the legacy application provider is not substituted. Native legacy development behavior is available only when no Studio client is configured. Public guest demonstrations use their separate central funding path.

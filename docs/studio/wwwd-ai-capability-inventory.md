# WWWD AI capability inventory — 8 December 2026

App-owned declaration: public/ai-capabilities.json, schemaVersion 1.0.0, revision 1.
Canonical content SHA-256:
42720650ede8af2520196207d9de7cfe6ff9a58b17adae798cad884aae1ac0dd.

Validated with JSON Schema Draft 7 against the authoritative schema at gateway
revision 5345b9d8273a9001692e7865d1a3c831020ff689, plus unique capability IDs and
existing dependency checks. The schema and generic configuration engine were not
copied into this repository. Public declarations grant no consent, funding,
credential access or runtime activation.

| Capability          | Actual source                                                            | Native behavior / constraints                                                                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| deliberation        | server.js /api/deliberate; src/prompts.js; src/providers/                | Four streamed text stages; max output 1024 tokens per stage. standard/novice are medium, deep is complex as a proposed deterministic routing policy, not an implemented resolver. Requires local corpus retrieval.              |
| scenario-generation | src/scenario.js; server.js /api/scenario/generate and /api/scenario/demo | Optional profile-based practice dilemmas; internal text streaming, max output 1400 tokens. JSON is parsed after generation; provider-native structured output is not required or claimed. Public static examples remain usable. |
| corpus-embedding    | src/rag.js; Dockerfile model warm-up                                     | Local Xenova/bge-small-zh-v1.5 text-to-vector retrieval, quantized model bundled into the service. This requires no hosted embedding key. It must remain a local built-in path when connecting settings.                        |

No image, audio, realtime or video execution exists. No translation/help generation
call exists; current script conversion and app-owned Help are local. Health and
startup make no paid model calls. Only one deployment-selected text provider is
currently resolved; no per-user/tier/payer configuration is claimed.

The manifest requests studio/byok/custom modes as the target U06 contract. Those
names are not evidence that the service has authorized scoped credentials for
those modes. A local connector to the user's machine is not present.

## Exact dependency boundary

The existing gateway app-ai-profiles module is a backend factory requiring real
store.get/update, assertAdministrator, verifyActivation and authorizeSelection
adapters. Its documentation explicitly says it is not a mounted API. The current
WWWD confidential OAuth/SMTP client provides login and email authority, not direct
provider consent, model compatibility evidence, scoped credential retention,
funding reservations or entitlement authorization.

Completing U06/U07/U18 requires a centrally supported backend distribution or
existing executable integration, and verified scoped service-profile/consent/
credential/entitlement contracts. Copying the generic engine or replicating Studio
master keys would not satisfy those requirements. The existing native provider
configuration is preserved; this declaration does not change payer or provider.

Required acceptance remains: persistent app/subject/role scope, manifest editor
and rollback, compatible model catalog, revocation/refresh, direct execution,
concurrent quota reservations and mock traces for every selected access mode.

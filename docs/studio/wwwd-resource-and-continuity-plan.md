# WWWD resource and continuity plan — 8 December 2026

This is an app-specific dependency inventory and rollback design. It does not
register membership, move data, create resources, alter IAM, rotate credentials,
change consent or activate graduation. Central specification revision:
0858fe1823dbbe9bdd6059d1b2a6fd70e32c76d9.

## Observed resource mapping

| Logical resource     | Current binding / source                                                                    | Lifecycle and acceptance boundary                                                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public service       | wwwd.skoonline.org; Cloud Run wwwd, europe-west1, socraticplayground                        | Existing repository push trigger deploys source. Health is /health-check. Keep custom domain, public routes and private anti-framing.                                                                                                 |
| User profiles        | PROFILE_BUCKET or GCS_BUCKET_NAME; inspected bucket thewwwd; users/{hashed-user-id}.json    | Existing ACTOR_SALT and email-derived identity remain immutable. Generation-matched read/modify/write retries are bounded. No user-object rename or migration.                                                                        |
| Corpus               | GCS_BUCKET_NAME, CORPUS_VERSION; corpus/{version}/{corpus,embeddings,manifest}.json         | Preserve existing bucket and version paths. Source validates corpus provenance. Cache keys bind bucket and complete object path; temporary files are atomically published. Corpus publishing still needs shared lifecycle/CAS review. |
| Embedding model      | Docker image; Xenova/bge-small-zh-v1.5                                                      | Local inference; reconstructable runtime cache. No hosted embedding credential required.                                                                                                                                              |
| MAIN xAPI            | LRS_ENDPOINT and server-only Basic bindings; src/lrs.js                                     | Pseudonymous app actor, native activity/verb namespace. Preserve learning stream and credentials. Delivery remains asynchronous; durable receipt/retry lifecycle is incomplete.                                                       |
| BUG xAPI             | BUG binding names present in inspected deployment; endpoint equals MAIN                     | Endpoint equality alone does not establish logical isolation. Require verified stream identifier, authorization and receipts before activation. Never route incident data through MAIN by assumption.                                 |
| WorkBuddy cache      | No executable source binding found                                                          | Remains unconfigured; no guessed stream or bucket is created.                                                                                                                                                                         |
| Identity and mail    | Canonical oauth.skoonline.org; existing PROXY_CLIENT_ID/SECRET; encrypted host-only session | Login/introspection/scoped revocation and common SMTP contracts are implemented. Preserve stable central subject and existing native actor/profile mapping.                                                                           |
| AI execution         | Deployment-selected native text provider                                                    | OAuth client authority is not AI funding/consent authority. Per-user scoped configuration, entitlements and bounded revocation adapters remain missing.                                                                               |
| Test fixtures        | Per-instance bounded memory; no cloud bucket                                                | Synthetic learner/admin identities expire after 15 minutes and fail closed after replica change/restart. External production operations are denied.                                                                                   |
| Portfolio membership | WWWD absent from reviewed master rows 16–62 and gateway portfolio release u12.7             | Record as a named deployed app awaiting reconciliation. Do not insert it into a reserved slot, change the fleet count or edit immutable release data without an authoritative membership decision.                                    |

No secret values belong in this inventory. Resource names are observations from
this task, not an assertion that all storage permissions/backups are verified.

## Graduation/federation dry-run gates

The current state is **ineligible**. All of the following must be evidenced before
an activation proposal can pass:

1. Reconcile named application membership and owner in the authoritative registry;
   validate duplicate domain/repository/client prevention and preserve history.
2. Verify independent or explicitly federated login, stable subjects, account
   linking, consent, local versus Studio logout and bounded revocation. Prove old
   private profile records remain readable only by their owners.
3. Assign resource ownership and verified least-privilege access for profiles,
   corpus, MAIN/BUG/WorkBuddy streams, provider profiles, budget accounting, mail,
   deployment and domain. Document federation responsibilities and outage behavior.
4. Execute isolated export/import/restore and rollback fixtures, with checksums,
   counts and mappings. Include interrupted writes, denied permissions, conflicts,
   duplicate statements, provider/gateway outage and expired authority. No real
   learner data transfer is permitted in this dry run.
5. Verify root/showcase/iframe policies, both supported roles, private data
   isolation and representative user workflows against the proposed deployment.
6. Produce a versioned registry diff and rollback snapshot. Active membership and
   any alumni listing change atomically only after service continuity is proven.
   A reserved slot is freed only by the verified graduation, never by this plan.
7. Obtain explicit founder acceptance of that concrete activation proposal before
   graduation, credential rotation, resource transfer or retirement.

## Rollback design

For ordinary source fixes, the existing Cloud Build release can deploy a reviewed
revert commit without replacing environment bindings. Verify exact source SHA,
Cloud Run revision/traffic, bundle hashes, health, showcase CSP, central session
and API denial. Retain encrypted-cookie protocol compatibility; do not restore
browser bearer-token acceptance merely to emulate an older UI.

For a future resource transfer, retain the previous mapping and read authority
until isolated restore and user continuity pass. Rollback must restore registry
membership and the complete dependency mapping together. No delete or ownership
transfer is part of this task. A source revert cannot by itself undo a data or
credential migration; those require their own verified rollback evidence.

## Remaining blockers

No durable shared registry/ownership adapter, authorized isolated BUG/WorkBuddy
stream contract, scoped AI funding/credential authority, verified backup restore,
or independent identity/federation deployment has been established here. Therefore
U15/U16/U19/U20 remain partial or blocked. A written plan is not runtime acceptance.

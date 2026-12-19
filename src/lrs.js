// xAPI statement emitter
//
// Keep stdout pseudonymous. Include the verified name and mailbox only on authenticated Studio writes.
//
// 「不传」之实践:
//   ✓ Records: pseudonymous actor hash, verb, stage num, duration, char count, passage IDs
//   ✗ Never:   raw scenario text or model output. Names and emails stay out of logs.

import crypto from 'node:crypto';

const VERB_BASE = process.env.VERB_BASE || 'https://wwwd.skoonline.org/verbs';
const ACTIVITY_BASE = process.env.ACTIVITY_BASE || 'https://wwwd.skoonline.org/activities';
const PLATFORM = 'wwwd-portal';

// The only external destination is Studio Activity. Never use legacy LRS credentials.
const LRS_ENDPOINT = 'https://oauth.skoonline.org/genai/services/activity/wwwd';
const LRS_VERSION = '1.0.3';
const LRS_TIMEOUT_MS = Number(process.env.LRS_TIMEOUT_MS || 2000);
const LRS_AUTH_TYPE = 'basic';
const { PROXY_CLIENT_ID, PROXY_CLIENT_SECRET, USE_SYSTEM_LRS } = process.env;
const LRS_AUTH_HEADER =
  USE_SYSTEM_LRS !== 'false' && PROXY_CLIENT_ID && PROXY_CLIENT_SECRET
    ? 'Basic ' + Buffer.from(PROXY_CLIENT_ID + ':' + PROXY_CLIENT_SECRET).toString('base64')
    : '';

// Sliding-window log limiter: at most 5 warnings per LRS_ERROR_WINDOW_MS.
// Without this, a brief LRS outage produces 5 warnings and then the sink
// goes silent forever; with it, a recovered-then-failing LRS is visible.
const LRS_ERROR_WINDOW_MS = Number(process.env.LRS_ERROR_WINDOW_MS || 5 * 60 * 1000);
const LRS_ERROR_MAX_PER_WINDOW = 5;
let lrsRecentErrors = []; // timestamps
let lrsTotalErrors = 0;

function recordLrsErrorAndShouldLog() {
  const now = Date.now();
  lrsRecentErrors = lrsRecentErrors.filter((t) => now - t < LRS_ERROR_WINDOW_MS);
  lrsTotalErrors += 1;
  if (lrsRecentErrors.length < LRS_ERROR_MAX_PER_WINDOW) {
    lrsRecentErrors.push(now);
    return true;
  }
  return false;
}

async function postToLrs(stmt) {
  const result = await probeLrs(stmt);
  if (!result.ok && recordLrsErrorAndShouldLog()) {
    console.warn(
      `[lrs] Studio delivery unconfirmed ${result.status || 'unavailable'} (total=${lrsTotalErrors})`,
    );
  }
}

function nowIso() {
  return new Date().toISOString();
}

function statementId() {
  return crypto.randomUUID();
}

function scenarioHash(text) {
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
}

function ext(d) {
  const out = {};
  for (const [k, v] of Object.entries(d)) out[`${ACTIVITY_BASE}/ext/${k}`] = v;
  return out;
}

function ctx(sessionId, extra = {}) {
  return {
    platform: PLATFORM,
    extensions: ext({ 'session-id': sessionId, ...extra }),
  };
}

// Single point of egress. Always logs to stdout (Cloud Logging captures it
// on Cloud Run). When registered, also sends to Studio Activity —
// fire-and-forget so the deliberation stream is never blocked.
function emit(stmt, actor) {
  console.log(JSON.stringify({ kind: 'xapi', statement: stmt }));
  if (LRS_ENDPOINT && LRS_AUTH_HEADER) {
    // Don't await — explicitly drop the promise.
    postToLrs({ ...stmt, actor: actor.toLrsAgent?.() ?? stmt.actor });
  }
}

export const lrsConfig = {
  stdout: true,
  forwardToLrs: Boolean(LRS_ENDPOINT && LRS_AUTH_HEADER),
  endpoint: LRS_ENDPOINT || null,
  xapiVersion: LRS_VERSION,
  authType: LRS_AUTH_TYPE,
};

// Exported for the standalone check script.
export async function probeLrs(stmt) {
  if (!LRS_AUTH_HEADER) return { ok: false, reason: 'Studio Activity unavailable' };
  try {
    const res = await fetch(
      `${LRS_ENDPOINT}/statements?statementId=${encodeURIComponent(stmt.id)}`,
      {
        method: 'PUT',
        redirect: 'error',
        signal: AbortSignal.timeout(LRS_TIMEOUT_MS),
        headers: { 'Content-Type': 'application/json', Authorization: LRS_AUTH_HEADER },
        body: JSON.stringify(stmt),
      },
    );
    return { ok: res.status === 204, status: res.status };
  } catch {
    return { ok: false, reason: 'Studio Activity transport unavailable' };
  }
}

// ────────────────────────────────────────────────
// Statement builders (all strip PII)
// ────────────────────────────────────────────────

export function beganDeliberation(actor, scenario, mode, script, sessionId) {
  const stmt = {
    id: statementId(),
    actor: actor.toXapi(),
    verb: {
      id: `${VERB_BASE}/began-deliberation`,
      display: { 'zh-CN': '始问心', 'en-US': 'began deliberation' },
    },
    object: {
      id: `${ACTIVITY_BASE}/scenario/${scenarioHash(scenario)}`,
      objectType: 'Activity',
      definition: {
        type: `${ACTIVITY_BASE}/types/scenario`,
        name: { 'zh-CN': '情境（隐名）', 'en-US': 'Scenario (pseudonymous)' },
      },
    },
    result: {
      extensions: ext({
        'scenario-length': scenario.length,
        mode,
        script,
      }),
    },
    timestamp: nowIso(),
    context: ctx(sessionId),
  };
  emit(stmt, actor);
  return stmt;
}

export function consultedPassages(actor, passageIds, sessionId) {
  const stmt = {
    id: statementId(),
    actor: actor.toXapi(),
    verb: {
      id: `${VERB_BASE}/consulted-corpus`,
      display: { 'zh-CN': '稽诸传习录', 'en-US': 'consulted corpus' },
    },
    object: { id: `${ACTIVITY_BASE}/corpus/chuanxilu`, objectType: 'Activity' },
    result: { extensions: ext({ 'passage-ids': passageIds }) },
    timestamp: nowIso(),
    context: ctx(sessionId),
  };
  emit(stmt, actor);
  return stmt;
}

export function completedStage(actor, stage, stageName, durationMs, outputCharCount, sessionId) {
  const stmt = {
    id: statementId(),
    actor: actor.toXapi(),
    verb: {
      id: `${VERB_BASE}/completed-stage`,
      display: { 'zh-CN': '成一阶', 'en-US': 'completed stage' },
    },
    object: {
      id: `${ACTIVITY_BASE}/stage/${stage}`,
      objectType: 'Activity',
      definition: {
        name: { 'zh-CN': stageName },
        type: `${ACTIVITY_BASE}/types/deliberation-stage`,
      },
    },
    result: {
      duration: `PT${(durationMs / 1000).toFixed(2)}S`,
      extensions: ext({
        'output-char-count': outputCharCount,
        'stage-num': stage,
      }),
    },
    timestamp: nowIso(),
    context: ctx(sessionId),
  };
  emit(stmt, actor);
  return stmt;
}

export function completedDeliberation(actor, totalDurationMs, stagesCompleted, sessionId) {
  const stmt = {
    id: statementId(),
    actor: actor.toXapi(),
    verb: {
      id: `${VERB_BASE}/completed-deliberation`,
      display: { 'zh-CN': '问心已成', 'en-US': 'completed deliberation' },
    },
    object: { id: `${ACTIVITY_BASE}/deliberation`, objectType: 'Activity' },
    result: {
      completion: stagesCompleted === 4,
      duration: `PT${(totalDurationMs / 1000).toFixed(2)}S`,
      extensions: ext({ 'stages-completed': stagesCompleted }),
    },
    timestamp: nowIso(),
    context: ctx(sessionId),
  };
  emit(stmt, actor);
  return stmt;
}

// ────────────────────────────────────────────────
// Frontend-emitted events (POSTed to /api/xapi/event)
// Server filters even if client sends extras.
// ────────────────────────────────────────────────

const ALLOWED_FRONTEND_EVENTS = {
  'viewed-corpus': { display: { 'zh-CN': '观语料', 'en-US': 'viewed corpus' } },
  'committed-action': { display: { 'zh-CN': '立志', 'en-US': 'committed action' } },
  'parted-ways': { display: { 'zh-CN': '暂别', 'en-US': 'parted ways' } },
  'declined-followup': { display: { 'zh-CN': '辞回访', 'en-US': 'declined follow-up' } },
};

const SAFE_INTEGER_LIMITS = {
  'action-index': 100,
  'session-count': 100000,
  'days-since-first': 36500,
};
const SAFE_BOOLEAN_KEYS = new Set(['has-concept-tag', 'scrolled-to-bottom']);

export function frontendEvent(actor, verbKey, sessionId, resultExt) {
  if (!Object.hasOwn(ALLOWED_FRONTEND_EVENTS, verbKey)) return null;
  const safeExt = {};
  if (resultExt && typeof resultExt === 'object') {
    for (const [k, v] of Object.entries(resultExt)) {
      if (SAFE_BOOLEAN_KEYS.has(k) && typeof v === 'boolean') safeExt[k] = v;
      if (
        Object.hasOwn(SAFE_INTEGER_LIMITS, k) &&
        Number.isSafeInteger(v) &&
        v >= 0 &&
        v <= SAFE_INTEGER_LIMITS[k]
      )
        safeExt[k] = v;
    }
  }
  const stmt = {
    id: statementId(),
    actor: actor.toXapi(),
    verb: {
      id: `${VERB_BASE}/${verbKey}`,
      display: ALLOWED_FRONTEND_EVENTS[verbKey].display,
    },
    object: { id: `${ACTIVITY_BASE}/portal`, objectType: 'Activity' },
    result: Object.keys(safeExt).length ? { extensions: ext(safeExt) } : {},
    timestamp: nowIso(),
    context: ctx(sessionId),
  };
  emit(stmt, actor);
  return stmt;
}

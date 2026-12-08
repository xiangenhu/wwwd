import crypto from 'node:crypto';
import { accessFor, requireAdministrator } from './access.js';
import { ProfileStore, validateProfilePatch, PROFILE_SCHEMA } from './profile-store.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TTL = 15 * 60 * 1000;
const SUPPORTED = new Set(['learner', 'administrator']);

// Intentionally ephemeral and fail-closed on restart/replica change. No synthetic
// operation reaches the production store, provider, mailer or external LRS.
export function installRoleTesting(
  app,
  { now = Date.now, audit = (event) => console.info(JSON.stringify(event)) } = {},
) {
  const sessions = new Map();
  const key = (token) => crypto.createHash('sha256').update(token).digest('hex');
  const record = (event, req, session) =>
    audit({
      kind: 'synthetic-role-audit',
      event,
      app: 'wwwd',
      actor: req.actor?.identity,
      effectiveIdentity: session?.id,
      effectiveRole: session?.role,
      at: new Date(now()).toISOString(),
    });
  const prune = () => {
    for (const [id, value] of sessions) if (value.expiresAt <= now()) sessions.delete(id);
  };

  app.use((req, res, next) => {
    const token = req.headers['x-wwwd-test-session'];
    if (!token) return next();
    res.set('Cache-Control', 'no-store');
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
      return res.status(403).json({ error: 'Invalid test session' });
    const session = sessions.get(key(token));
    if (!session || session.expiresAt <= now()) {
      if (session) {
        record('expired', req, session);
        sessions.delete(key(token));
      }
      return res
        .status(410)
        .json({ error: 'Test session expired or unavailable. Return to your account.' });
    }
    const actorAccess = accessFor(req);
    if (
      !actorAccess.administrator ||
      !req.studioSessionBinding ||
      session.binding !== req.studioSessionBinding ||
      session.subject !== req.gatewayUser?.sub ||
      session.tab !== req.headers['x-wwwd-test-tab']
    )
      return res.status(403).json({ error: 'Test session does not belong to this actor and tab' });
    req.testContext = session;
    req.testSessionKey = key(token);
    record('request', req, session);
    next();
  });

  app.post('/api/testing/start', requireAdministrator, (req, res) => {
    if (req.testContext) return res.status(409).json({ error: 'Return to your account first' });
    if (
      !req.studioSessionBinding ||
      !UUID.test(req.body?.tabId || '') ||
      !SUPPORTED.has(req.body?.role)
    )
      return res.status(422).json({ error: 'Choose a supported role and a valid tab identity' });
    prune();
    if (sessions.size >= 100) return res.status(429).json({ error: 'Test capacity reached' });
    const token = crypto.randomBytes(32).toString('base64url');
    const id = crypto.randomUUID();
    const session = {
      id,
      role: req.body.role,
      tab: req.body.tabId,
      subject: req.gatewayUser.sub,
      binding: req.studioSessionBinding,
      expiresAt: now() + TTL,
      user: {
        sub: `synthetic:${id}`,
        email: `${id}@synthetic.invalid`,
        name: '合成测试账户',
        provider: 'synthetic',
      },
      store: new ProfileStore({
        backend: { kind: 'memory' },
        salt: crypto.randomBytes(32).toString('hex'),
      }),
      deliberations: new Set(),
    };
    sessions.set(key(token), session);
    record('start', req, session);
    res
      .set('Cache-Control', 'no-store')
      .json({ token, id, role: session.role, expiresAt: session.expiresAt });
  });
  app.post('/api/testing/end', (req, res) => {
    if (!req.testContext) return res.status(409).json({ error: 'No active test session' });
    record('end', req, req.testContext);
    sessions.delete(req.testSessionKey);
    res.json({ ended: true });
  });

  app.use(async (req, res, next) => {
    const session = req.testContext;
    if (!session) return next();
    // Access/status routes only inspect effective authority; no admin operation
    // can fall through to a future production endpoint while testing.
    if (req.method === 'GET' && ['/api/access', '/api/admin/status'].includes(req.path))
      return next();
    try {
      if (req.path === '/api/health' && req.method === 'GET') {
        return res.json({ status: 'ok', synthetic: true, model: 'fixed-test-output' });
      }
      if (req.path === '/api/profile' && req.method === 'GET') {
        return res.json({
          profile: await session.store.getOrCreate(session.user),
          schema: PROFILE_SCHEMA,
          access: accessFor(req),
        });
      }
      if (req.path === '/api/profile' && req.method === 'PUT') {
        const profile = await session.store.update(
          session.user,
          validateProfilePatch(req.body || {}),
        );
        return res.json({ profile, synthetic: true });
      }
      if (
        (req.path === '/api/scenario/demo' && req.method === 'GET') ||
        (req.path === '/api/scenario/generate' && req.method === 'POST')
      ) {
        const scenario = {
          cat: '己',
          title: '合成测试案例',
          scenario:
            '这是合成测试情境：你答应今日完成一项任务，却想先休息。请省察自己的动意，再决定一项可行的行动。',
        };
        return res.json({ synthetic: true, scenario, scenarios: [scenario] });
      }
      if (req.path === '/api/deliberate' && req.method === 'POST') {
        if (
          typeof req.body?.scenario !== 'string' ||
          req.body.scenario.length < 10 ||
          req.body.scenario.length > 2000
        )
          return res.status(422).json({ error: 'scenario must be 10..2000 chars' });
        const id = crypto.randomUUID();
        session.deliberations.add(id);
        if (session.deliberations.size > 100)
          session.deliberations.delete(session.deliberations.values().next().value);
        res.set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Wwwd-Session': id });
        const send = (event, data) =>
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        send('session', { session_id: id, synthetic: true });
        for (const stage of [1, 2, 3, 4])
          send('stage_chunk', {
            stage,
            text: `【合成测试 · 第${stage}阶】这是固定测试输出，未调用 AI。`,
          });
        await session.store.appendHistory(session.user, {
          session_id: id,
          synthetic: true,
          stages_completed: 4,
        });
        send('complete', { synthetic: true });
        return res.end();
      }
      if (req.path === '/api/xapi/event' && req.method === 'POST') {
        if (!session.deliberations.has(req.body?.session_id))
          return res.status(403).json({ error: 'Unknown synthetic deliberation' });
        return res.json({ synthetic: true, forwarded: false });
      }
      return res
        .status(403)
        .json({ error: 'External sends and production operations are disabled in role testing' });
    } catch (error) {
      if (error.name === 'ValidationError') return res.status(422).json({ error: error.message });
      next(error);
    }
  });
}

// Confidential Studio client: credentials and PKCE never enter frontend code.
import crypto from 'node:crypto';

const FLOW_TTL = 10 * 60;
const SESSION_TTL = 8 * 60 * 60;

export function studioConfig(env = process.env) {
  const origin = new URL(env.APP_URL || 'https://wwwd.skoonline.org').origin;
  return {
    origin,
    callback: env.OAUTH_CALLBACK_URL || `${origin}/`,
    gateway: (env.OAUTH_BASE_URL || 'https://oauth.skoonline.org').replace(/\/+$/, ''),
    clientId: env.PROXY_CLIENT_ID || '',
    clientSecret: env.PROXY_CLIENT_SECRET || '',
    cookieSecret: env.COOKIE_SECRET || env.GENAI_TOKEN_ENCRYPTION_KEY || '',
    secure: origin.startsWith('https:'),
  };
}

function cookieName(config, kind) {
  return `${config.secure ? '__Host-' : ''}wwwd_${kind}`;
}

function cookieValue(req, name) {
  return (req.headers.cookie || '')
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

export function seal(value, purpose, config, ttl) {
  if (config.cookieSecret.length < 32) throw new Error('Session encryption is not configured');
  const key = crypto.createHash('sha256').update(config.cookieSecret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`wwwd:${purpose}:${config.origin}`));
  const payload = JSON.stringify({ ...value, expires: Date.now() + ttl * 1000 });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

export function open(value, purpose, config) {
  try {
    if (!value || value.length > 8000 || config.cookieSecret.length < 32) return null;
    const bytes = Buffer.from(value, 'base64url');
    const key = crypto.createHash('sha256').update(config.cookieSecret).digest();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(`wwwd:${purpose}:${config.origin}`));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const decoded = JSON.parse(
      Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8'),
    );
    return decoded.expires > Date.now() ? decoded : null;
  } catch {
    return null;
  }
}

function setCookie(res, kind, value, ttl, config) {
  res.cookie(cookieName(config, kind), value, {
    httpOnly: true,
    secure: config.secure,
    sameSite: 'lax',
    path: '/',
    maxAge: ttl * 1000,
  });
}

export function sessionUser(req, config = studioConfig()) {
  return open(cookieValue(req, cookieName(config, 'session')), 'session', config)?.user || null;
}

// Each app instance retains only a bounded positive authorization cache. The
// gateway owns the opaque Studio handle and issuer/audience/subject binding.
export function createSessionVerifier({
  config = studioConfig(),
  fetchImpl = fetch,
  now = Date.now,
} = {}) {
  const cache = new Map();
  const envelope = (req) =>
    open(cookieValue(req, cookieName(config, 'session')), 'session', config);
  const keyFor = (value) => crypto.createHash('sha256').update(value).digest('hex');
  return {
    async verify(req) {
      const value = envelope(req);
      if (!value?.user?.sub || !/^[A-Za-z0-9_-]{43}$/.test(value.studio_session || '')) return null;
      const key = keyFor(value.studio_session);
      const hit = cache.get(key);
      if (hit && hit.until > now() && hit.subject === value.user.sub) return value.user;
      cache.delete(key);
      try {
        const claim = await studioRequest(
          'oauth/introspect',
          { studio_session: value.studio_session },
          config,
          fetchImpl,
        );
        if (
          claim.active !== true ||
          claim.iss !== config.gateway ||
          claim.aud !== config.clientId ||
          claim.sub !== value.user.sub ||
          !Number.isSafeInteger(claim.exp) ||
          claim.exp * 1000 <= now()
        )
          return null;
        if (cache.size >= 5000) cache.delete(cache.keys().next().value);
        cache.set(key, {
          subject: claim.sub,
          until: Math.min(now() + 60000, claim.exp * 1000, value.expires),
        });
        return value.user;
      } catch {
        return null; // Expired authorization is never extended through an outage.
      }
    },
    async revoke(req, scope = 'application') {
      if (!['application', 'studio'].includes(scope)) throw new Error('Invalid logout scope');
      const value = envelope(req);
      if (!value?.studio_session) return;
      cache.delete(keyFor(value.studio_session));
      const result = await studioRequest(
        'oauth/revoke',
        { studio_session: value.studio_session, scope },
        config,
        fetchImpl,
      );
      if (result.ok !== true) throw new Error('Studio sign-out could not be confirmed');
    },
  };
}

let defaultVerifier, verifierSignature;
export function verifySessionUser(req) {
  const config = studioConfig();
  const signature = crypto.createHash('sha256').update(JSON.stringify(config)).digest('hex');
  if (!defaultVerifier || signature !== verifierSignature) {
    defaultVerifier = createSessionVerifier({ config });
    verifierSignature = signature;
  }
  return defaultVerifier.verify(req);
}

export function safeReturnTo(value, origin) {
  if (typeof value !== 'string' || value.length > 2000 || !value.startsWith('/')) return '/';
  try {
    const decoded = decodeURIComponent(value);
    if (
      decoded.startsWith('//') ||
      [...decoded].some((c) => c.charCodeAt(0) === 92) ||
      [...decoded].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
    )
      return '/';
    const target = new URL(value, origin);
    if (target.origin !== origin || target.pathname.startsWith('/api/')) return '/';
    if (
      [...target.searchParams.keys()].some((key) =>
        /token|code|state|password|secret|ticket/i.test(key),
      )
    )
      return '/';
    if (/token|password|secret|ticket/i.test(target.hash)) return '/';
    return target.pathname + target.search + target.hash;
  } catch {
    return '/';
  }
}

export async function studioRequest(path, body, config = studioConfig(), fetchImpl = fetch) {
  if (!config.clientId || !config.clientSecret) throw new Error('Studio client is not configured');
  const result = await fetchImpl(`${config.gateway}/genai/services/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`,
    },
    body: JSON.stringify(body),
    signal: globalThis.AbortSignal.timeout(15000),
    redirect: 'error',
  });
  if (!result.ok) throw new Error(`Studio service rejected the request (${result.status})`);
  return result.json();
}

export function installStudioLogin(
  app,
  { config = studioConfig(), fetchImpl = fetch, profileAI } = {},
) {
  const verifier = createSessionVerifier({ config, fetchImpl });
  app.get('/api/auth/session', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const user = await verifier.verify(req);
    res.json({ authenticated: Boolean(user), user });
  });

  app.get('/api/auth/login', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      if (new URL(config.callback).origin !== config.origin) throw new Error('Invalid callback');
      const state = crypto.randomBytes(32).toString('base64url');
      const verifier = crypto.randomBytes(32).toString('base64url');
      const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
      // Seal before contacting the proxy: do not start a flow without an encryption key.
      const returnTo = safeReturnTo(req.query.returnTo, config.origin);
      const automatic = req.query.automatic === '1';
      const prompt = automatic
        ? 'none'
        : req.query.prompt === 'select_account'
          ? 'select_account'
          : undefined;
      const flow = seal({ state, verifier, returnTo, automatic }, 'flow', config, FLOW_TTL);
      const result = await studioRequest(
        'oauth/start',
        {
          redirect_uri: config.callback,
          state,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          ...(prompt ? { prompt } : {}),
          ...(req.query.method === 'email'
            ? { accepts_wechat_subject: true, login_method: 'email' }
            : {}),
        },
        config,
        fetchImpl,
      );
      const target = new URL(result.url);
      if (target.origin !== new URL(config.gateway).origin) throw new Error('Invalid login target');
      setCookie(res, 'flow', flow, FLOW_TTL, config);
      res.redirect(303, target.href);
    } catch {
      res.status(503).json({ error: 'Sign-in is unavailable. Please try again.' });
    }
  });

  app.get(new URL(config.callback).pathname, async (req, res, next) => {
    if (!('code' in req.query) && !('state' in req.query) && !('error' in req.query)) return next();
    res.set('Cache-Control', 'no-store');
    const flow = open(cookieValue(req, cookieName(config, 'flow')), 'flow', config);
    setCookie(res, 'flow', '', 0, config);
    if (!flow || typeof req.query.state !== 'string' || flow.state !== req.query.state) {
      return res.status(400).json({ error: 'Sign-in state is invalid or expired. Start again.' });
    }
    if (flow.mode === 'genai') {
      if (!profileAI) return res.status(503).json({ error: 'Personal AI setup is unavailable.' });
      return profileAI.complete(req, res, flow);
    }
    if (req.query.error || typeof req.query.code !== 'string') {
      if (flow.automatic && req.query.error === 'login_required') {
        const target = new URL(safeReturnTo(flow.returnTo, config.origin), config.origin);
        target.searchParams.set('login', 'anonymous');
        return res.redirect(303, target.pathname + target.search + target.hash);
      }
      return res.status(400).json({ error: 'Sign-in was not completed. Start again.' });
    }
    try {
      const result = await studioRequest(
        'oauth/token',
        { code: req.query.code, redirect_uri: config.callback, code_verifier: flow.verifier },
        config,
        fetchImpl,
      );
      const u = result.user;
      const wxKey = studioWechatKey(u);
      if (wxKey) u.email = wxKey;
      if (
        (!wxKey && u?.emailVerified !== true) ||
        typeof u.sub !== 'string' ||
        !u.sub ||
        typeof u.email !== 'string' ||
        !u.email.includes('@')
      ) {
        throw new Error('Unverified identity');
      }
      if (
        !/^[A-Za-z0-9_-]{43}$/.test(result.studio_session || '') ||
        !Number.isSafeInteger(result.studio_expires_in) ||
        result.studio_expires_in <= 0
      )
        throw new Error('Studio session authority is unavailable');
      const user = {
        sub: u.sub,
        email: u.email.toLowerCase(),
        name: typeof u.name === 'string' ? u.name : '',
        picture: '',
        provider: u.provider || 'google',
      };
      setCookie(
        res,
        'session',
        seal(
          { user, studio_session: result.studio_session },
          'session',
          config,
          Math.min(SESSION_TTL, result.studio_expires_in),
        ),
        Math.min(SESSION_TTL, result.studio_expires_in),
        config,
      );
      res.redirect(303, safeReturnTo(flow.returnTo, config.origin));
    } catch {
      res.status(401).json({ error: 'Sign-in could not be verified. Start again.' });
    }
  });

  const logout = (scope) => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.headers.origin !== config.origin)
      return res.status(403).json({ error: 'Invalid origin' });
    try {
      await verifier.revoke(req, scope);
      res.json({ ok: true });
    } catch {
      res.status(503).json({
        error: 'Signed out locally. Studio revocation could not be confirmed.',
        localSignedOut: true,
      });
    }
  };
  const clearLocal = (req, res, next) => {
    if (req.headers.origin !== config.origin)
      return res.status(403).json({ error: 'Invalid origin' });
    setCookie(res, 'session', '', 0, config);
    setCookie(res, 'flow', '', 0, config);
    next();
  };
  app.post('/api/auth/logout', clearLocal, logout('application'));
  app.post('/api/auth/logout/studio', clearLocal, logout('studio'));
  return {
    ...verifier,
    async beginAI(req, res, flow) {
      setCookie(res, 'flow', seal(flow, 'flow', config, FLOW_TTL), FLOW_TTL, config);
    },
    async loadAI(req) {
      const user = await verifier.verify(req);
      if (!user) return null;
      const binding = cookieValue(req, cookieName(config, 'session'));
      const bound = open(cookieValue(req, cookieName(config, 'session')), 'session', config);
      req.appSession = {
        key: crypto.createHash('sha256').update(binding).digest('hex'),
        record: { central: { handle: bound.studio_session } },
      };
      return { ...user, subject: user.sub };
    },
  };
}

// Only call with the server's authenticated Studio OAuth token response.
// Existing records need a case-insensitive lookup key. This reserved key
// cannot receive mail or establish mailbox ownership or a privileged role.
function studioWechatKey(user) {
  if (user?.provider !== 'wechat') {
    if (
      typeof user?.email === 'string' &&
      user.email.trim().toLowerCase().endsWith('@wechat.invalid')
    )
      throw Error('Reserved Studio identity');
    return null;
  }
  if (
    user.authenticationMethod !== 'wechat' ||
    user.appOrigin !== 'https://wwwd.skoonline.org' ||
    user.emailVerified !== false ||
    user.email != null ||
    user.id !== user.sub ||
    typeof user.sub !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(user.sub) ||
    Buffer.from(user.sub, 'base64url').toString('base64url') !== user.sub
  )
    throw Error('Invalid Studio WeChat identity');
  return (
    'wx-' + Buffer.from(user.sub, 'base64url').subarray(0, 24).toString('hex') + '@wechat.invalid'
  );
}

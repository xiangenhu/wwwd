// App-owned authorization. Never infer privileges from request bodies or legacy
// bearer user-info: only the bounded Studio authority verified by auth.js counts.
export function accessFor(req, env = process.env) {
  const authenticated = Boolean(req.gatewayUser);
  const centrallyVerified = req.studioSessionVerified === true && Boolean(req.gatewayUser?.sub);
  const administrators = new Set(
    (env.ADMIN_EMAILS || '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
  const administrator =
    centrallyVerified && administrators.has(req.gatewayUser.email.toLowerCase());
  const result = {
    authenticated,
    role: administrator ? 'administrator' : authenticated ? 'learner' : 'anonymous',
    administrator,
    centrallyVerified,
  };
  if (req.testContext) {
    result.role = req.testContext.role;
    result.administrator = result.role === 'administrator';
    result.testing = {
      id: req.testContext.id,
      role: req.testContext.role,
      expiresAt: req.testContext.expiresAt,
      actorRole: administrator ? 'administrator' : 'learner',
      storage: 'isolated ephemeral fixture',
    };
  }
  return result;
}

export function requireAdministrator(req, res, next) {
  const access = accessFor(req);
  if (!access.authenticated) return res.status(401).json({ error: 'Studio sign-in required' });
  if (!access.administrator)
    return res.status(403).json({ error: 'Administrator access required' });
  next();
}

export function installAccessRoutes(app) {
  app.get('/api/access', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(accessFor(req));
  });
  app.get('/api/admin/status', requireAdministrator, (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ app: 'wwwd', role: 'administrator', supportedRoles: ['learner', 'administrator'] });
  });
}

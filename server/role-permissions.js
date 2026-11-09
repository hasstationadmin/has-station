export function createRolePermissions({ db, policy, positions, isAdmin }) {
  db.exec("CREATE TABLE IF NOT EXISTS station_role_permissions(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL,data TEXT NOT NULL);INSERT OR IGNORE INTO station_role_permissions VALUES(1,0,'{}')");
  let saved = db.prepare('SELECT revision,data FROM station_role_permissions WHERE id=1').get();
  let overrides = JSON.parse(saved.data);
  policy.configureRoles(overrides);
  const catalog = policy.catalog.filter(item => !/^(briefing|schedule|readSign)\./.test(item.key));
  const keys = new Set(catalog.map(item => item.key));
  const snapshot = () => ({ revision: saved.revision, overrides });
  const view = () => ({ ...snapshot(), catalog, roles: positions.selectablePositions.map(role => ({ role, permissions: Object.fromEntries(catalog.map(item => [item.key, policy.defaultAllowed({ position: role }, item.key)])) })) });
  const save = db.transaction(body => {
    if (body.revision !== saved.revision) throw Object.assign(new Error('Role permissions changed. Reload before saving.'), { status: 409 });
    if (!positions.selectablePositions.includes(body.role) || !body.permissions || Array.isArray(body.permissions) || typeof body.permissions !== 'object' || Object.entries(body.permissions).some(([key, value]) => !keys.has(key) || typeof value !== 'boolean')) throw Object.assign(new Error('Choose a valid role and permissions.'), { status: 400 });
    const role = positions.normalize(body.role);
    const next = { ...overrides, [role]: { ...overrides[role], ...body.permissions } };
    const changed = db.prepare('UPDATE station_role_permissions SET revision=revision+1,data=? WHERE id=1 AND revision=?').run(JSON.stringify(next), body.revision);
    if (!changed.changes) throw Object.assign(new Error('Role permissions changed. Reload before saving.'), { status: 409 });
    saved = { revision: saved.revision + 1 }; overrides = next; policy.configureRoles(next);
    return view();
  });
  return { snapshot, save, view, register(app, authenticate) {
    app.use('/role-permissions-api', async (req, res, next) => {
      res.set('Cache-Control', 'private, no-store');
      try { const user = await authenticate(req); if (!isAdmin(user)) return res.status(403).json({ error: 'Administrator access is required to configure roles.' }); next(); }
      catch { res.status(401).json({ error: 'Sign in required.' }); }
    });
    app.get('/role-permissions-api', (req, res) => res.json(view()));
    app.post('/role-permissions-api', (req, res) => { try { res.json(save(req.body)); } catch (error) { res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to save role permissions.' }); } });
  } };
}

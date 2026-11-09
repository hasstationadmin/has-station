const fs = require('node:fs');
const { client } = require('./firebase-admin-client.cjs');
(async () => {
  const request = await client('hasstationadmin@gmail.com');
  const targetUrl = 'https://identitytoolkit.googleapis.com/v1/projects/has-station/accounts:batchGet?maxResults=1000';
  const target = await request(targetUrl);
  fs.writeFileSync('private-migration/firebase-users-target-before.json', JSON.stringify(target), { mode: 0o600 });
  const source = JSON.parse(fs.readFileSync('private-migration/firebase-users-source.json', 'utf8'));
  const sourceConfig = JSON.parse(fs.readFileSync('private-migration/china-eastern-auth-config.json', 'utf8'));
  const existing = new Map((target.users || []).map(user => [user.localId, user]));
  const emails = new Map((target.users || []).filter(user => user.email).map(user => [user.email.toLowerCase(), user.localId]));
  const users = source.users.filter(user => !existing.has(user.localId));
  for (const user of users) {
    if (emails.has(user.email?.toLowerCase())) throw new Error('An email already exists with a different UID in the destination; reconcile before importing');
  }
  if (users.length) {
    const hash = sourceConfig.signIn.hashConfig;
    const result = await request('https://identitytoolkit.googleapis.com/v1/projects/has-station/accounts:batchCreate', {
      method: 'POST',
      body: JSON.stringify({ users, hashAlgorithm: hash.algorithm, signerKey: hash.signerKey, saltSeparator: hash.saltSeparator, rounds: hash.rounds, memoryCost: hash.memoryCost }),
    });
    if (result.error?.length) throw new Error('Some account imports were rejected: ' + JSON.stringify(result.error));
  }
  const after = await request(targetUrl);
  const byId = new Map((after.users || []).map(user => [user.localId, user]));
  for (const user of source.users) {
    const saved = byId.get(user.localId);
    if (!saved || saved.email !== user.email || Boolean(saved.disabled) !== Boolean(user.disabled)) throw new Error('Imported identity verification failed');
    if (user.passwordHash && (!saved.passwordHash || !saved.salt)) throw new Error('Password hash was not preserved');
  }
  fs.writeFileSync('private-migration/firebase-users-target-after.json', JSON.stringify(after), { mode: 0o600 });
  console.log(JSON.stringify({ imported: users.length, verified: source.users.length, passwordsPreserved: source.users.filter(user => user.passwordHash).length }));
})().catch(error => { console.error(error.message); process.exitCode = 1; });

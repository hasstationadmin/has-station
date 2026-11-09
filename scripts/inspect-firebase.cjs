const fs = require('node:fs');
const { client } = require('./firebase-admin-client.cjs');
(async () => {
  for (const [project, email] of [['china-eastern', 'laxhmmu@gmail.com'], ['has-station', 'hasstationadmin@gmail.com']]) {
    const request = await client(email);
    const config = await request(`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`);
    fs.writeFileSync(`private-migration/${project}-auth-config.json`, JSON.stringify(config), { mode: 0o600 });
    console.log(JSON.stringify({ project, subtype: config.subtype, emailPassword: config.signIn?.email?.enabled, mfa: config.mfa, hashConfigKeys: Object.keys(config.hashConfig || {}), signInKeys: Object.keys(config.signIn || {}), authorizedDomains: config.authorizedDomains }));
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });

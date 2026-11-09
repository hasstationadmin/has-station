const fs = require('node:fs');
const { client } = require('./firebase-admin-client.cjs');
(async () => {
  const request = await client('hasstationadmin@gmail.com');
  const url = 'https://identitytoolkit.googleapis.com/admin/v2/projects/has-station/config';
  let config = await request(url);
  if (config.subtype !== 'IDENTITY_PLATFORM') {
    await request('https://identitytoolkit.googleapis.com/v2/projects/has-station/identityPlatform:initializeAuth', { method: 'POST', body: '{}' });
    config = await request(url);
    if (config.subtype !== 'IDENTITY_PLATFORM') throw new Error('Identity Platform upgrade is required in Firebase console');
  }
  const result = await request(url + '?updateMask=mfa', {
    method: 'PATCH',
    body: JSON.stringify({ mfa: { state: 'ENABLED', providerConfigs: [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 1 } }] } }),
  });
  fs.writeFileSync('private-migration/has-station-auth-config-after-mfa.json', JSON.stringify(result), { mode: 0o600 });
  console.log(JSON.stringify({ subtype: result.subtype, mfa: result.mfa }));
})().catch(error => { console.error(error.message); process.exitCode = 1; });

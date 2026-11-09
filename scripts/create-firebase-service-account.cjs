const fs = require('node:fs');
const { client } = require('./firebase-admin-client.cjs');
(async () => {
  const request = await client('hasstationadmin@gmail.com');
  const serviceId = 'has-station-auth';
  const email = `${serviceId}@has-station.iam.gserviceaccount.com`;
  const resource = `projects/has-station/serviceAccounts/${email}`;
  const list = await request('https://iam.googleapis.com/v1/projects/has-station/serviceAccounts');
  if (!(list.accounts || []).some(account => account.email === email)) {
    await request('https://iam.googleapis.com/v1/projects/has-station/serviceAccounts', {
      method: 'POST', body: JSON.stringify({ accountId: serviceId, serviceAccount: { displayName: 'HAS-STATION authentication user management' } }),
    });
  }
  const url = 'https://cloudresourcemanager.googleapis.com/v1/projects/has-station';
  const policy = await request(url + ':getIamPolicy', { method: 'POST', body: '{}' });
  const role = 'roles/firebaseauth.admin';
  let binding = policy.bindings.find(binding => binding.role === role && !binding.condition);
  if (!binding) policy.bindings.push(binding = { role, members: [] });
  const member = 'serviceAccount:' + email;
  if (!binding.members.includes(member)) {
    binding.members.push(member);
    await request(url + ':setIamPolicy', { method: 'POST', body: JSON.stringify({ policy }) });
  }
  const keyFile = 'private-migration/firebase-server-service-account.json';
  if (!fs.existsSync(keyFile)) {
    const result = await request(`https://iam.googleapis.com/v1/${resource}/keys`, { method: 'POST', body: JSON.stringify({ privateKeyType: 'TYPE_GOOGLE_CREDENTIALS_FILE', keyAlgorithm: 'KEY_ALG_RSA_2048' }) });
    fs.writeFileSync(keyFile, Buffer.from(result.privateKeyData, 'base64'), { mode: 0o600 });
  }
  console.log('Dedicated Firebase Authentication service account configured; private key saved outside public assets');
})().catch(error => { console.error(error.message); process.exitCode = 1; });

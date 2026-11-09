const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const directory = fs.mkdtempSync(path.resolve('private-migration/verification-'));
for (const name of ['EP.DB', 'pbb.db']) fs.copyFileSync(path.resolve('private-migration', name), path.join(directory, name), fs.constants.COPYFILE_EXCL);
const config = JSON.parse(fs.readFileSync('private-migration/firebase-web-config.json', 'utf8')).result.sdkConfig;
fs.writeFileSync(path.join(directory, 'firebase-web.json'), JSON.stringify(config), { flag: 'wx', mode: 0o600 });
const child = spawn(process.execPath, ['server/station.js'], {
  stdio: 'inherit',
  env: { ...process.env, HOST: '127.0.0.1', PORT: '3100', HAS_DATA_DIR: directory, FIREBASE_PROJECT_ID: 'has-station', PUBLIC_ORIGIN: 'https://has-station.com', GOOGLE_APPLICATION_CREDENTIALS: path.resolve('private-migration/firebase-server-service-account.json'), MFA_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64') },
});
console.log('Independent verification server starting at http://127.0.0.1:3100/has-login.html');
child.on('exit', code => { process.exitCode = code || 0; });

const fs = require('node:fs');
const Database = require('better-sqlite3');
const list = JSON.parse(fs.readFileSync('private-migration/firebase-users-user-adjusted.json', 'utf8'));
const account = list.users.find(user => user.email?.toLowerCase() === 'lake.xia@hallmark-aviation.com');
if (!account) throw new Error('Transferred owner account not found');
fs.writeFileSync('private-migration/transferred-owner.json', JSON.stringify({ uid: account.localId, email: account.email, originalLogin: 'lake@mu.com' }), { mode: 0o600 });
console.log('Confirmed administrator mapping prepared for the destination server');

// Sets a login password for one account. The administrator types the password; it is never echoed,
// stored or logged. Usage (from /var/www/has-station):
//   node --env-file=/etc/has-station/app.env scripts/set-login-password.mjs someone@example.com
import path from 'node:path';import fs from 'node:fs';import readline from 'node:readline';
import {initializeApp,applicationDefault} from 'firebase-admin/app';import {getAuth} from 'firebase-admin/auth';
const email=process.argv[2];if(!email){console.error('Usage: set-login-password.mjs <email>');process.exit(1);}
if(!process.stdin.isTTY){console.error('Run this in an interactive terminal (ssh -t).');process.exit(1);}
const data=process.env.HAS_DATA_DIR||'/var/www/has-station/data';
const config=JSON.parse(fs.readFileSync(process.env.FIREBASE_WEB_CONFIG_PATH||path.join(data,'firebase-web.json'),'utf8'));
initializeApp({projectId:config.projectId,credential:applicationDefault()});
const ask=question=>new Promise(resolve=>{
 const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:true});
 rl._writeToOutput=text=>{if(text.startsWith(question))process.stdout.write(question);};
 rl.question(question,answer=>{rl.close();process.stdout.write('\n');resolve(answer);});
});
const auth=getAuth(),user=await auth.getUserByEmail(email);
const first=await ask('New password for '+user.email+': '),second=await ask('Type it again: ');
if(first!==second){console.error('Passwords do not match. Nothing was changed.');process.exit(1);}
if(first.length<6){console.error('Use at least 6 characters. Nothing was changed.');process.exit(1);}
await auth.updateUser(user.uid,{password:first,emailVerified:true});
console.log('Password set for '+user.email+'.');

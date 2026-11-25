import test from 'node:test';
import assert from 'node:assert/strict';
import {createPasskeyStore} from '../server/passkey-store.js';
test('employee account deletion removes credentials, sessions, recovery and enrollment without affecting other users',()=>{
 const store=createPasskeyStore({filename:':memory:',origin:'https://has-station.com'}),db=store.db;
 try{
 for(const uid of ['target','other']){
 db.prepare('INSERT INTO passkey_accounts VALUES(?,?,?)').run(uid,1,0);
 db.prepare('INSERT INTO passkey_credentials(id,uid,public_key,counter,transports,name,created) VALUES(?,?,?,?,?,?,?)').run(uid+'-credential',uid,Buffer.from('key'),0,'[]','Key',1);
 db.prepare('INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires) VALUES(?,?,?,?,?,?)').run(uid+'-session',uid,1,'full',1,9999999999999);
 db.prepare('INSERT INTO passkey_challenges VALUES(?,?,?,?,?,?,?,?)').run(uid+'-challenge',uid,1,'flow','register','challenge',9999999999999,1);
 db.prepare('INSERT INTO passkey_recovery VALUES(?,?)').run(uid,'code');
 db.prepare('INSERT INTO passkey_enrollment_grants VALUES(?,?,?,?)').run(uid,'owner','Enrollment',9999999999999);
 }
 store.deleteAccount('target','owner');
 for(const table of ['passkey_credentials','passkey_sessions','passkey_challenges','passkey_recovery','passkey_enrollment_grants','passkey_accounts']){assert.equal(db.prepare('SELECT COUNT(*) n FROM '+table+' WHERE uid=?').get('target').n,0);assert.equal(db.prepare('SELECT COUNT(*) n FROM '+table+' WHERE uid=?').get('other').n,1);}
 assert(db.prepare("SELECT 1 FROM passkey_audit WHERE uid='target' AND action='employee_account_deleted'").get());
 assert.equal(db.prepare("SELECT COUNT(*) n FROM passkey_security_mail WHERE uid='target'").get().n,0);
 store.deleteAccount('target','owner');
 }finally{db.close();}
});

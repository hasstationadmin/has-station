import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasskeyStore } from '../server/passkey-store.js';
import { createSecurityMailer } from '../server/security-mail.js';
test('security notification failures persist for retry and only verified addresses receive messages', async t => {
  let now=Date.now(),verified=false;const sent=[];
  const store=createPasskeyStore({filename:':memory:',origin:'https://has-station.com',now:()=>now});t.after(()=>store.close());
  store.authorizeEnrollment('employee','hr-operator','Verified employee identity; ticket MAIL-001');
  const mailer=createSecurityMailer({store,now:()=>now,intervalMs:0,resolveRecipient:async()=>({email:'employee@example.com',emailVerified:verified}),send:async message=>{sent.push(message);return 'gmail-message-id';}});
  await mailer.flush();assert.equal(sent.length,0);
  assert.equal(store.db.prepare('SELECT status FROM passkey_security_mail').get().status,'retry');
  verified=true;now+=31000;await mailer.flush();
  assert.equal(sent.length,1);assert.equal(sent[0].to,'employee@example.com');
  assert.match(sent[0].text,/enrollment_authorized/);
  assert.equal(store.db.prepare('SELECT message_id FROM passkey_security_mail').get().message_id,'gmail-message-id');
  await mailer.flush();assert.equal(sent.length,1);
});

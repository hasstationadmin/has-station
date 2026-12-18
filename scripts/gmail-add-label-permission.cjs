#!/usr/bin/env node
// Re-authorizes the HAS-Station Gmail token (admin@has-station.com) so the MVT import can label mail.
// It keeps every scope the current token already has and adds gmail.modify.
//   1) node scripts/gmail-add-label-permission.cjs            -> prints current scopes and a sign-in link
//   2) sign in as admin@has-station.com, approve, copy the `code` from the page you land on
//   3) node scripts/gmail-add-label-permission.cjs <code>     -> backs up the config and saves the new token
// Restart has-station afterwards so every job uses the new token.
const fs=require('node:fs');
const {google}=require(require.resolve('googleapis',{paths:[process.cwd(),__dirname+'/..',__dirname+'/../migration-runtime/has']}));
const file=process.env.HAS_PBB_GMAIL_CONFIG||'/etc/has-station/pbb-gmail-oauth.json';
const ADD=['https://www.googleapis.com/auth/gmail.modify'];
(async()=>{
 const config=JSON.parse(fs.readFileSync(file,'utf8'));
 const auth=new google.auth.OAuth2(config.clientId,config.clientSecret,config.redirectUri);
 const code=process.argv[2];
 if(!code){
  auth.setCredentials({refresh_token:config.refreshToken});
  let current=[];
  try{const {token}=await auth.getAccessToken();current=(await auth.getTokenInfo(token)).scopes||[];}catch(e){console.error('Could not read current scopes:',e.message);process.exit(1);}
  console.log('Current scopes:\n  '+current.join('\n  '));
  if(ADD.every(s=>current.includes(s))){console.log('\nThe token can already label mail. Nothing to do.');return;}
  const scopes=[...new Set([...current,...ADD])];
  fs.writeFileSync(file+'.pending-scopes',JSON.stringify(scopes));
  console.log('\nOpen this link, sign in as admin@has-station.com and approve:\n\n'+auth.generateAuthUrl({access_type:'offline',prompt:'consent',scope:scopes,login_hint:'admin@has-station.com'}));
  console.log('\nThen run this script again with the code from the page you land on.');
  return;
 }
 const {tokens}=await auth.getToken(code);
 if(!tokens.refresh_token)throw Error('Google returned no refresh token. Run step 1 again (the link forces a new consent).');
 auth.setCredentials(tokens);const info=await auth.getTokenInfo(tokens.access_token);
 const profile=await google.gmail({version:'v1',auth}).users.getProfile({userId:'me'});
 if(String(profile.data.emailAddress||'').toLowerCase()!=='admin@has-station.com')throw Error('Signed in as '+profile.data.emailAddress+', not admin@has-station.com. Nothing was saved.');
 const backup=file+'.bak-'+new Date().toISOString().replace(/[:.]/g,'-');
 fs.copyFileSync(file,backup);fs.chmodSync(backup,0o600);
 fs.writeFileSync(file,JSON.stringify({...config,refreshToken:tokens.refresh_token},null,2),{mode:0o600});
 try{fs.unlinkSync(file+'.pending-scopes');}catch{}
 console.log('Saved. Scopes now:\n  '+(info.scopes||[]).join('\n  ')+'\nBackup of the old config: '+backup+'\nRestart has-station.');
})().catch(e=>{console.error(e.message);process.exit(1);});

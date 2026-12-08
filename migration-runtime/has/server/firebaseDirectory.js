const listeners=new Set();
// Raw credential presence is separate from employee setup of managed accounts.
const passwordWasSet=user=>user.providerUserInfo?.some(provider=>provider.providerId==='password')===true&&Number(user.passwordUpdatedAt)>0;
const passwordSetupComplete=user=>passwordWasSet(user)&&Number(user.passwordUpdatedAt)>Number(user.createdAt||0);
function subscribeDirectoryChanges(listener){listeners.add(listener);return()=>listeners.delete(listener);}
function publish(uid,user){for(const listener of listeners)try{listener({uid,user});}catch(error){console.error('Admin directory update failed:',error.message);}return user;}
function createFirebaseDirectory(){
 const auth=()=>require('firebase-admin/auth').getAuth();
 const view=u=>({uid:u.uid,email:u.email||'',displayName:u.displayName||'',createdAt:u.metadata?.creationTime||null,disabled:!!u.disabled,lastSignInTime:u.metadata?.lastSignInTime||null,emailVerified:!!u.emailVerified,providers:(u.providerData||[]).map(p=>p.providerId)});
 const changed=u=>publish(u.uid,view(u));
 return {
  async passwordStateDetails(ids){
   const options=auth().app.options,project=options.projectId;
   if(!project||!options.credential)throw Error('Password setup status is unavailable.');
   const token=await options.credential.getAccessToken(),states=new Map();let pageToken;
   do{
    const url=new URL('https://identitytoolkit.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/accounts:'+(ids?'lookup':'batchGet'));
    url.searchParams.set('fields','users(localId,createdAt,passwordUpdatedAt,providerUserInfo(providerId))'+(ids?'':',nextPageToken'));
    if(!ids){url.searchParams.set('maxResults','1000');if(pageToken)url.searchParams.set('nextPageToken',pageToken);}
    const response=await fetch(url,{method:ids?'POST':'GET',headers:{Authorization:'Bearer '+token.access_token,...(ids?{'Content-Type':'application/json'}:{})},...(ids?{body:JSON.stringify({localId:ids})}:{}),signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Password setup status is temporarily unavailable.');
    const result=await response.json();for(const user of result.users||[])states.set(user.localId,{passwordSet:passwordWasSet(user),passwordSetupComplete:passwordSetupComplete(user),passwordUpdatedAt:Number(user.passwordUpdatedAt)||0});pageToken=result.nextPageToken;
   }while(!ids&&pageToken);
   return states;
  },
  async passwordStates(ids){return new Map([...await this.passwordStateDetails(ids)].map(([uid,state])=>[uid,state.passwordSet]));},
  async create({uid,email,displayName,disabled=true}){return changed(await auth().createUser({uid,email,displayName,emailVerified:false,disabled}));},
  async list(){let page,rows=[];do{page=await auth().listUsers(1000,page?.pageToken);rows.push(...page.users.map(view));}while(page.pageToken);return rows;},
  async get(uid){try{return view(await auth().getUser(uid));}catch(e){if(e.code==='auth/user-not-found')return null;throw e;}},
  async remove(uid){try{await auth().deleteUser(uid);}catch(error){if(error.code!=='auth/user-not-found')throw error;}publish(uid,null);},
  async getByEmail(email){try{return view(await auth().getUserByEmail(email));}catch(e){if(e.code==='auth/user-not-found')return null;throw e;}},
  async passwordResetLink(email,settings){return require('./passwordSetupLink').passwordSetupLink(await auth().generatePasswordResetLink(email,settings),settings?.url?new URL(settings.url).origin:undefined);},
  async verificationLink(email,settings){return auth().generateEmailVerificationLink(email,settings);},
  // Single Login: the server owner sets the employee password directly.
  async setPassword(uid,password){return changed(await auth().updateUser(uid,{password}));},
  async passwordUpdatedAt(uid){return (await this.passwordStateDetails([uid])).get(uid)?.passwordUpdatedAt||0;},
  async setEmailVerified(uid){return changed(await auth().updateUser(uid,{emailVerified:true}));},async setEmail(uid,email){return changed(await auth().updateUser(uid,{email}));},
  async setDisabled(uid,disabled){try{const updated=await auth().updateUser(uid,{disabled});changed(updated);await auth().revokeRefreshTokens(uid);}catch(error){if(error.code!=='auth/user-not-found')throw error;publish(uid,null);}}
 };
}
module.exports={createFirebaseDirectory,subscribeDirectoryChanges,passwordWasSet,passwordSetupComplete};

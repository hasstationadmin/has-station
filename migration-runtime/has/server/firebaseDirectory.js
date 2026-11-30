const listeners=new Set();
function subscribeDirectoryChanges(listener){listeners.add(listener);return()=>listeners.delete(listener);}
function publish(uid,user){for(const listener of listeners)try{listener({uid,user});}catch(error){console.error('Admin directory update failed:',error.message);}return user;}
function createFirebaseDirectory(){
 const auth=()=>require('firebase-admin/auth').getAuth();
 const view=u=>({uid:u.uid,email:u.email||'',displayName:u.displayName||'',createdAt:u.metadata?.creationTime||null,disabled:!!u.disabled,lastSignInTime:u.metadata?.lastSignInTime||null,emailVerified:!!u.emailVerified,providers:(u.providerData||[]).map(p=>p.providerId)});
 const changed=u=>publish(u.uid,view(u));
 return {
  async create({uid,email,password,displayName,disabled=true}){return changed(await auth().createUser({uid,email,password,displayName,emailVerified:false,disabled}));},
  async list(){let page,rows=[];do{page=await auth().listUsers(1000,page?.pageToken);rows.push(...page.users.map(view));}while(page.pageToken);return rows;},
  async get(uid){try{return view(await auth().getUser(uid));}catch(e){if(e.code==='auth/user-not-found')return null;throw e;}},
  async remove(uid){try{await auth().deleteUser(uid);}catch(error){if(error.code!=='auth/user-not-found')throw error;}publish(uid,null);},
  async getByEmail(email){try{return view(await auth().getUserByEmail(email));}catch(e){if(e.code==='auth/user-not-found')return null;throw e;}},
  async passwordResetLink(email,settings){return auth().generatePasswordResetLink(email,settings);},
  async verificationLink(email,settings){return auth().generateEmailVerificationLink(email,settings);},
  async setEmail(uid,email){return changed(await auth().updateUser(uid,{email}));},
  async setDisabled(uid,disabled){try{const updated=await auth().updateUser(uid,{disabled});changed(updated);await auth().revokeRefreshTokens(uid);}catch(error){if(error.code!=='auth/user-not-found')throw error;publish(uid,null);}}
 };
}
module.exports={createFirebaseDirectory,subscribeDirectoryChanges};

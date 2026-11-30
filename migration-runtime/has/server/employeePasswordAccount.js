// Email-only accounts created by this application are pending employee password setup.
function isEmployeePasswordAccount(user,db){
 if(!user)return false;
 const providers=user.providerData?.map(value=>value.providerId)||user.providers||[];
 if(providers.length)return providers.every(value=>value==='password');
 if(!user.uid||!db||!db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_account_creation'").get()||!db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_accounts'").get())return false;
 return !!db.prepare("SELECT 1 FROM employee_account_creation c JOIN employee_accounts a ON a.uid=c.uid AND a.employee_id=c.employee_id WHERE c.uid=? AND c.status='complete'").get(user.uid);
}
module.exports={isEmployeePasswordAccount};

const fs=require('node:fs');
const {google}=require('googleapis');
const sender='hasstationadmin@gmail.com';
function getClient(){
 const file=process.env.HAS_PBB_GMAIL_CONFIG||'/etc/has-station/pbb-gmail-oauth.json';
 if(!fs.existsSync(file))throw Error('PBB Gmail authorization is not configured.');
 const config=JSON.parse(fs.readFileSync(file,'utf8'));
 if(!config.clientId||!config.clientSecret||!config.refreshToken)throw Error('PBB Gmail authorization is incomplete.');
 const auth=new google.auth.OAuth2(config.clientId,config.clientSecret,config.redirectUri);
 auth.setCredentials({refresh_token:config.refreshToken});
 return {gmail:google.gmail({version:'v1',auth}),userId:'me',sender};
}
module.exports={getClient,sender};

function passwordSetupLink(link,origin='https://has-station.com'){
 const url=new URL(link),code=url.searchParams.get('oobCode');
 if(!code||url.searchParams.get('mode')!=='resetPassword')throw Error('Invalid password setup link.');
 return origin+'/reset-password.html#'+new URLSearchParams({oobCode:code}).toString();
}
module.exports={passwordSetupLink};

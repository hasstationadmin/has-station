function accountSetupLink(verificationLink,passwordSetupLink,origin='https://has-station.com'){
 return origin+'/verify-email.html#'+new URLSearchParams({verification:verificationLink,setup:passwordSetupLink}).toString();
}
module.exports={accountSetupLink};

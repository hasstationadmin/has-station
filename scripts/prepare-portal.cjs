const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve('migration-runtime');
const pub = path.join(root, 'has/public');
fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ type: 'commonjs', private: true }));
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
// The owner explicitly transferred the Lake administrator identity to this mailbox.
for (const file of [...walk(path.join(root, 'has/server')), ...walk(pub)].filter(file => file.endsWith('.js'))) {
  let text = fs.readFileSync(file, 'utf8');
  text = text.replace(/\/has\/assets\/mufc-app-icon-v3-(?:180|192|512)\.png/g, '/assets/has-station-logo-v1.png');
  if (!text.includes('lake.xia@hallmark-aviation.com') && text.includes("'lake@mu.com'")) {
    text = text.replaceAll("'lake@mu.com'", "'lake@mu.com','lake.xia@hallmark-aviation.com'");
    fs.writeFileSync(file, text);
  }
}
for (const file of walk(pub).filter(file => /\.(?:js|html|css|webmanifest)$/.test(file))) {
  let text = fs.readFileSync(file, 'utf8');
  text = text.replaceAll('https://api.mufcapp.net', 'https://has-station.com').replaceAll('https://www.mufcapp.net', 'https://has-station.com').replaceAll('https://mufcapp.net', 'https://has-station.com');
  text = text.replaceAll('/assets/hallmark-company-login.jpg', '/assets/home-hallmark-transparent-v1.png')
    .replaceAll('/assets/has-station-logo-transparent-v2.png', '/assets/home-hallmark-transparent-v1.png')
    .replaceAll('/assets/has-station-logo-v1.png', '/assets/home-hallmark-transparent-v1.png');
  fs.writeFileSync(file, text);
}
let login = fs.readFileSync(path.join(pub, 'has-login.html'), 'utf8');
login = login.replace(/<title>[^<]*<\/title>/, '<title>HAS-Station Sign in</title>');
login = login.replace(/<meta\b[^>]*(?:property="og:(?:title|site_name|image|url|type)"|name="twitter:title")[^>]*>/g, '');
login = login.replace('</head>', '<meta property="og:title" content="HAS-Station Sign in"><meta property="og:site_name" content="HAS-Station"><meta property="og:type" content="website"><meta property="og:url" content="https://has-station.com/has-login.html"><meta property="og:image" content="https://has-station.com/assets/station-icons/has-station-transparent-v2-512.png"><meta name="twitter:title" content="HAS-Station Sign in"></head>');
login = login.replace(/<link[^>]*href="\/station-assets\/login\.css(?:\?[^" ]*)?"[^>]*>/g, '').replace(/<script[^>]*src="\/station-assets\/login\.js(?:\?[^" ]*)?"[^>]*><\/script>/g, '');
login = login.replace(/<script[^>]*src="(?:https:\/\/www\.gstatic\.com\/firebasejs\/[^" ]+|\/__\/firebase\/init\.js|\/has-login\.js[^" ]*)"[^>]*><\/script>/g, '');
login = login.replace('</head>', '<link rel="stylesheet" href="/station-assets/login.css?v=20261130-verify-password-v1"><script type="module" src="/station-assets/login.js?v=20261130-verify-password-v1"></script></head>');
fs.writeFileSync(path.join(pub, 'has-login.html'), login);
fs.writeFileSync(path.join(pub, 'has-network.js'), 'window.MU_API_BASE=location.origin;\n');
fs.writeFileSync(path.join(pub, 'station-runtime.js'), `(() => {
window.MU_API_BASE=location.origin;
const baseFetch=window.fetch.bind(window);let redirecting=false;
window.fetch=async(input,options)=>{const response=await baseFetch(input,options);try{const url=new URL(typeof input==='string'?input:input.url,location.href);if(response.status===401&&url.origin===location.origin&&/\\/[a-z-]+-api(?:\\/|$)/.test(url.pathname)&&!url.pathname.startsWith('/auth-api')&&!redirecting){redirecting=true;location.replace('/has-login.html?reauth=1&next='+encodeURIComponent(location.pathname+location.search));}}catch{}return response;};
function clean(){document.querySelectorAll('a[href]').forEach(a=>{if(a.matches('header a.home-brand,header a.profile-brand,header a.has-brand,header a.flight-brand,header a.brand')){a.setAttribute('href','/home');a.hidden=false;return;}if(/^\\/(?:briefing|schedule|read-sign|flights)(?:[.\\/?#]|$)/i.test(a.getAttribute('href')||''))a.remove();});}
document.addEventListener('DOMContentLoaded',()=>{clean();new MutationObserver(clean).observe(document.body,{childList:true,subtree:true});});
})();`);
fs.appendFileSync(path.join(pub, 'station-runtime.js'), "\ndocument.addEventListener('DOMContentLoaded',()=>{const css=document.createElement('link');css.rel='stylesheet';css.href='/mobile-navigation.css?v=20261109-global-v1';document.head.append(css);const script=document.createElement('script');script.src='/mobile-navigation.js?v=20261109-global-v1';document.head.append(script);});\n");
fs.appendFileSync(path.join(pub, 'station-runtime.js'), "\n(() => {const script=document.createElement('script');script.src='/session-activity.js?v=20261130-verify-password-v1';script.dataset.hasSessionPolicy='1';document.head.append(script);})();\n");
for (const file of walk(pub).filter(file => file.endsWith('.html') && !file.endsWith('has-login.html'))) {
  let text = fs.readFileSync(file, 'utf8');
  if (!text.includes('/station-runtime.js')) text = text.replace(/<head>/i, '<head><script src="/station-runtime.js"></script><style>[data-briefing-nav],[data-schedule-nav],a[href="/read-sign"],a[href="/briefing"],a[href="/schedule"]{display:none!important}</style>');
  if (!text.includes('#has-briefing-button,#home-tab-sign')) text = text.replace('[data-briefing-nav],[data-schedule-nav]', '#has-briefing-button,#home-tab-sign,#home-sign-panel,[data-briefing-nav],[data-schedule-nav]');
  fs.writeFileSync(file, text);
}
// Retain Firebase user management through the new project's dedicated identity.
fs.writeFileSync(path.join(root, 'has/server/firebaseDirectory.js'), `function createFirebaseDirectory(){const auth=()=>require('firebase-admin/auth').getAuth();const view=u=>({uid:u.uid,email:u.email||'',displayName:u.displayName||'',createdAt:u.metadata?.creationTime||null,disabled:!!u.disabled,providers:u.providerData.map(p=>p.providerId)});return {async list(){let page,rows=[];do{page=await auth().listUsers(1000,page?.pageToken);rows.push(...page.users.map(view));}while(page.pageToken);return rows;},async get(uid){try{return view(await auth().getUser(uid));}catch(e){if(e.code==='auth/user-not-found')return null;throw e;}},async getByEmail(email){try{return view(await auth().getUserByEmail(email));}catch(e){if(e.code==='auth/user-not-found')return null;throw e;}},async setEmail(uid,email){return view(await auth().updateUser(uid,{email}));},async setDisabled(uid,disabled){await auth().updateUser(uid,{disabled});await auth().revokeRefreshTokens(uid);}};}module.exports={createFirebaseDirectory};`);
const accountFile = path.join(pub, 'flight-account.js');
let accountCode = fs.readFileSync(accountFile, 'utf8');
accountCode = accountCode.replace("link.setAttribute('href','/flights.html');link.setAttribute('aria-label','Open Flights')", "link.setAttribute('href','/home');link.setAttribute('aria-label','Open Home')")
  .replace("pbbAccountLink.href=scope?.station==='LAX'&&scope?.account==='MU'?'/flights.html':'/home'", "pbbAccountLink.href='/home'")
  .replace("pbbAccountLink.setAttribute('aria-label',scope?.station==='LAX'&&scope?.account==='MU'?'Open Flights':'Open Home')", "pbbAccountLink.setAttribute('aria-label','Open Home')");
fs.writeFileSync(accountFile, accountCode);
// Employee IDs were retired in MUFC. Requests rely on the retained employee UUID.
const uniformPath = path.join(root, 'has/server/uniformRequests.js');
let uniform = fs.readFileSync(uniformPath, 'utf8');
uniform = uniform.replace('!e.name||!e.eid||!e.phone', '!e.name||!e.phone').replace('full name, employee ID and phone number', 'full name and phone number');
fs.writeFileSync(uniformPath, uniform);
for (const [file, patterns] of [
  [uniformPath, [
    ['async function notifyPending(id){', 'async function notifyPending(id){if(process.env.HAS_EXTERNAL_NOTIFICATIONS!==\'enabled\')return;'],
    ['async function deliver(id){', 'async function deliver(id){if(process.env.HAS_EXTERNAL_NOTIFICATIONS!==\'enabled\')return;'],
  ]],
  [path.join(root, 'has/server/hasPbbProblemMail.js'), [
    ['async function tick(){', 'async function tick(){if(process.env.HAS_EXTERNAL_NOTIFICATIONS!==\'enabled\')return;'],
  ]],
]) {
  let text = fs.readFileSync(file, 'utf8');
  for (const [from, to] of patterns) if (!text.includes(to)) text = text.replace(from, to);
  fs.writeFileSync(file, text);
}
const attendancePath = path.join(root, 'attendanceRequests.js');
let attendance = fs.readFileSync(attendancePath, 'utf8');
if (!attendance.includes('notificationDisabled: true')) {
  attendance = attendance.replace('    let notificationPending = true;', `    if(process.env.HAS_EXTERNAL_NOTIFICATIONS!=='enabled')return res.status(saved.duplicate?200:201).json({record:saved.record,notificationPending:false,notificationDisabled:true});\n    let notificationPending = true;`);
  attendance = attendance.replace('if(!sqliteStorage)require(', "if(!sqliteStorage&&process.env.HAS_EMPLOYEE_SCHEDULE==='enabled')require(");
  attendance = attendance.replace('    if (retrying) return; retrying = true;', "    if(process.env.HAS_EXTERNAL_NOTIFICATIONS!=='enabled')return;\n    if (retrying) return; retrying = true;");
  fs.writeFileSync(attendancePath, attendance);
}
const requestPath = path.join(pub, 'request.js');
let request = fs.readFileSync(requestPath, 'utf8');
if (!request.includes('data.notificationDisabled?')) request = request.replace('data.notificationPending?', "data.notificationDisabled?'Request saved. Email and Discord notifications are not enabled on this site.':data.notificationPending?");
fs.writeFileSync(requestPath, request);
const manifestPath = path.join(pub, 'push-manifest.webmanifest');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
Object.assign(manifest, { name: 'HAS-STATION', short_name: 'HAS', start_url: '/has-login.html', id: '/home', icons: [{ src: '/assets/has-station-logo-v1.png', sizes: 'any', type: 'image/png', purpose: 'any' }] });
fs.writeFileSync(manifestPath, JSON.stringify(manifest));
require('./simplify-employee-profiles.cjs');
console.log('Existing HAS portal prepared for standalone hosting');

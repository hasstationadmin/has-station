const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve('migration-runtime/has');
const edit = (name, change) => { const file = path.join(root, name); fs.writeFileSync(file, change(fs.readFileSync(file, 'utf8'))); };
edit('public/employee-account-groups.js', text => text.replace(/ const catalog=\[[\s\S]*?\n \];/, match => {
  const rows = JSON.parse(match.slice(match.indexOf('['), match.lastIndexOf(']') + 1));
  return ' const catalog=' + JSON.stringify(rows.filter(row => ['LAX', 'HQ'].includes(row.station))) + ';';
}));
edit('public/hr.html', text => {
  if (text.includes('name="email"')) return text;
  text = text.replace('for="org-person-name">Full name', 'for="org-person-name">Name')
    .replace('<label>Preferred name<input name="nickname" maxlength="60"></label>', '<label>Nickname<input name="nickname" maxlength="60"></label><label>Email<input name="email" type="email" maxlength="254"></label>');
  const labels = [];
  for (const name of ['position', 'reportingScope', 'reportsTo', 'scope', 'secondScope', 'thirdScope']) {
    const pattern = new RegExp('<label>[^<]*<select name="' + name + '"[^>]*>[\\s\\S]*?<\\/select><\\/label>');
    const match = text.match(pattern);
    if (!match) throw new Error('Employee management field not found: ' + name);
    labels.push(match[0]); text = text.replace(match[0], '');
  }
  return text.replace('<div id="person-reports"', '<details class="hr-management-settings"><summary>Management settings</summary><div class="hr-person-fields">' + labels.join('') + '</div></details><div id="person-reports"');
});
edit('public/hr.js', text => {
  if (text.includes("['name','nickname','email','companyEmail']")) return text;
  return text.replaceAll("['name','nickname','companyEmail']", "['name','nickname','email','companyEmail']")
    .replaceAll("['nickname','companyEmail'", "['nickname','email','companyEmail'")
    .replace("['name','nickname','position','companyEmail','reportsTo']", "['name','nickname','email','position','companyEmail','reportsTo']");
});
edit('server/employeeOrganization.js', text => text
  .replaceAll('name,nickname,position', 'name,nickname,email,position')
  .replace("const allowed=['name','nickname','position'", "const allowed=['name','nickname','email','position'"));
edit('server/employeeProfiles.js', text => text.replace("email:row.email||'',avatar:", "email:row.email||'',companyEmail:row.companyEmail||'',avatar:"));
edit('public/profile.html', text => {
  if (text.includes('id="personal-email"')) return text;
  text = text.replace('<label>FULL NAME<input id="full-name" readonly></label>', '<label>NAME<input id="full-name" readonly></label>');
  text = text.replace('<label>NICKNAME<input id="nickname" maxlength="60" autocomplete="nickname"></label>', '<label>NICKNAME<input id="nickname" maxlength="60" autocomplete="nickname"></label><label>EMAIL<input id="personal-email" type="email" maxlength="254"></label><label>HAS EMAIL<input id="has-company-email" type="email" readonly></label>');
  return text.replace('<form id="profile-form">', '<style>#profile-form label:has(#station),#profile-form label:has(#account),#profile-form label:has(#pbbId),#profile-form label:has(#pbbExpiry),#profile-form label:has(#pbbMscId),#profile-form label:has(#pbbMscExpiry){display:none!important}.hr-management-settings{margin:16px 0}.hr-management-settings>summary{cursor:pointer;padding:10px 0}</style><form id="profile-form">');
});
edit('public/profile.js', text => {
  if (text.includes("field('personal-email').value")) return text;
  return text.replace("field('full-name').value=p.name;field('nickname').value=p.nickname;", "field('full-name').value=p.name;field('nickname').value=p.nickname;field('personal-email').value=p.email||'';field('has-company-email').value=p.companyEmail||'';")
    .replace("nickname:field('nickname').value}", "nickname:field('nickname').value,email:field('personal-email').value.trim()}");
});
edit('public/hr.html', text => text.replace('Use role defaults or set an exception for this employee. Station, account and approval responsibilities still apply.', 'Permissions are managed by Role. Station, account and approval responsibilities still apply.').replace(/<\/head>/, text.includes('/role-permissions.js')?'</head>':'<script defer src="/role-permissions.js"></script></head>'));
edit('public/hr.js', text => text.replace("canChange=editable&&!row.isServerOwner&&(role().mode==='admin'||policy.allowed(actor,item.key))", 'canChange=false'));
console.log('Employee information fields and station catalogue simplified');

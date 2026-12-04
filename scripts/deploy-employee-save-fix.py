# Applies the employee-save fix to the live server in place: no reload prompt and no passkey re-check
# for employee edits and permission changes. Usage on the server: python3 deploy-employee-save-fix.py
import os,re,sys,shutil,subprocess,time
APP=sys.argv[1] if len(sys.argv)>1 else '/var/www/has-station'
NEW_POLICY='''// Employee administration (profiles, accounts, reporting lines, deletions) and permission
// changes use the normal signed-in session; each API still checks the editor's role and scope.
// A recent passkey is only required for changes to sign-in security itself.
export function sensitiveOperation(path, method) {
  return !['GET','HEAD','OPTIONS'].includes(method) && (
    /^\\/(?:employee-security|employee-preview)-api(?:\\/|$)/.test(path)
    || /^\\/employee-admin-api\\/organization\\/passkey-authorization(?:\\/|$)/.test(path)
    || /^\\/account-recovery-api(?:\\/|$)/.test(path)
    || /^\\/profile-api(?:$|\\/(?:link|register)$)/.test(path));
}
'''
API_OLD="async function api(options,suffix=''){const token=await user.getIdToken();const response=await fetch((window.MU_API_BASE||'https://has-station.com').replace(/\\/$/,'')+(organizationOnly?'/organization-api':'/employee-admin-api/organization')+suffix,{cache:'no-store',...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});const result=await response.json();if(!response.ok)throw Error(result.error||'Organization unavailable.');return result;}"
API_NEW="async function api(options,suffix=''){const send=async(sendOptions,path)=>{const token=await user.getIdToken();const response=await fetch((window.MU_API_BASE||'https://has-station.com').replace(/\\/$/,'')+(organizationOnly?'/organization-api':'/employee-admin-api/organization')+path,{cache:'no-store',...sendOptions,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});return {response,result:await response.json()};};let {response,result}=await send(options,suffix);/* If someone else saved in the meantime, pick up the latest version automatically and send the edit once more. */if(response.status===409&&options?.method==='POST'&&typeof options.body==='string'){const body=JSON.parse(options.body);if(Object.hasOwn(body,'revision')){const latest=await send(undefined,'?summary=1');if(latest.response.ok&&latest.result.revision!==body.revision){body.revision=latest.result.revision;({response,result}=await send({...options,body:JSON.stringify(body)},suffix));}}}if(!response.ok)throw Error(result.error||'Organization unavailable.');return result;}"
SAVE_OLD="data=await api({method:'POST',body:JSON.stringify({id:row.id,revision:data.revision,changes})});"
SAVE_NEW="{const scopeValue=value=>(value||[]).map(scope=>({station:scope.station,account:scope.account})),same=(field,value)=>field==='username'?false:JSON.stringify(field==='additionalAccounts'?scopeValue(value):value??'')===JSON.stringify(field==='additionalAccounts'?scopeValue(row[field]):row[field]??''),sent=Object.fromEntries(Object.entries(changes).filter(([field,value])=>!same(field,value)));if(['station','account','stationOnly'].some(field=>Object.hasOwn(sent,field)))for(const field of ['station','account','stationOnly','workspaceStations','additionalAccounts'])if(Object.hasOwn(changes,field))sent[field]=changes[field];data=await api({method:'POST',body:JSON.stringify({id:row.id,revision:data.revision,changes:sent})});}"
def regex_remove(pattern,label):
    def f(s):
        n=len(re.findall(pattern,s))
        if n==0: return s,label+': already done'
        return re.sub(pattern,'',s),label+': removed %d'%n
    return f
def exact(old,new,label,optional=False):
    def f(s):
        if new in s: return s,label+': already done'
        c=s.count(old)
        if c!=1:
            if optional: return s,label+': SKIPPED (not found)'
            raise SystemExit('STOP: '+label+' not found exactly once (%d). Nothing was changed.'%c)
        return s.replace(old,new),label+': done'
    return f
def policy(s):
    if 'A recent passkey is only required for changes to sign-in security itself.' in s: return s,'security policy: already done'
    if 'export function sensitiveOperation' not in s: raise SystemExit('STOP: sensitiveOperation not found. Nothing was changed.')
    return NEW_POLICY,'security policy: replaced'
def html(s):
    return re.sub(r'src="/hr\.js\?v=[^"]*"','src="/hr.js?v=20261204-save-latest"',s),'hr.js version: updated'
def login(s):
    if 'snapshot=JSON.stringify' in s: return s,'login email check: already done'
    a=re.search(r"( *)validate\(req,email\);(\r?\n)( *)db\.prepare\('INSERT INTO employee_login_email_pending",s)
    b=re.search(r"const result=db\.transaction\(\(\)=>\{(\r?\n)( *)const data=save\(req,email\);",s)
    if not a or not b: return s,'login email check: SKIPPED (not found)'
    s=s[:a.start()]+a.group(1)+'validate(req,email);'+a.group(2)+a.group(3)+"const snapshot=JSON.stringify(store.get().employees.find(person=>person.id===id));"+a.group(2)+a.group(3)+"db.prepare('INSERT INTO employee_login_email_pending"+s[a.end():]
    b=re.search(r"const result=db\.transaction\(\(\)=>\{(\r?\n)( *)const data=save\(req,email\);",s)
    s=s[:b.start()]+"const result=db.transaction(()=>{"+b.group(1)+b.group(2)+"if(JSON.stringify(store.get().employees.find(person=>person.id===id))!==snapshot)fail('This employee was changed while the login email was updating. Reload before saving.',409);"+b.group(1)+b.group(2)+"const data=save(req,email);"+s[b.end():]
    return s,'login email check: done'
PLAN={
 'server/security-policy.js':[policy],
 'migration-runtime/has/server/employeeOrganization.js':[regex_remove(r"if\((?:body\.revision!==current\.revision|current\.revision!==body\.revision)\)fail\('Organization changed\. Reload before saving\.',409\);",'organization reload check')],
 'migration-runtime/has/server/employees.js':[regex_remove(r"if\(view\.revision!==input\.revision\)throw Object\.assign\(Error\('Employee details changed\. Reload before saving\.'\),\{status:409\}\);",'PBB reload check')],
 'migration-runtime/has/server/employeeLoginEmail.js':[login],
 'migration-runtime/has/public/hr.js':[exact(API_OLD,API_NEW,'auto refresh on save'),exact(SAVE_OLD,SAVE_NEW,'send only edited fields')],
 'migration-runtime/has/public/hr.html':[html],
 'migration-runtime/has/public/organization.html':[html],
}
out={}
for f,steps in PLAN.items():
    p=os.path.join(APP,f);s=open(p,newline='').read();crlf='\r\n' in s
    for step in steps:
        s,msg=step(s);print(msg)
    if f=='server/security-policy.js' and crlf: s=s.replace('\r\n','\n').replace('\n','\r\n')
    out[f]=s
backup='/home/ubuntu/has-station-backups/pre-deploy-'+time.strftime('%Y%m%dT%H%M%SZ',time.gmtime())
if len(sys.argv)>2: backup=sys.argv[2]
for f in out:
    d=os.path.join(backup,os.path.dirname(f));os.makedirs(d,exist_ok=True);shutil.copy2(os.path.join(APP,f),os.path.join(backup,f))
for f,s in out.items(): open(os.path.join(APP,f),'w',newline='').write(s)
for f in out:
    if f.endswith('.js'):
        r=subprocess.run(['node','--check',os.path.join(APP,f)],capture_output=True,text=True)
        if r.returncode:
            for g in out: shutil.copy2(os.path.join(backup,g),os.path.join(APP,g))
            raise SystemExit('STOP: syntax check failed for '+f+'; old files restored.\n'+r.stderr[:500])
print('Old files saved in',backup)
print('PATCHED')

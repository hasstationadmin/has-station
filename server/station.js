import { createIdentityFlight } from './identity-flight.js';
import express from 'express';
import { retiredModuleRoutes } from './retired-modules.js';
import {createPbbDiscordClient} from './pbb-discord-client.js';
import rateLimit from 'express-rate-limit';
import mufcSsoModule from './mufc-sso.cjs';
import helmet from 'helmet';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { initializeApp, applicationDefault, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import Database from 'better-sqlite3';
import { createAuthenticator, createPasskeyAuthenticator } from './authentication.js';
import { sensitiveOperation } from './security-policy.js';
import { createPasswordResetMailer, registerPasswordReset } from './password-reset-mail.js';
import { createSecurityMailer } from './security-mail.js';
import { createAutomaticRecoveryCheck, createExpiredAccountRebuilder, createRecoveryMailer, createRecoveryStore, createRecoveryWorker, registerRecoveryPublic, registerRecoveryReview } from './account-recovery.js';
import {createLostPasskeyRecovery,registerPasskeyRecoveryConfirmation} from './lost-passkey.js';
import {registerAdminAccountRecreation} from './admin-account-recreation.js';
import {createEmailVerificationFlow,registerEmailVerificationFlow} from './email-verification-flow.js';
import {registerSetupCode} from './setup-code-flow.js';
import { registerWelcomeHelp } from './welcome-help.js';
import { createVerificationMailer, registerVerificationResend } from './verification-mail.js';
import { createWelcomeReminders } from './welcome-reminders.js';
import { createUnverifiedCleanup, createLoginRemover } from './unverified-cleanup.js';
import { createCleanupMailers } from './unverified-cleanup-mail.js';
import { createEmailCodeMailer } from './email-code-mail.js';
import { createPasskeyStore } from './passkey-store.js';
import { createRecoveryRetention } from './recovery-retention.js';
import { createEmployeeEnrollmentPolicy } from './employee-enrollment-policy.js';
import { passkeyRoutes, passkeyToken } from './passkey-routes.js';
import { createRolePermissions } from './role-permissions.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const runtime = path.join(root, 'migration-runtime');
const require = createRequire(path.join(runtime, 'package.json'));
const data = process.env.HAS_DATA_DIR || path.join(root, 'data');
const publicRoot = path.join(runtime, 'has/public');
const origin = process.env.PUBLIC_ORIGIN || 'https://has-station.com';
if (process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Authentication emulator is disabled');
fs.mkdirSync(data, { recursive: true, mode: 0o700 });
const publicConfig = JSON.parse(fs.readFileSync(process.env.FIREBASE_WEB_CONFIG_PATH || path.join(data, 'firebase-web.json'), 'utf8'));
if (publicConfig.projectId !== 'has-station') throw new Error('Unexpected Firebase project');
initializeApp({ projectId: publicConfig.projectId, credential: applicationDefault() });
const firebase = getAuth();
const identityCache = new Map();
const pbbDb = new Database(path.join(data, 'pbb.db'), { fileMustExist: true });
pbbDb.pragma('journal_mode = WAL');
pbbDb.pragma('busy_timeout = 5000');
process.env.PBB_EMPLOYEE_DB_PATH = path.join(data, 'EP.DB');
delete process.env.HAS_REPORT_DB_PATH;
const employees = require('./has/server/employeeDatabase').openEmployeeDatabase(pbbDb, { seed: [] });
const accountStatus = require('./has/server/employeeAccountStatus');
const restrictedQa=require('./has/server/restrictedQaAccess').createRestrictedQaAccess({employees});
const rolePermissions = createRolePermissions({ accounts: () => employees.get().accounts || [], db: employees.db, policy: require('./has/public/employee-permissions'), positions: require('./has/public/employee-positions'), isAdmin: user => require('./has/server/employees').ADMIN_EMAILS.has(String(user.email || '').toLowerCase()) });
const identityFlight=createIdentityFlight();
async function verifyIdentity(req) {
  const match = /^Bearer ([^\s]+)$/.exec(req.get('Authorization') || '');
  if (!match) throw new Error('Sign in required');
  const cacheKey = crypto.createHash('sha256').update(match[1]).digest('hex');
  let cached = identityCache.get(cacheKey);
  if (!cached || cached.until < Date.now()) {
    cached=await identityFlight(cacheKey,async()=>{
    const token = await firebase.verifyIdToken(match[1], true);
    const passwordless = token.firebase?.sign_in_provider === 'custom' && token.hasPasskeyLogin === true && /^[a-f0-9]{64}$/.test(token.hasPasskeySession || '');
    if (token.firebase?.sign_in_provider !== 'password' && !passwordless) throw new Error('Sign in required');
    cached = { until: Math.min(Date.now() + 120000, token.exp * 1000), sessionHash: passwordless ? token.hasPasskeySession : null, user: { uid: token.uid, email: token.email || '', emailVerified: token.email_verified === true, provider: passwordless ? 'passkey' : 'password', authTime: token.auth_time } };
    if (identityCache.size > 500) identityCache.clear();
    identityCache.set(cacheKey, cached);return cached;
    });
  }
  if (cached.sessionHash && (crypto.createHash('sha256').update(passkeyToken(req) || '').digest('hex') !== cached.sessionHash || !passkeys.validSession(cached.user, passkeyToken(req)))) throw new Error('Passkey session expired');
  if (accountStatus.blocked(employees.db, cached.user)) { if (passkeys.db.prepare('SELECT 1 FROM passkey_sessions WHERE uid=?').get(cached.user.uid)) passkeys.revokeSessions(cached.user.uid, 'account-status'); throw new Error('Account disabled'); }
  return cached.user;
}
const primaryAuthenticate = createAuthenticator(verifyIdentity);
const isSecurityPrivileged = user => {
  if (require('./has/server/employees').ADMIN_EMAILS.has(String(user.email || '').toLowerCase())) return true;
  const id = employees.db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(user.uid)?.employee_id;
  const row = employees.get().employees.find(person => !person.mergedInto && (person.id === id || String(person.loginId || '').toLowerCase() === String(user.email || '').toLowerCase()));
  return Boolean(row && !['Agent','Lead'].includes(require('./has/public/employee-positions').normalize(row.position)));
};
const passkeys = createPasskeyStore({ filename: path.join(data, 'passkeys.db'), origin, isPrivileged: isSecurityPrivileged, allowPasswordOnly: user=>restrictedQa.passwordOnly(user), allowInitialEnrollment: createEmployeeEnrollmentPolicy({ employees, accountStatus, isOwner: require('./has/server/serverOwners').isOwner }) });
const securityMailer = createSecurityMailer({ store: passkeys, firebase });
const passwordAuthenticate = createPasskeyAuthenticator(primaryAuthenticate, passkeys, passkeyToken);
const mufcFirebase=getAuth(initializeApp({projectId:publicConfig.projectId,credential:cert(JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8')))},'mufc-sso'));
const mufcSso = mufcSsoModule.createMufcSso({firebase:mufcFirebase,employees,blocked:accountStatus.blocked,groups:require('./has/public/employee-account-groups')});
const baseAuthenticate = async req => await mufcSso.authenticate(req) || passwordAuthenticate(req);
const employeePreview = require('./has/server/employeePreview').createEmployeePreview({employees,isOwner:user=>require('./has/server/serverOwners').isOwner(user)});
const authenticate = async req => employeePreview.apply(req,await baseAuthenticate(req));
require('./has/server/pbbAuth').authenticate = authenticate;
const app = express();
app.set('trust proxy', 'loopback');
app.disable('x-powered-by');
app.use(retiredModuleRoutes);

app.use(helmet({ contentSecurityPolicy: {
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", 'https://www.gstatic.com'],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:', 'blob:'],
    connectSrc: ["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://firebaseinstallations.googleapis.com'],
    frameSrc: ["'self'", 'blob:', 'https://has-station.firebaseapp.com'],
    objectSrc: ["'none'"],
  },
}, crossOriginEmbedderPolicy: false }));
app.use(express.json({ limit: '12mb' }));
const sendPasswordReset=createPasswordResetMailer({firebase,origin});
registerPasswordReset(app,{send:sendPasswordReset,rateLimit,origin});
registerEmailVerificationFlow(app,{resolve:createEmailVerificationFlow({firebase,apiKey:publicConfig.apiKey,authDomain:publicConfig.authDomain,origin,db:employees.db}),rateLimit,origin});
{const codes=require('./has/server/accountSetupCode');codes.use(employees.db);registerSetupCode(app,{firebase,codes,rateLimit,origin});}
const verificationMailer=createVerificationMailer({firebase,origin});
registerVerificationResend(app,{send:verificationMailer,rateLimit,origin});
const recoveryStore=createRecoveryStore({db:employees.db,isAdmin:user=>require('./has/server/serverOwners').isOwner(user)});
let recreateExpiredAccount;
const automaticRecoveryCheck=createAutomaticRecoveryCheck({store:recoveryStore,employees,passkeys,firebase});
const lostPasskeys=createLostPasskeyRecovery({store:recoveryStore,employees,passkeys,firebase,origin,key:crypto.createHash('sha256').update(JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8')).private_key).update('HAS-STATION-passkey-recovery-v1').digest()});
registerPasskeyRecoveryConfirmation(app,{recovery:lostPasskeys,rateLimit,origin});
const recoveryMail=createRecoveryMailer({firebase,origin});
const recoveryWorker=createRecoveryWorker({lostPasskeys,automaticCheck:automaticRecoveryCheck,recreate:record=>recreateExpiredAccount?.(record),store:recoveryStore,send:(job,record)=>job.kind.startsWith('passkey-')?lostPasskeys.send(job,record):recoveryMail(job,record),firebase,employees,passkeys});
registerRecoveryPublic(app,{store:recoveryStore,rateLimit,origin,flush:recoveryWorker.flush});
registerWelcomeHelp(app,{employees,passkeys,firebase,rateLimit,origin,send:message=>require('./has/server/employeeWelcomeResend').sendWelcome({...message,requested:true,directory:require('./has/server/firebaseDirectory').createFirebaseDirectory()})});
app.post('/auth-api/resolve-login',rateLimit({windowMs:60000,limit:20,standardHeaders:true,legacyHeaders:false}), (req,res)=>{
  const identifier=String(req.body?.identifier||'').trim().toLowerCase();
  if(!identifier||identifier.length>254)return res.status(400).json({error:'Enter your username or email address.'});
  const rows=employees.get().employees.filter(row=>!row.mergedInto);
  const matches=rows.filter(row=>String(row.username??(row.loginId?.endsWith('@hm.com')?row.loginId:'')).toLowerCase()===identifier);
  const row=matches.length===1?matches[0]:null;
  const email=row?.loginId||row?.email||(identifier.includes('@')?identifier:'invalid-user@invalid.invalid');
  res.set('Cache-Control','no-store').json({email});
});
app.get('/api/health', (req, res) => res.set('Cache-Control', 'no-store').json({ status: 'ok' }));
app.get('/api/ready', (req, res) => {
  try {
    employees.db.prepare('SELECT 1 FROM pbb_employees').get();
    pbbDb.prepare('SELECT 1 FROM has_pbb_records LIMIT 1').get();
    passkeys.db.prepare('SELECT 1 FROM passkey_credentials LIMIT 1').get();
    res.json({ status: 'ready', authentication: 'passkey-first', secondFactor: 'user-verified-passkey', sessionPolicy: { overallHours: 8, ordinaryIdleMinutes: 30, privilegedIdleMinutes: 15 } });
  } catch { res.status(503).json({ status: 'unavailable' }); }
});
app.get('/__/firebase/init.json', (req, res) => res.set('Cache-Control', 'no-store').json(publicConfig));
app.get('/__/firebase/init.js', (req, res) => res.type('application/javascript').set('Cache-Control', 'no-store').send(`window.MU_API_BASE=location.origin;window.HAS_ROLE_PERMISSIONS=${JSON.stringify(rolePermissions.snapshot().overrides)};firebase.initializeApp(${JSON.stringify(publicConfig)});(()=>{const auth=firebase.auth(),original=auth.signOut.bind(auth);auth.signOut=async()=>{try{sessionStorage.setItem('has-passkey-auto-signout','1');}catch{}try{if(auth.currentUser)await fetch('/auth-api/logout',{method:'POST',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),'Content-Type':'application/json'},body:'{}'});}finally{await original();}};})();`));
mufcSso.mount(app);
// Lets the iPhone app (mobile/ios) use this site's passkeys and open links from its emails. Apple reads this file; the value is Team ID.Bundle ID.
app.get('/.well-known/apple-app-site-association', (req, res) => res.json({
  webcredentials: { apps: ['5WY9HNTV8L.com.has-station.app'] },
  // The pages that emails link to; the app has its own version of each (SiteLink.swift).
  applinks: { details: [{ appIDs: ['5WY9HNTV8L.com.has-station.app'], components: [{ '/': '/reset-password.html' }, { '/': '/verify-email.html' }, { '/': '/setup' }, { '/': '/cant-login', '#': 'passkey-reset=*' }] }] }
}));
app.get('/mufc-sso',(req,res)=>res.set('Cache-Control','no-store').sendFile(path.join(publicRoot,'mufc-sso.html')));
app.get('/mufc-da',(req,res)=>res.set('Cache-Control','no-store').sendFile(path.join(publicRoot,'mufc-da.html')));
app.use('/auth-api', passkeyRoutes({ primaryAuthenticate, store: passkeys, origin, sendEmailCode: createEmailCodeMailer({ origin }), issueLoginToken: async (uid, sessionHash) => {
  const account = await firebase.getUser(uid);
  if (account.disabled || !account.emailVerified || accountStatus.blocked(employees.db, { uid, email: account.email || '' })) throw new Error('Account unavailable');
  return mufcFirebase.createCustomToken(uid, { hasPasskeyLogin: true, hasPasskeySession: sessionHash });
} }));
app.use(async (req, res, next) => {
  if (!/^\/[a-z-]+-api(?:\/|$)/.test(req.path)) return next();
  res.set('Cache-Control', 'private, no-store');
  if (req.method !== 'GET' && req.get('Origin') && req.get('Origin') !== origin) return res.status(403).json({ error: 'Cross-site request rejected.' });
  if (/^\/has-report-api\/muwch\/\d{4}-\d{2}\/entries$/.test(req.path) && ['GET','POST'].includes(req.method)) return next();
  try {
    req.loginUser = await authenticate(req);
    if(restrictedQa.qaOnly(req.loginUser)) {
      if(/^\/has-page-api\/[^/]+\/access$/.test(req.path))return res.json({canAccess:req.path==='/has-page-api/home/access'});
      if(!require('./has/server/restrictedQaAccess').readAllowed(req))return res.status(403).json({error:'This account can only view QA Flight Schedule and PBB.'});
    }
    // These routes can alter access or identity. A recent cryptographic MFA assertion is mandatory.
    if (sensitiveOperation(req.path, req.method)) {
      // People signed in with the backup email code may manage their own profile; every other
      // sensitive change still needs a recent passkey.
      if (!(/^\/profile-api(?:$|\/(?:link|register)$)/.test(req.path) && passkeys.emailSession(req.loginUser, passkeyToken(req)))) passkeys.recentPasskey(req.loginUser, passkeyToken(req));
      res.once('finish', () => {
        if (res.statusCode >= 400) return;
        passkeys.recordSecurityEvent(req.loginUser.uid, 'sensitive_change:' + req.method + ':' + req.path);
      });
    }
    // Disabling or removing someone ends their sessions at once, whichever administration route made the change.
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && /^\/(?:employee-admin|employee|role-permissions|personal-access|employee-scope|employee-security|new-access|account-recovery)-api(?:\/|$)/.test(req.path)) {
      res.once('finish', () => {
        if (res.statusCode >= 400) return;
        try {
          const users = passkeys.db.prepare('SELECT DISTINCT uid,auth_time FROM passkey_sessions').all();
          for (const user of users) if (accountStatus.blocked(employees.db, { uid:user.uid, authTime:user.auth_time })) passkeys.revokeSessions(user.uid, req.loginUser.uid);
        } catch (error) { console.error('Session revocation check failed:', String(error.message).slice(0, 200)); }
      });
    }
    next();
  }
  catch (error) { res.status(error.status || 401).json({ error: error.status === 403 ? error.message : 'Please sign in to continue.', code: error.code || 'SIGN_IN_REQUIRED' }); }
});
app.get('/account-mode-api',(req,res)=>res.json({qaOnly:restrictedQa.qaOnly(req.loginUser)}));
employeePreview.register(app,baseAuthenticate);
// Other modules excluded from this deployment remain unavailable.
app.use((req, res, next) => {
  if (/^\/(?:has\/)?(?:briefing|read-sign)(?:[./-]|$)/i.test(req.path) && !req.path.endsWith('.js') && !req.path.endsWith('.css') || /^\/(?:briefing(?:-[a-z]+)?|read-sign)-api(?:\/|$)/.test(req.path)) return res.status(404).json({ error: 'This module is not available on HAS-STATION.' });
  next();
});
const closers = [];
closers.push(recoveryWorker);
closers.push(createRecoveryRetention({db:employees.db}));
{const cleanupMail=createCleanupMailers({firebase,origin}),adminEmails=require('./has/server/employees').ADMIN_EMAILS,owners=require('./has/server/serverOwners');closers.push(createUnverifiedCleanup({db:employees.db,firebase,removeLogin:createLoginRemover({db:employees.db,directory:require('./has/server/firebaseDirectory').createFirebaseDirectory(),deleteLoginCredentials:(uid,actor)=>passkeys.deleteAccount(uid,actor)}),sendWarning:cleanupMail.sendWarning,sendRemoved:cleanupMail.sendRemoved,isProtected:email=>adminEmails.has(email)||owners.isOwner(email),hasPasskey:uid=>passkeys.db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=?').get(uid)!==undefined}));}
closers.push(createWelcomeReminders({db:employees.db,firebase,send:verificationMailer,blocked:user=>accountStatus.blocked(employees.db,user)||require('./has/server/welcomeDeliveryGuard.cjs').accountUsed(passkeys.db,user.uid)}));
closers.push(require('./has/server/hasPbbExpiryMail').createExpiryMailer({db:employees.db,employees}));
rolePermissions.register(app, authenticate);
app.post('/employee-admin-api/organization/permissions', (req, res) => res.status(410).json({ error: 'Individual permission overrides are disabled. Configure the employee role instead.' }));
const accountWelcome = require('./has/server/accountWelcome').createAccountWelcome({db:employees.db,deleteLoginCredentials:(uid,actor)=>passkeys.deleteAccount(uid,actor),directory:require('./has/server/firebaseDirectory').createFirebaseDirectory(),origin,key:crypto.createHash('sha256').update(JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8')).private_key).update('HAS-STATION-account-welcome-v1').digest()});
closers.push(accountWelcome);
const recoveryDirectory=require('./has/server/firebaseDirectory').createFirebaseDirectory();
const recoveryProcessor=require('./has/server/employeeProcessing').createEmployeeProcessor({store:employees,directory:recoveryDirectory,welcome:accountWelcome});
recreateExpiredAccount=createExpiredAccountRebuilder({verifyAutomatic:automaticRecoveryCheck,store:recoveryStore,employees,passkeys,firebase,directory:recoveryDirectory,welcome:accountWelcome,processor:recoveryProcessor});
const options = { employees, authenticate, accountWelcome };
// Finance is registered after the existing report service.
const profiles = require('./has/server/employeeProfiles').registerProfiles(app, options);
Object.assign(options, { profiles });
registerRecoveryReview(app,{store:recoveryStore,authenticate,profiles,employees,firebase,passkeys,readToken:passkeyToken,flush:recoveryWorker.flush});
void recoveryWorker.flush().catch(()=>console.error('Account recovery processing is pending retry'));
app.use(async (req,res,next)=>{
  const pathname=req.path.replace(/^\/has\//,'/').replace(/\.html$/i,'');
  // These modules enforce feature grants and account scope themselves. Their context
  // also supplies EPN viewing for every employee in their own workspace account.
  if(/^\/(?:has-report|incident|expense|terrific)-api(?:\/|$)/i.test(pathname))return next();
  const management=/^\/(?:has-report(?:-api|-dashboard)?|report|reports|finance(?:-demo-api|-api|-report-center)?|admin|hr|employee|employees|employee-admin-api|QA|qa|incident-api|expense-api|terrific-api)(?:\/|$)/i.test(pathname)||/^\/has-pbb-api\/dashboard\/qa(?:-|\/|$)/i.test(pathname);
  const request=/^\/(?:has-form|request|new-access-api|uniform-api)(?:\/|$)/i.test(pathname);
  if((!management&&!request)||!req.path.includes('-api'))return next();
  let user;try{user=await authenticate(req);}catch{return next();}
  if(restrictedQa.qaOnly(user)||require('./has/server/serverOwners').isOwner(user))return next();
  const row=profiles.linked(user),role=require('./has/public/employee-positions').normalize(row?.position);
  if((management&&(['Agent','Lead'].includes(role)||role==='Supervisor'&&!/^\/employee-admin-api(?:\/|$)/.test(pathname)))||(request&&['Agent','Lead'].includes(role)))return res.status(403).json({error:'This page is unavailable for your role.'});
  next();
});

require('./has/server/personalAccess').registerPersonalAccess(app, options);
closers.push(require('./has/server/siteFeedback').registerSiteFeedback(app, options));
require('./has/server/workspacePagePermissions').registerWorkspacePagePermissions(app, options);
const push = require('./has/server/approvalPush').registerPush(app, options); closers.push(push);
closers.push(require('./has/server/notificationCenter').registerNotificationCenter(app, { ...options, push, intervalMs: 30000 }));
// Schedule and attendance are retired; historical data remains in storage.
closers.push(require('./has/server/uniformRequests').registerUniform(app, options));
require('./has/server/newAccessRequests').registerNewAccess(app, options);
const reports = require('./has/server/hasReports').registerHasReports(app, { ...options, pbbDb }); closers.push(reports); reports.startWheelchairMail();
// The Finance management portal is retired; Report remains available.
closers.push(require('./has/server/muReportSubmission').registerMuSubmissionPilot(app,{reports,employees}));
require('./has/server/incidentReports').registerIncidentReports(app, options);
require('./has/server/expenseReports').registerExpenseReports(app, options);
require('./has/server/terrificReports').registerTerrificReports(app, options);
require('./has/server/employees').registerEmployees(app, { ...options, store: employees, deleteLoginCredentials: (uid,actor) => passkeys.deleteAccount(uid,actor) });
require('./has/server/employeeDirectory').registerEmployeeDirectory(app, options);
require('./has/server/adminAccounts').registerAdminAccounts(app,{...options,passkeys,pbbDb});
const accountRecreation=registerAdminAccountRecreation(app,{store:recoveryStore,employees,passkeys,firebase,authenticate,readToken:passkeyToken,flush:recoveryWorker.flush,profiles});
require('./has/server/employeePasskeyAdmin').registerEmployeePasskeyAdmin(app,{getRecreation:accountRecreation.getStatus,employees,passkeys,directory:require('./has/server/firebaseDirectory').createFirebaseDirectory(),authenticate,readToken:passkeyToken,profiles,sendPasswordReset});
const pbbService=require('./has/server/hasPbb').registerHasPbb(app, { ...options, client:createPbbDiscordClient(), syncFlightTime: reports.syncFlightTime, resolvePdfTime: reports.resolvePdfTime, store: { db: pbbDb, now: () => new Date() } }); closers.push(pbbService);
closers.push(require('./has/server/flightSeasonMail').createSeasonMailer({db:pbbDb,employees,schedule:()=>JSON.parse(pbbDb.prepare('SELECT data FROM has_pbb_schedule WHERE singleton=1').get().data)}));
reports.onDaChange((scope,month)=>pbbService.backfillPdfTimes(scope,month));
void pbbService.backfillPdfTimes().then(result=>console.log('PBB PDF DA time backfill:',JSON.stringify(result))).catch(error=>console.error('PBB PDF DA time backfill:',error.message));

// One request for the navigation access checks every page makes (HR, QA, Employee, Organization).
// Each check still runs through its own route and rules; this only saves the browser three round trips.
const navigationAccessChecks={hr:'/admin-accounts-api/access',qa:'/has-pbb-api/dashboard/qa-access',employee:'/employee-api/access',organization:'/organization-api/access'};
app.get('/navigation-api/access', async (req, res) => {
  const headers={}; for (const name of ['authorization','x-workspace-account','x-has-role-preview','x-has-employee-preview','cookie','user-agent']) if (typeof req.headers[name]==='string') headers[name]=req.headers[name];
  headers['x-forwarded-for']=req.ip||''; headers['x-forwarded-proto']=req.protocol;
  const base='http://127.0.0.1:'+server.address().port, wanted=Object.entries(navigationAccessChecks).filter(([key])=>key!=='qa'||req.query.qa==='1');
  const results=await Promise.all(wanted.map(async([key,route])=>{try{const response=await fetch(base+route,{headers,signal:AbortSignal.timeout(15000)});let body=null;try{body=await response.json();}catch{}return [key,{status:response.status,body}];}catch{return [key,{status:503,body:null}];}}));
  res.set('Cache-Control','no-store').json(Object.fromEntries(results));
});
app.get('/', (req, res) => res.redirect('/has-login.html'));
app.get(['/login', '/login.html'], (req, res) => res.redirect('/has-login.html'));
app.get(['/admin', '/admin.html', '/hr', '/hr.html'], (req, res) => res.sendFile(path.join(publicRoot, 'hr.html')));
app.get(['/employee','/employee.html'], (req,res)=>res.set('Cache-Control','no-store').sendFile(path.join(publicRoot,'employee.html')));
app.get(['/QA', '/qa'], (req, res) => res.sendFile(path.join(publicRoot, 'qa.html')));
app.get(['/FIN', '/fin'], (req, res) => res.set('Cache-Control','no-store').sendFile(path.join(publicRoot, 'fin.html')));
app.get(['/report', '/reports', '/REPORT'], (req, res) => res.redirect('/has-report'));
app.get(['/request', '/REQUEST'], (req, res) => res.redirect('/has-form'));
app.get('/checklist', (req, res) => res.redirect('/has-checklist'));
app.use((req, res, next) => { if (/has-login(?:\.html)?$/.test(req.path) || req.path.startsWith('/station-assets/')) res.set('Cache-Control', 'no-store'); next(); });
// Versioned assets (?v=...) are cached by browsers for a day instead of being revalidated on every page view.
// HTML stays revalidated, so bumping ?v= in a page still takes effect immediately.
const versionedAsset=/\.(?:js|css|png|jpe?g|webp|svg|ico|woff2?)$/i;
const staticOptions={ extensions: ['html'], index: false, setHeaders(res, file) { const req=res.req; if (req && typeof req.query?.v === 'string' && req.query.v && versionedAsset.test(file) && !req.path.startsWith('/station-assets/')) res.setHeader('Cache-Control', 'public, max-age=86400'); } };
app.use('/has', express.static(publicRoot, staticOptions));
app.use(express.static(publicRoot, staticOptions));
app.use((req, res) => res.status(404).send('Page not found'));
app.use((error, req, res, next) => {
  console.error('Request failed', { code: error.code || 'INTERNAL' });
  if (!res.headersSent) res.status(500).json({ error: 'Service temporarily unavailable.' });
});
const server = app.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => console.log('HAS-STATION ready; email, password and passkey verification are required'));
function shutdown() {
  mufcSso.close();
  securityMailer.close();
  for (const service of closers) service?.close?.();
  server.close(() => { passkeys.close(); employees.close(); pbbDb.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

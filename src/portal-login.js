import './passkey-dialog.css';
import { runPasskeyCeremony } from './passkey-ceremony.js';
import { devicePasskeyName } from './device-passkey-name.js';
import { initializeApp } from 'firebase/app';
import { getAuth, signOut, signInWithEmailAndPassword, signInWithCustomToken, onAuthStateChanged, setPersistence, browserSessionPersistence } from 'firebase/auth';
import './portal-login.css';

async function resolveLogin(identifier) {
  const response = await fetch('/auth-api/resolve-login', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier})});
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Unable to sign in. Try again.');
  return result.email;
}
const form = document.getElementById('has-login-form');
const email = document.getElementById('has-login-email');
const password = document.getElementById('has-login-password');
const submit = document.getElementById('has-signin');
const status = document.getElementById('has-login-status');
const toggle = document.getElementById('toggle-password');
import { startRegistration, startAuthentication, WebAuthnAbortService, browserSupportsWebAuthn } from '@simplewebauthn/browser';

const passkeySupported = browserSupportsWebAuthn();
const mobilePasskey = typeof navigator !== 'undefined' && /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent || '') && passkeySupported;
if (passkeySupported) form.insertAdjacentHTML('afterbegin', `<div class="mobile-passkey-login"><button id="mobile-passkey-signin" type="button" aria-label="Sign in with Face ID / Passkey" title="Sign in with Face ID / Passkey" disabled><svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 5H10a5 5 0 0 0-5 5v6M32 5h6a5 5 0 0 1 5 5v6M43 32v6a5 5 0 0 1-5 5h-6M16 43h-6a5 5 0 0 1-5-5v-6M16 17v5M32 17v5M25 17v11h-4M16 32c4 5 12 5 16 0"/></svg><span class="faceid-copy"><strong class="mobile-faceid-caption">${mobilePasskey ? 'Face ID / fingerprint / device PIN' : 'Sign in with passkey'}</strong><small>${mobilePasskey ? 'Use your passkey with Face ID, fingerprint, or device PIN.' : 'Use your device for a fast, secure sign in.'}</small></span><span class="faceid-card-arrow" aria-hidden="true">→</span></button><p id="mobile-passkey-help">Use Face ID to sign in.<br>First time? Sign in below to set it up.</p><div id="mobile-passkey-recovery" role="status" aria-live="polite" hidden><strong>Reconnect Face ID</strong><p>This passkey was removed from HAS-Station. The saved copy on your phone is no longer linked. Sign in below and verify your account, then add a new passkey.</p><button id="mobile-passkey-rebind" type="button">Sign in and rebind Face ID</button></div></div><div class="login-or" aria-hidden="true"><span>OR</span></div>`);

form.insertAdjacentHTML('afterend', `
<section id="passkey-panel" hidden aria-labelledby="passkey-title">
  <h3 id="passkey-title">Verify your passkey</h3><p id="passkey-description"></p>
  <p class="passkey-note">On a shared computer, use your personal phone or security key. Avoid saving a passkey in a shared Windows account.</p>
  <label id="passkey-name-label" hidden>Passkey name (optional)<input id="passkey-name" maxlength="80" placeholder="My phone or security key" autocomplete="off"></label>
  <button id="passkey-action" type="button">Continue with passkey</button>
  <p class="passkey-note">Lost all passkeys? <a href="/cant-login?issue=lost-passkey">Recover your passkey</a>.</p>
  <button id="factor-back" class="login-link" type="button">Sign in with Verification Code</button>
</section>
<section id="security-panel" hidden><h3>Passkeys</h3><p>Each phone, computer, or security key can have its own passkey.</p><ul id="passkey-list"></ul><label>Passkey name (optional)<input id="backup-name" maxlength="80" placeholder="This phone or computer" autocomplete="off"></label><button id="add-passkey" type="button">Add this device</button><button id="add-other-passkey" type="button">Add a phone or another device</button><button id="add-security-key" type="button">Add a backup security key</button><button id="security-continue" type="button">Continue to HAS-STATION</button></section>
<section id="device-passkey-panel" hidden><h3>Add a passkey for this device</h3><p>This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.</p><label>Passkey name (optional)<input id="device-passkey-name" maxlength="80" placeholder="This phone or computer" autocomplete="off"></label><button id="save-device-passkey" type="button">Add a passkey</button><button id="skip-device-passkey" class="login-link" type="button">Not now</button></section>
<div id="login-tools"><button id="verify-email" class="login-link" type="button" hidden>Send verification email</button><button id="switch-account" class="login-link" type="button" hidden>Back to Login</button></div>`);
const $ = id => document.getElementById(id);
$('login-tools').after(status);
const passkeyDialog = document.createElement('dialog');
passkeyDialog.id = 'passkey-confirm-dialog';
passkeyDialog.setAttribute('aria-labelledby', 'passkey-confirm-title');
passkeyDialog.setAttribute('aria-describedby', 'passkey-confirm-description');
passkeyDialog.innerHTML = '<div class="passkey-dialog-icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="7" y="14" width="18" height="14" rx="4"/><path d="M11 14V9a5 5 0 0 1 10 0v5M16 20v3"/></svg></div><h2 id="passkey-confirm-title">Create your passkey</h2><p id="passkey-confirm-description"></p><div class="passkey-dialog-actions"></div>';
document.body.append(passkeyDialog);
const cancelPasskey = document.createElement('button');
cancelPasskey.type = 'button'; cancelPasskey.className = 'passkey-dialog-cancel';
cancelPasskey.textContent = 'Cancel'; cancelPasskey.hidden = true;
passkeyDialog.querySelector('.passkey-dialog-actions').append(cancelPasskey);
function openPasskeyDialog(waiting = false) {
  $('passkey-confirm-title').textContent = waiting ? 'Confirm on your device' : 'Create your passkey';
  $('passkey-confirm-description').textContent = waiting ? 'Complete the passkey prompt on your device. You can cancel and try again.' : 'Use Face ID or your device passcode to securely save a passkey on your iPhone.';
  if (!passkeyDialog.open) {
    if (passkeyDialog.showModal) passkeyDialog.showModal();
    else passkeyDialog.setAttribute('open', '');
  }
}
function closePasskeyDialog() {
  if (passkeyDialog.close) passkeyDialog.close();
  else passkeyDialog.removeAttribute('open');
}
passkeyDialog.addEventListener('cancel', event => { event.preventDefault(); cancelPasskey.onclick?.(); });
function ceremony(start, timeoutMs = 60000) {
  return runPasskeyCeremony(start, {
    timeoutMs, abort: () => WebAuthnAbortService.cancelCeremony(),
    onCancel: cancel => { cancelPasskey.hidden = !cancel; cancelPasskey.onclick = cancel; if (cancel) openPasskeyDialog(true); else closePasskeyDialog(); }
  });
}
let auth, user, authenticating = false, busy = false, enrolling = false, offerDevicePasskey = false, rebindPasskey = false, autoPasskeyAttempted = false, suppressAutoPasskey = false, factorState = { enrolled: false };
function rememberMobilePasskey(enabled) {
  if (!mobilePasskey) return;
  try { localStorage.setItem('has-mobile-passkey-enabled', enabled ? '1' : '0'); } catch {}
  if (enabled) { try { sessionStorage.removeItem('has-passkey-auto-signout'); } catch {} }
}
function hasRememberedMobilePasskey() {
  try {
    const enabled = localStorage.getItem('has-mobile-passkey-enabled');
    if (enabled !== null) return enabled === '1';
    // Support phones enrolled before automatic sign-in was introduced.
    for (let index = 0; index < (localStorage.length || 0); index++) {
      const key = localStorage.key(index);
      if (key?.startsWith('has-device-passkeys:') && JSON.parse(localStorage.getItem(key) || '[]')?.length) return true;
    }
  } catch {}
  return false;
}
async function maybeAutoPasskey() {
  if (!mobilePasskey || managing || autoPasskeyAttempted || suppressAutoPasskey || rebindPasskey || busy || !auth || form.hidden || document.visibilityState === 'hidden' || email.value || password.value || !hasRememberedMobilePasskey()) return false;
  try {
    if (sessionStorage.getItem('has-passkey-auto-signout')) { sessionStorage.removeItem('has-passkey-auto-signout'); suppressAutoPasskey = true; return false; }
  } catch {}
  autoPasskeyAttempted = true;
  await signInWithMobilePasskey(true);
  return true;
}
function showRebindNotice() {
  rebindPasskey = true;
  rememberMobilePasskey(false);
  show('has-login-form');
  $('mobile-passkey-recovery').hidden = false;
  $('mobile-passkey-help').hidden = true;
  $('mobile-passkey-signin').setAttribute('aria-label', 'Try another Face ID / Passkey');
  message('This passkey is no longer linked. Sign in below to reconnect Face ID.', true);
  $('mobile-passkey-recovery').scrollIntoView?.({ block: 'center', behavior: 'smooth' });
}
function offerPasskeyRebind() {
  offerDevicePasskey = false;
  show('device-passkey-panel');
  $('device-passkey-panel').querySelector('h3').textContent = rebindPasskey ? 'Reconnect Face ID on this phone' : 'Add a passkey for this device';
  $('device-passkey-panel').querySelector('p').textContent = rebindPasskey ? 'Your account is verified. Add a new passkey to restore direct Face ID sign-in on this phone.' : 'This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.';
  $('save-device-passkey').textContent = rebindPasskey ? 'Bind Face ID again' : 'Add a passkey';
  message('');
}
if (passkeySupported) $('mobile-passkey-rebind').onclick = () => {
  if (busy) return;
  showRebindNotice();
  $('mobile-passkey-signin').hidden = true;
  if (user?.email && !email.value) email.value = user.email;
  email.focus?.();
};
function localPasskeyIds() {
  try {
    if (typeof localStorage === 'undefined' || !user?.uid) return null;
    return JSON.parse(localStorage.getItem('has-device-passkeys:' + user.uid) || '[]');
  } catch { return null; }
}
function rememberPasskey(id) {
  const ids = localPasskeyIds();
  if (!id || !ids || ids.includes(id)) return;
  ids.push(id);
  try { localStorage.setItem('has-device-passkeys:' + user.uid, JSON.stringify(ids)); } catch {}
}
function deviceHasPasskey(ids = []) {
  const local = localPasskeyIds();
  if (!local) return true;
  return ids.some(id => local.includes(id));
}
const forceReauth = new URLSearchParams(location.search).has('reauth');
const managing = new URLSearchParams(location.search).get('security') === 'passkeys';
function message(text, error = false) { status.textContent = text; status.classList.toggle('has-login-error', error); }
function show(panel) {
  for (const id of ['has-login-form', 'passkey-panel', 'security-panel', 'device-passkey-panel']) $(id).hidden = id !== panel;
  $('switch-account').hidden = panel === 'has-login-form';
}
const automaticPasskeyName=devicePasskeyName(navigator);
for(const id of ['passkey-name','device-passkey-name'])$(id).value=automaticPasskeyName;
$('backup-name').placeholder=automaticPasskeyName;
function promptPasskey(state) {
  $('passkey-action').hidden = false;
  factorState = { ...factorState, ...state };
  factorState.deviceEnrollment = state.deviceEnrollment === true;
  enrolling = factorState.deviceEnrollment || !state.enrolled;
  show('passkey-panel');
  $('passkey-title').textContent = factorState.deviceEnrollment ? 'Create a passkey on this phone' : enrolling ? 'Create your passkey' : 'Verify your passkey';
  $('passkey-description').textContent = factorState.deviceEnrollment ? 'Your password is verified. Save a passkey on this phone using Face ID, fingerprint, or your device PIN. Your other passkeys will stay active.' : enrolling ? 'After email and password, use Face ID, fingerprint, Windows Hello or a security key to protect your account.' : 'Confirm using your passkey with Face ID, fingerprint, Windows Hello or a security key.';
  $('passkey-action').textContent = enrolling ? 'Create a passkey' : 'Continue with passkey';
  $('passkey-name-label').hidden = !enrolling;
  $('passkey-action').disabled = enrolling && !factorState.deviceEnrollment && !state.enrollmentApproved;
  $('factor-back').hidden = !factorState.emailCodeAvailable;
  $('passkey-authenticator-fallback')?.remove();
  message(enrolling && !factorState.deviceEnrollment && !state.enrollmentApproved ? 'Contact your administrator to verify your employee identity and authorize first-time setup. No phone number is needed.' : '');
  if (!browserSupportsWebAuthn()) {
    $('passkey-action').disabled = true;
    message('This browser cannot use passkeys. Use an updated browser. If you lost all passkeys, contact your administrator for an identity check and security reset.', true);
  }
}
function refreshPasskeyButton() {
  $('passkey-action').disabled = !browserSupportsWebAuthn() || Boolean(enrolling && !factorState.deviceEnrollment && !factorState.enrollmentApproved);
}
async function friendlyError(error) {
  const creationCancelled=error.passkeyOperation==='create'&&(error.name==='NotAllowedError'||['PASSKEY_WAIT_TIMEOUT','PASSKEY_WAIT_CANCELLED','ERROR_CEREMONY_ABORTED'].includes(error.code)||error.cause?.name==='NotAllowedError');
  if(creationCancelled){
    message('Passkey creation was cancelled or timed out. '+(/GSA\//i.test(navigator.userAgent||'')?'Open HAS-Station directly in Safari, sign in with your email and password, then create the passkey again.':'Try again and allow your device’s passkey prompt. On iPhone, check your password and passkey provider settings. If you opened this page from an email link in a protected browser (for example Mimecast, with a “Time Remaining” timer), passkeys cannot work there: open Microsoft Edge or Chrome yourself, go to has-station.com and sign in again. You can also choose “Sign in with Verification Code” below.'),true);
    return;
  }
  if (error.code === 'PASSKEY_WAIT_TIMEOUT' || error.code === 'PASSKEY_WAIT_CANCELLED') {
    message(error.code === 'PASSKEY_WAIT_TIMEOUT' ? 'Your device did not finish the passkey request. Try again, or choose another sign-in method.' : 'Passkey request cancelled. Try again, or choose another sign-in method.', true);
    return;
  }
  if (error.code === 'PASSKEY_REAUTH_REQUIRED') { promptPasskey({ ...factorState, enrolled: true, recovery: false }); message('Verify your passkey again to manage account security.'); return; }
  if (error.code === 'REAUTH_REQUIRED' || error.code === 'PASSKEY_REQUIRED') {
    if (rebindPasskey && mobilePasskey) return showRebindNotice();
    show('has-login-form');
    return message('Enter your email and password again, then verify your passkey.', true);
  }
  const duplicate = error.name === 'InvalidStateError' || error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' || /previously registered|already registered/i.test(error.message || '');
  if (duplicate && !rebindPasskey && factorState.enrolled) { offerDevicePasskey = false; promptPasskey({ ...factorState, deviceEnrollment: false }); message('A passkey is already saved. Tap Continue with passkey to verify it.'); return; }
  if (duplicate) { offerDevicePasskey = false; message(rebindPasskey ? 'Your phone still has the old passkey. Remove the outdated HAS-Station entry from your phone’s saved passwords/passkeys, then tap Bind Face ID again.' : 'A passkey for this account is already saved in the selected authenticator. You can continue, or choose another device to add a different passkey.'); return; }
  const cancelled = error.name === 'NotAllowedError' || error.code === 'ERROR_CEREMONY_ABORTED' || error.code === 'ERROR_PASSTHROUGH_SEE_CAUSE' && error.cause?.name === 'NotAllowedError';
  message(cancelled ? 'Passkey verification was cancelled or timed out. Try again. If you lost all passkeys, contact your administrator for an identity check and security reset.' : error.message || 'Unable to verify. Please try again.', true);
}
async function action(fn) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll('#device-passkey-panel button,#passkey-panel button,#security-panel button')];
  const states = buttons.map(button => button.disabled); buttons.forEach(button => button.disabled = true);
  try { await fn(); } catch (error) { await friendlyError(error); }
  finally { busy = false; buttons.forEach((button, index) => button.disabled = states[index]); refreshPasskeyButton(); }
}
async function security() {
  const data = await api('/credentials');
  show('security-panel');
  const lastFactor = data.credentials.length <= 1;
  $('passkey-list').replaceChildren(...data.credentials.map(item => {
    const li = document.createElement('li'), label = document.createElement('span'), meta = document.createElement('small'), button = document.createElement('button');
    label.textContent = item.name;
    meta.textContent = 'Added ' + new Date(item.created).toLocaleDateString() + (item.lastUsed ? ' · Last used ' + new Date(item.lastUsed).toLocaleDateString() : ' · Not used yet');
    button.type = 'button'; button.textContent = 'Remove'; button.className = 'login-link'; button.disabled = lastFactor;
    button.onclick = () => { if (window.confirm('Remove this passkey? Other signed-in devices will need to verify again.')) action(async () => { await api('/credentials/remove', { id: item.id }); await security(); message('Passkey removed from HAS-Station. Saved copies on your devices will no longer sign in. Use another sign-in method to add a new passkey.'); }); };
    li.append(label, meta, button); return li;
  }));

}
function maybeOfferDevicePasskey() { offerDevicePasskey = localPasskeyIds() !== null && !deviceHasPasskey(factorState.credentialIds || []); }
async function finish() {
  if (rebindPasskey) return offerPasskeyRebind();
  if (managing) { await security(); message(''); return; }
  if (offerDevicePasskey) { offerDevicePasskey = false; show('device-passkey-panel'); message(''); return; }
  enter();
}
function mobileRegistration(options, timeoutMs) {
  return new Promise((resolve, reject) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'passkey-dialog-continue';
    button.textContent = 'Continue with Face ID';
    cancelPasskey.before(button);
    message('');
    openPasskeyDialog();
    cancelPasskey.hidden = false;
    cancelPasskey.onclick = () => {
      button.remove(); cancelPasskey.hidden = true; cancelPasskey.onclick = null; closePasskeyDialog();
      reject(Object.assign(new Error('Cancelled'), {code:'PASSKEY_WAIT_CANCELLED'}));
    };
    button.onclick = () => {
      button.remove();
      message('Confirm in your iPhone’s passkey prompt…');
      // Invoke WebAuthn inside this native click, after all network preparation.
      ceremony(() => startRegistration({optionsJSON: options}), timeoutMs).then(resolve, reject);
    };
  });
}
async function register(name, otherDevice = false, securityKey = false, deviceEnrollment = false) {
  name = name || (securityKey ? 'Security key' : otherDevice ? 'Phone or other device' : automaticPasskeyName);
  const prefix = deviceEnrollment ? '/device/register' : '/register';
  const request = await api(prefix + '/options', {});
  if (mobilePasskey && !otherDevice) { request.options.authenticatorSelection = { ...request.options.authenticatorSelection, authenticatorAttachment: 'platform' }; request.options.hints = ['client-device']; }
  if (otherDevice) { request.options.authenticatorSelection = { ...request.options.authenticatorSelection, authenticatorAttachment: 'cross-platform' }; request.options.hints = securityKey ? ['security-key'] : ['hybrid', 'security-key']; }
  const timeoutMs = otherDevice ? 120000 : 60000;
  let response;
  try {
    response = mobilePasskey
      ? await mobileRegistration(request.options, timeoutMs)
      : await ceremony(() => startRegistration({ optionsJSON: request.options }), timeoutMs);
  } catch(error) { error.passkeyOperation='create';throw error; }
  const result = await api(prefix + '/verify', { requestId: request.requestId, response, name });
  rememberMobilePasskey(true);
  rebindPasskey = false;
  factorState.deviceEnrollment = false;
  if (passkeySupported) { $('mobile-passkey-recovery').hidden = true; $('mobile-passkey-signin').hidden = false; $('mobile-passkey-help').hidden = false; }
  rememberPasskey(result.credentialId);
  factorState = { ...factorState, enrolled: true, recovery: false, requirePasskey: false, credentialIds: [...new Set([...(factorState.credentialIds || []), result.credentialId])] };
  offerDevicePasskey = false;
  if (managing || $('security-panel') && !$('security-panel').hidden) { await security(); message('Passkey added.'); }
  else enter();
}
function destination() {
  const next = new URLSearchParams(location.search).get('next') || '/home';
  return /^\/(?:home|profile|admin|hr|qa|QA|has-(?:pbb(?:-[a-z-]+)?|form|report(?:-dashboard)?|checklist)|attendance-request|approval-workflow)(?:\.html)?(?:\?[^#]*)?$/.test(next) ? next : '/home';
}
function enter() {
  for (const storageName of ['localStorage', 'sessionStorage']) {
    try { window[storageName].setItem('mufc_login_origin', 'has'); for (const key of ['mufc_allow_app_entry', 'mufc_auth_session_started_at', 'mufc_auth_last_activity_at']) window[storageName].setItem(key, String(Date.now())); } catch {}
  }
  location.replace(destination());
}
async function api(route, body) {
  const response = await fetch('/auth-api' + route, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: 'Bearer ' + await user.getIdToken(), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'Authentication failed. Please try again.'), { code: data.code });
  if (data.customToken) {
    const previous = authenticating; authenticating = true;
    try { user = (await signInWithCustomToken(auth, data.customToken)).user; }
    finally { authenticating = previous; }
  }
  return data;
}
const verificationSends = new Map();
const verificationCooldown = 60_000;
async function sendVerificationEmail(current = user) {
  if (!current) return;
  const button = $('verify-email');
  const key = 'has-email-verification:' + current.uid + ':' + (current.email || '');
  const previous = verificationSends.get(key);
  if (previous?.pending) return previous.pending;
  let sentAt = previous?.sentAt || 0;
  try { sentAt = Math.max(sentAt, Number(sessionStorage.getItem(key)) || 0); } catch {}
  button.hidden = false;
  button.textContent = 'Resend verification email';
  if (Date.now() - sentAt < verificationCooldown) {
    message('Verification email already sent. Check your inbox and spam folder, then sign in again. Please wait a minute before resending.');
    return;
  }
  button.disabled = true;
  message('Sending verification email…');
  const state = { sentAt, pending: null };
  verificationSends.set(key, state);
  state.pending = (async () => {
    try {
      const response=await fetch('/login-support-api/verification',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:current.email})});
      const result=await response.json();
      if(!response.ok)throw Object.assign(Error(result.error||'Unable to send verification email.'),{code:response.status===429?'auth/too-many-requests':'VERIFICATION_SEND_FAILED'});
      state.sentAt = Date.now();
      try { sessionStorage.setItem(key, String(state.sentAt)); } catch {}
      if (user?.uid === current.uid) message('Verification email sent. Check your inbox and spam folder, then sign in again.');
    } catch (error) {
      if (error.code === 'auth/too-many-requests') {
        state.sentAt = Date.now();
        try { sessionStorage.setItem(key, String(state.sentAt)); } catch {}
      }
      if (user?.uid === current.uid) message(error.code === 'auth/too-many-requests' ? 'Too many email requests. Please wait before trying again.' : 'Unable to send verification email. Tap Resend verification email to try again.', true);
    } finally {
      state.pending = null;
      button.disabled = false;
    }
  })();
  return state.pending;
}
async function completeSignIn(current) {
  user = current;
  try {
    const state = await api('/status');
    $('verify-email').hidden = true;
    if(state.passwordOnly&&state.verified)return enter();
    if (rebindPasskey && !state.needsReauthentication) {
      factorState = { ...factorState, ...state };
      if (state.verified) return offerPasskeyRebind();
    }
    factorState = { ...factorState, ...state };
    if (state.verified && forceReauth && !state.recentPasskey) { promptPasskey({ ...state, enrolled: true }); return; }
    if (state.verified && !managing) return enter();
    if (mobilePasskey && (!state.enrolled || rebindPasskey || !deviceHasPasskey(state.credentialIds || [])) && state.passwordEnrollmentAllowed && !state.verified && !state.needsReauthentication) { promptPasskey({ ...state, deviceEnrollment: true }); return; }
    if (!authenticating && await maybeAutoPasskey()) return;
    if (state.needsReauthentication) { show('has-login-form'); message('Enter your email and password again to continue.'); return; }
    if (state.verified && !state.recentPasskey) { promptPasskey({ ...state, enrolled: true }); }
    else if (state.verified) { await security(); message(''); }
    else promptPasskey(state);
  } catch (error) {
    $('verify-email').hidden = error.code !== 'EMAIL_VERIFICATION_REQUIRED';
    if (error.code === 'EMAIL_VERIFICATION_REQUIRED') {
      show('has-login-form');
      await sendVerificationEmail(current);
      return;
    }
    throw error;
  }
}
async function signInWithMobilePasskey(automatic = false) {
  if (busy || !auth) return;
  busy = authenticating = true;
  $('mobile-passkey-signin').disabled = true;
  $('mobile-passkey-signin').setAttribute('aria-busy', 'true');
  submit.disabled = true;
  message('Confirm with Face ID or your phone’s passkey…');
  try {
    const loginApi = async (route, body) => {
      const response = await fetch('/auth-api/login/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error(data.error || 'Unable to sign in with this passkey.'), { code: data.code });
      return data;
    };
    const request = await loginApi('options', {});
    request.options.hints = ['client-device'];
    const response = await ceremony(() => startAuthentication({ optionsJSON: request.options }));
    const result = await loginApi('verify', { requestId: request.requestId, response });
    const signedIn = await signInWithCustomToken(auth, result.customToken);
    rememberMobilePasskey(true);
    rebindPasskey = false;
    $('mobile-passkey-recovery').hidden = true;
    await completeSignIn(signedIn.user);
  } catch (error) {
    if (error.code === 'PASSKEY_NOT_REGISTERED') { showRebindNotice(); return; }
    const cancelled = error.name === 'NotAllowedError' || /CANCEL|ABORT/i.test(error.code || '');
    if (automatic && (cancelled || error.name === 'SecurityError' || error.name === 'InvalidStateError')) message('Tap the Face ID icon to sign in, or use your password below.');
    else message(cancelled ? 'Passkey sign-in was cancelled. Try again or sign in below.' : error.message || 'Unable to sign in. Use your password below to add a passkey for this phone.', true);
  } finally {
    busy = authenticating = false;
    document.getElementById('mobile-passkey-signin').disabled = false;
    document.getElementById('mobile-passkey-signin').removeAttribute('aria-busy');
    submit.disabled = false;
  }
}
if (passkeySupported) {
  $('mobile-passkey-signin').onclick = () => signInWithMobilePasskey();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !user) void maybeAutoPasskey(); });
}
// Backup sign-in: a 6-digit code emailed after email + password. There is no link to click, so it
// works on company computers and in email-security isolation browsers where passkeys cannot.
const codeDialog = document.createElement('dialog');
codeDialog.id = 'email-code-dialog';
codeDialog.setAttribute('aria-labelledby', 'email-code-title');
codeDialog.innerHTML = '<form method="dialog" id="email-code-form" novalidate><div class="passkey-dialog-icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="8" width="22" height="16" rx="3"/><path d="m6 10 10 7 10-7"/></svg></div><h2 id="email-code-title">Enter verification code</h2><p id="email-code-description"></p><input id="email-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="6-digit verification code"><p id="email-code-status" role="status" aria-live="polite"></p><div class="passkey-dialog-actions"><button type="submit" class="passkey-dialog-continue" id="email-code-verify">Verify and sign in</button><button type="button" class="passkey-dialog-cancel" id="email-code-resend">Send a new code</button><button type="button" class="email-code-close" id="email-code-cancel">Cancel</button></div></form>';
document.body.append(codeDialog);
let codeBusy = false;
const codeStatus = (text, error = false) => { $('email-code-status').textContent = text; $('email-code-status').classList.toggle('has-login-error', error); };
function openCodeDialog() {
  $('email-code-description').textContent = 'We sent a 6-digit code to ' + (user?.email || 'your email') + '. It can take a minute to arrive. Check spam too.';
  $('email-code').value = '';
  if (!codeDialog.open) { if (codeDialog.showModal) codeDialog.showModal(); else codeDialog.setAttribute('open', ''); }
  $('email-code').focus();
}
function closeCodeDialog() { if (codeDialog.close) codeDialog.close(); else codeDialog.removeAttribute('open'); codeStatus(''); }
async function codeStep(run) {
  if (codeBusy) return;
  codeBusy = true;
  const buttons = [...codeDialog.querySelectorAll('button')];
  buttons.forEach(button => button.disabled = true);
  try { await run(); }
  catch (error) {
    if (error.code === 'REAUTH_REQUIRED' || error.code === 'PASSKEY_REQUIRED') { closeCodeDialog(); show('has-login-form'); message('Enter your email and password again, then request a new code.', true); }
    else codeStatus(error.message || 'Unable to verify. Please try again.', true);
  } finally { codeBusy = false; buttons.forEach(button => button.disabled = false); }
}
$('factor-back').onclick = () => action(async () => {
  try { await api('/email-code/send', {}); codeStatus(''); }
  catch (error) { if (error.code !== 'EMAIL_CODE_RATE_LIMIT') throw error; openCodeDialog(); codeStatus(error.message, true); return; }
  message(''); openCodeDialog();
});
$('email-code').addEventListener('input', () => { $('email-code').value = $('email-code').value.replace(/\D/g, '').slice(0, 6); });
$('email-code-form').addEventListener('submit', event => { event.preventDefault(); void codeStep(async () => {
  const code = $('email-code').value.replace(/\D/g, '');
  if (code.length !== 6) { codeStatus('Enter the 6-digit code from your email.', true); $('email-code').focus(); return; }
  codeStatus('Verifying…');
  await api('/email-code/verify', { code });
  closeCodeDialog();
  enter();
}); });
$('email-code-resend').onclick = () => codeStep(async () => { await api('/email-code/send', {}); $('email-code').value = ''; codeStatus('A new code was sent.'); $('email-code').focus(); });
$('email-code-cancel').onclick = () => closeCodeDialog();
$('passkey-action').onclick = () => action(async () => {
  message(enrolling ? 'Follow your device instructions to create a passkey…' : 'Confirm on your device…');
  if (enrolling) return register($('passkey-name').value.trim() || (mobilePasskey ? 'My phone' : ''), false, false, factorState.deviceEnrollment);
  const request = await api('/authenticate/options', {});
  request.options.hints = ['client-device'];
  const response = await ceremony(() => startAuthentication({ optionsJSON: request.options }));
  await api('/authenticate/verify', { requestId: request.requestId, response });
  if (response?.id) rememberPasskey(response.id);
  factorState = { ...factorState, recentPasskey: true };
  if (response?.id && localPasskeyIds() && !localPasskeyIds().includes(response.id)) offerDevicePasskey = true;
  await finish();
});
$('add-security-key').onclick = () => action(() => register($('backup-name').value.trim() || 'Backup security key', true, true));
$('add-other-passkey').onclick = () => action(async () => { message('On this computer, choose another device in the system prompt. Scan the computer QR code with your phone, keep Bluetooth on, and save the passkey on your phone.'); await register($('backup-name').value.trim() || 'Phone or other device', true); });
$('add-passkey').onclick = () => action(() => register($('backup-name').value.trim()));
$('save-device-passkey').onclick = () => action(() => register($('device-passkey-name').value.trim()));
$('skip-device-passkey').onclick = () => { offerDevicePasskey = false; enter(); };
$('security-continue').onclick = enter;
$('switch-account').onclick = () => action(async () => { suppressAutoPasskey = true; await api('/logout', {}); await signOut(auth); user = null; show('has-login-form'); message(''); });
toggle.onclick = () => { const visible = password.type === 'password'; password.type = visible ? 'text' : 'password'; toggle.textContent = visible ? 'Hide' : 'Show'; toggle.setAttribute('aria-pressed', String(visible)); toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password'); };
form.onsubmit = async event => {
  event.preventDefault();
  if (busy || !auth) return;
  busy = authenticating = true; submit.disabled = true; message('Checking sign-in…');
  try { const result = await signInWithEmailAndPassword(auth, await resolveLogin(email.value.trim()), password.value); await completeSignIn(result.user); }
  catch (error) { message(error.code === 'auth/too-many-requests' ? 'Too many attempts. Please wait and try again.' : error.code?.startsWith('auth/') ? 'Unable to sign in. Check your email and password.' : error.message, true); }
  finally { password.value = ''; busy = authenticating = false; submit.disabled = false; }
};
$('verify-email').onclick = () => sendVerificationEmail();

try {
  const response = await fetch('/__/firebase/init.json'); if (!response.ok) throw new Error('Configuration unavailable');
  auth = getAuth(initializeApp(await response.json()));
  await setPersistence(auth, browserSessionPersistence);
  submit.disabled = false; message('');
  if (passkeySupported) $('mobile-passkey-signin').disabled = false;
  onAuthStateChanged(auth, current => { if (current && !authenticating) completeSignIn(current).catch(async error => { if (!await maybeAutoPasskey()) message(error.message, true); }); else if (!current) { user = null; show('has-login-form'); $('verify-email').hidden = true; submit.disabled = false; if (!authenticating) void maybeAutoPasskey(); } });
} catch { message('Unable to connect. Please reload and try again.', true); }


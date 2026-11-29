import { devicePasskeyName } from './device-passkey-name.js';
import { initializeApp } from 'firebase/app';
import { getAuth, signOut, signInWithEmailAndPassword, signInWithCustomToken, onAuthStateChanged, setPersistence, browserSessionPersistence, sendEmailVerification } from 'firebase/auth';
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
import { startRegistration, startAuthentication, browserSupportsWebAuthn } from '@simplewebauthn/browser';

const passkeySupported = browserSupportsWebAuthn();
const mobilePasskey = typeof navigator !== 'undefined' && /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent || '') && passkeySupported;
if (passkeySupported) form.insertAdjacentHTML('afterbegin', `<div class="mobile-passkey-login"><button id="mobile-passkey-signin" type="button" aria-label="Sign in with Face ID / Passkey" title="Sign in with Face ID / Passkey" disabled><svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 5H10a5 5 0 0 0-5 5v6M32 5h6a5 5 0 0 1 5 5v6M43 32v6a5 5 0 0 1-5 5h-6M16 43h-6a5 5 0 0 1-5-5v-6M16 17v5M32 17v5M25 17v11h-4M16 32c4 5 12 5 16 0"/></svg><span class="faceid-copy"><strong class="mobile-faceid-caption">${mobilePasskey ? 'Face ID / fingerprint / device PIN' : 'Sign in with passkey'}</strong><small>${mobilePasskey ? 'Use your passkey with Face ID, fingerprint, or device PIN.' : 'Use your device for a fast, secure sign in.'}</small></span><span class="faceid-card-arrow" aria-hidden="true">→</span></button><p id="mobile-passkey-help">Use Face ID to sign in.<br>First time? Sign in below to set it up.</p><div id="mobile-passkey-recovery" role="status" aria-live="polite" hidden><strong>Reconnect Face ID</strong><p>This passkey was removed from HAS-Station. The saved copy on your phone is no longer linked. Sign in below and verify your account, then add a new passkey.</p><button id="mobile-passkey-rebind" type="button">Sign in and rebind Face ID</button></div></div><div class="login-or" aria-hidden="true"><span>OR</span></div>`);

form.insertAdjacentHTML('afterend', `
<section id="factor-chooser" class="factor-chooser" hidden aria-labelledby="factor-title">
  <h3 id="factor-title">Choose a way to verify</h3>
  <div id="factor-methods" role="list"></div>
  <button id="factor-chooser-back" class="login-link" type="button">Back</button>
</section>
<section id="passkey-panel" hidden aria-labelledby="passkey-title">
  <h3 id="passkey-title">Verify your passkey</h3><p id="passkey-description"></p>
  <p class="passkey-note">On a shared computer, use your personal phone or security key. Avoid saving a passkey in a shared Windows account.</p>
  <label id="passkey-name-label" hidden>Passkey name (optional)<input id="passkey-name" maxlength="80" placeholder="My phone or security key" autocomplete="off"></label>
  <button id="passkey-action" type="button">Continue with passkey</button>
  <button id="use-recovery" class="login-link" type="button">Use a recovery code</button>
  <form id="recovery-form" hidden><label>Recovery code<input id="recovery-code" autocomplete="off" spellcheck="false" required maxlength="39" placeholder="xxxx-xxxx-xxxx-xxxx-xxxx-xxxx-xxxx-xxxx"></label><button type="submit">Recover and add a new passkey</button></form>
  <p id="recovery-help">Lost all passkeys and recovery codes? Contact your account administrator for identity verification and a security reset.</p>
  <button id="factor-back" class="login-link" type="button">Choose another method</button>
</section>
<section id="recovery-codes-panel" hidden><h3>Save your recovery codes</h3><p>Each code works once, after your email and password. Keep them somewhere safe, separate from your passkey device. These codes are shown only now.</p><pre id="recovery-codes"></pre><button id="download-codes" type="button">Download codes</button><label class="save-codes"><input id="codes-saved" type="checkbox">I have saved my recovery codes</label><button id="codes-continue" type="button" disabled>Continue</button></section>
<section id="security-panel" hidden><h3>Passkeys</h3><p>Each phone, computer, or security key can have its own passkey.</p><ul id="passkey-list"></ul><p id="recovery-count"></p><label>Passkey name (optional)<input id="backup-name" maxlength="80" placeholder="This phone or computer" autocomplete="off"></label><button id="add-passkey" type="button">Add this device</button><button id="add-other-passkey" type="button">Add a phone or another device</button><button id="add-security-key" type="button">Add a backup security key</button><button id="rotate-codes" class="login-link" type="button">Replace recovery codes</button><button id="security-continue" type="button">Continue to HAS-STATION</button></section>
<section id="device-passkey-panel" hidden><h3>Add a passkey for this device</h3><p>This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.</p><label>Passkey name (optional)<input id="device-passkey-name" maxlength="80" placeholder="This phone or computer" autocomplete="off"></label><button id="save-device-passkey" type="button">Add a passkey</button><button id="skip-device-passkey" class="login-link" type="button">Not now</button></section>
<div id="login-tools"><button id="verify-email" class="login-link" type="button" hidden>Send verification email</button><button id="reset-password" class="login-link" type="button">Forgot password?</button><button id="switch-account" class="login-link" type="button" hidden>Sign in with another account</button></div>`);
const $ = id => document.getElementById(id);
$('login-tools').after(status);
let auth, user, authenticating = false, busy = false, enrolling = false, recoveryCodes = [], offerDevicePasskey = false, rebindPasskey = false, autoPasskeyAttempted = false, suppressAutoPasskey = false, factorState = { enrolled: false };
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
  for (const id of ['has-login-form', 'factor-chooser', 'passkey-panel', 'recovery-codes-panel', 'security-panel', 'device-passkey-panel']) $(id).hidden = id !== panel;
  $('switch-account').hidden = panel === 'has-login-form';
}
const automaticPasskeyName=devicePasskeyName(navigator);
for(const id of ['passkey-name','device-passkey-name'])$(id).value=automaticPasskeyName;
$('backup-name').placeholder=automaticPasskeyName;
function promptPasskey(state) {
  $('passkey-action').hidden = false;
  factorState = { ...factorState, ...state };
  factorState.deviceEnrollment = state.deviceEnrollment === true;
  enrolling = factorState.deviceEnrollment || !state.enrolled || state.recovery;
  show('passkey-panel');
  $('passkey-title').textContent = factorState.deviceEnrollment ? 'Create a passkey on this phone' : enrolling ? 'Create your passkey' : 'Verify your passkey';
  $('passkey-description').textContent = factorState.deviceEnrollment ? 'Your password is verified. Save a passkey on this phone using Face ID, fingerprint, or your device PIN. Your other passkeys will stay active.' : state.recovery ? 'Your recovery code was accepted. Create a replacement passkey to complete sign-in.' : enrolling ? 'After email and password, use Face ID, fingerprint, Windows Hello or a security key to protect your account.' : 'Confirm using your passkey with Face ID, fingerprint, Windows Hello or a security key.';
  $('passkey-action').textContent = enrolling ? 'Create a passkey' : 'Continue with passkey';
  $('passkey-name-label').hidden = !enrolling;
  $('passkey-action').disabled = enrolling && !factorState.deviceEnrollment && !state.recovery && !state.enrollmentApproved;
  $('use-recovery').hidden = Boolean(state.recovery);
  $('factor-back').hidden = Boolean(state.recovery);
  $('recovery-form').hidden = true;
  $('passkey-authenticator-fallback')?.remove();
  message(enrolling && !factorState.deviceEnrollment && !state.recovery && !state.enrollmentApproved ? 'Contact your administrator to verify your employee identity and authorize first-time setup. No phone number is needed.' : '');
  if (!browserSupportsWebAuthn()) {
    $('passkey-action').disabled = true;
    message('This browser cannot use passkeys. Use an updated browser, or use a recovery code to enroll on a supported device.', true);
  }
}
const factorIcons = {
  passkey: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M6 19c1.2-3 3.2-4.5 6-4.5S16.8 16 18 19"/><path d="M16 8.5 18 7"/></svg>',

};
function showChooser(state) {
  factorState = { ...factorState, ...state, deviceEnrollment: false, requirePasskey: true };
  const methods = [];
  const onThisDevice = !state.enrolled || deviceHasPasskey(state.credentialIds || []);
  methods.push({ id: 'choose-passkey', kind: 'passkey', label: state.enrolled ? 'Passkey / Face ID / Windows Hello' : 'Create a passkey', detail: onThisDevice ? 'Face ID, fingerprint, Windows Hello, or a security key' : 'Use your personal phone or backup security key' });
  $('factor-methods').replaceChildren(...methods.map(method => {
    const button = document.createElement('button');
    button.type = 'button'; button.id = method.id; button.className = 'factor-option'; button.dataset.factor = method.kind; button.setAttribute('role', 'listitem');
    button.innerHTML = `<span class="factor-icon">${factorIcons[method.kind]}</span><span class="factor-copy"><strong></strong><small></small></span>`;
    button.querySelector('strong').textContent = method.label;
    button.querySelector('small').textContent = method.detail;
    button.onclick = () => {
      if (method.kind === 'passkey') {
        factorState = { ...factorState, requirePasskey: true };
        promptPasskey(factorState);
        if (factorState.enrolled) return $('passkey-action').onclick();
      }
    };
    return button;
  }));
  show('factor-chooser');
  if (mobilePasskey && state.enrolled && onThisDevice) setTimeout(() => { if (!$('factor-chooser').hidden && !busy) $('choose-passkey')?.click(); }, 0);
  if (methods.length) { message(''); const first = $('factor-methods').querySelector('button'); if (typeof first?.focus === 'function') first.focus(); }
  else message('No verification method is available for this account. Contact your administrator.', true);
}
function showCodes(codes) {
  recoveryCodes = codes;
  $('recovery-codes').textContent = codes.join('\n');
  $('codes-saved').checked = false; $('codes-continue').disabled = true;
  show('recovery-codes-panel'); message('Save these codes before continuing.');
}
function markRecoveryPending(value) { try { if(user?.uid) value ? sessionStorage.setItem('has-passkey-recovery-pending:'+user.uid,'1') : sessionStorage.removeItem('has-passkey-recovery-pending:'+user.uid); } catch {} }
function recoveryPending() { try { return !!user?.uid && sessionStorage.getItem('has-passkey-recovery-pending:'+user.uid)==='1'; } catch { return !!factorState?.recovery; } }
function promptRecoveryCode() { promptPasskey({enrolled:true,recovery:false});$('passkey-title').textContent='Recover your account';$('passkey-description').textContent='Enter an unused recovery code to create a replacement passkey on this device.';$('passkey-action').hidden=true;$('use-recovery').hidden=true;$('recovery-form').hidden=false;message('Your previous recovery authorization expired. Enter an unused recovery code to continue.',true); }
async function friendlyError(error) {
  if (error.code === 'PASSKEY_REAUTH_REQUIRED' && (factorState?.recovery || recoveryPending())) { markRecoveryPending(true);promptRecoveryCode();return; }
  if (error.code === 'PASSKEY_REAUTH_REQUIRED') { promptPasskey({ ...factorState, enrolled: true, recovery: false }); message('Verify your passkey again to manage account security.'); return; }
  if (error.code === 'REAUTH_REQUIRED' || error.code === 'PASSKEY_REQUIRED') {
    if (rebindPasskey && mobilePasskey) return showRebindNotice();
    show('has-login-form');
    return message(recoveryPending()?'Enter your email and password again, then use an unused recovery code to create a replacement passkey.':'Enter your email and password again, then verify your passkey.', true);
  }
  const duplicate = error.name === 'InvalidStateError' || error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' || /previously registered|already registered/i.test(error.message || '');
  if (duplicate) { offerDevicePasskey = false; message(rebindPasskey ? 'Your phone still has the old passkey. Remove the outdated HAS-Station entry from your phone’s saved passwords/passkeys, then tap Bind Face ID again.' : 'A passkey for this account is already saved in the selected authenticator. You can continue, or choose another device to add a different passkey.'); return; }
  const cancelled = error.name === 'NotAllowedError' || error.code === 'ERROR_CEREMONY_ABORTED' || error.code === 'ERROR_PASSTHROUGH_SEE_CAUSE' && error.cause?.name === 'NotAllowedError';
  message(cancelled ? factorState?.recovery ? 'Recovery code accepted. Passkey creation was cancelled or blocked by this browser. Tap Create a passkey to finish on this device.' : 'Passkey verification was cancelled or timed out. Try again or use your recovery code.' : error.message || 'Unable to verify. Please try again.', true);
}
async function action(fn) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll('#device-passkey-panel button,#factor-chooser button,#passkey-panel button,#security-panel button,#recovery-codes-panel button')];
  const states = buttons.map(button => button.disabled); buttons.forEach(button => button.disabled = true);
  try { await fn(); } catch (error) { await friendlyError(error); }
  finally { busy = false; buttons.forEach((button, index) => button.disabled = states[index]); $('codes-continue').disabled = !$('codes-saved').checked; }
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
  $('recovery-count').textContent = data.recoveryCodesRemaining + ' recovery codes remaining.';

}
function maybeOfferDevicePasskey() { offerDevicePasskey = localPasskeyIds() !== null && !deviceHasPasskey(factorState.credentialIds || []); }
async function finish() {
  recoveryCodes = []; $('recovery-codes').textContent = '';
  if (rebindPasskey) return offerPasskeyRebind();
  if (managing) { await security(); message(''); return; }
  if (offerDevicePasskey) { offerDevicePasskey = false; show('device-passkey-panel'); message(''); return; }
  enter();
}
async function register(name, otherDevice = false, securityKey = false, deviceEnrollment = false) {
  name = name || (securityKey ? 'Security key' : otherDevice ? 'Phone or other device' : automaticPasskeyName);
  const prefix = deviceEnrollment ? '/device/register' : '/register';
  const request = await api(prefix + '/options', {});
  if (mobilePasskey && !otherDevice) { request.options.authenticatorSelection = { ...request.options.authenticatorSelection, authenticatorAttachment: 'platform' }; request.options.hints = ['client-device']; }
  if (otherDevice) { request.options.authenticatorSelection = { ...request.options.authenticatorSelection, authenticatorAttachment: 'cross-platform' }; request.options.hints = securityKey ? ['security-key'] : ['hybrid', 'security-key']; }
  const response = await startRegistration({ optionsJSON: request.options });
  const result = await api(prefix + '/verify', { requestId: request.requestId, response, name });
  rememberMobilePasskey(true);
  markRecoveryPending(false);
  rebindPasskey = false;
  factorState.deviceEnrollment = false;
  if (passkeySupported) { $('mobile-passkey-recovery').hidden = true; $('mobile-passkey-signin').hidden = false; $('mobile-passkey-help').hidden = false; }
  rememberPasskey(result.credentialId);
  factorState = { ...factorState, enrolled: true, recovery: false, requirePasskey: false, credentialIds: [...new Set([...(factorState.credentialIds || []), result.credentialId])] };
  offerDevicePasskey = false;
  if (result.recoveryCodes) showCodes(result.recoveryCodes);
  else if (managing || $('security-panel') && !$('security-panel').hidden) { await security(); message('Passkey added.'); }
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
      await sendEmailVerification(current);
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
    if (rebindPasskey && !state.needsReauthentication) {
      factorState = { ...factorState, ...state };
      if (state.verified) return offerPasskeyRebind();
    }
    factorState = { ...factorState, ...state };
    if(state.verified)markRecoveryPending(false);
    if (state.verified && forceReauth && !state.recentPasskey) { promptPasskey({ ...state, enrolled: true }); return; }
    if (state.verified && !managing) return enter();
    if(state.recovery){markRecoveryPending(true);promptPasskey(state);return;}
    if(!state.enrolled)markRecoveryPending(false);
    if(recoveryPending()&&!state.needsReauthentication){promptRecoveryCode();return;}
    if (mobilePasskey && state.passwordEnrollmentAllowed && !state.verified && !state.recovery && !state.needsReauthentication) { promptPasskey({ ...state, deviceEnrollment: true }); return; }
    if (!authenticating && await maybeAutoPasskey()) return;
    if (state.needsReauthentication) { show('has-login-form'); message('Enter your email and password again to continue.'); return; }
    if (state.verified && !state.recentPasskey) { promptPasskey({ ...state, enrolled: true }); }
    else if (state.verified) { await security(); message(''); }
    else if (state.recovery) promptPasskey(state);
    else showChooser(state);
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
    const response = await startAuthentication({ optionsJSON: request.options });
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
$('factor-chooser-back').onclick = () => { show('has-login-form'); message(''); };
$('factor-back').onclick = () => showChooser(factorState);
$('passkey-action').onclick = () => action(async () => {
  message(enrolling ? 'Follow your device instructions to create a passkey…' : 'Confirm on your device…');
  if (enrolling) return register($('passkey-name').value.trim() || (mobilePasskey ? 'My phone' : ''), false, false, factorState.deviceEnrollment);
  const request = await api('/authenticate/options', {});
  request.options.hints = ['client-device'];
  const response = await startAuthentication({ optionsJSON: request.options });
  await api('/authenticate/verify', { requestId: request.requestId, response });
  markRecoveryPending(false);
  if (response?.id) rememberPasskey(response.id);
  factorState = { ...factorState, recentPasskey: true };
  if (response?.id && localPasskeyIds() && !localPasskeyIds().includes(response.id)) offerDevicePasskey = true;
  await finish();
});
$('use-recovery').onclick = () => { $('recovery-form').hidden = !$('recovery-form').hidden; };
$('recovery-form').onsubmit = event => { event.preventDefault(); action(async () => {
  await api('/recovery', { code: $('recovery-code').value.trim() });
  $('recovery-code').value = '';
  markRecoveryPending(true);
  promptPasskey({ enrolled: true, recovery: true });
  message('Recovery code accepted. Follow your device instructions to create a replacement passkey…');
  await register($('passkey-name').value.trim());
}); };
$('codes-saved').onchange = () => { $('codes-continue').disabled = !$('codes-saved').checked; };
$('codes-continue').onclick = () => { if ($('codes-saved').checked) action(finish); };
$('download-codes').onclick = () => {
  const blob = new Blob(['HAS-STATION recovery codes\nAccount: '+user.email+'\nEach code works once after email/password sign-in.\n\n'+recoveryCodes.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = 'HAS-STATION-recovery-codes.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('add-security-key').onclick = () => action(() => register($('backup-name').value.trim() || 'Backup security key', true, true));
$('add-other-passkey').onclick = () => action(async () => { message('On this computer, choose another device in the system prompt. Scan the computer QR code with your phone, keep Bluetooth on, and save the passkey on your phone.'); await register($('backup-name').value.trim() || 'Phone or other device', true); });
$('add-passkey').onclick = () => action(() => register($('backup-name').value.trim()));
$('save-device-passkey').onclick = () => action(() => register($('device-passkey-name').value.trim()));
$('skip-device-passkey').onclick = () => { offerDevicePasskey = false; enter(); };
$('rotate-codes').onclick = () => { if (window.confirm('Replace all previous recovery codes? Save the new codes before leaving this page.')) action(async () => showCodes((await api('/recovery/rotate', {})).recoveryCodes)); };
$('security-continue').onclick = enter;
$('switch-account').onclick = () => action(async () => { suppressAutoPasskey = true;markRecoveryPending(false); await api('/logout', {}); await signOut(auth); user = null; show('has-login-form'); recoveryCodes = []; $('recovery-codes').textContent = ''; message(''); });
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
$('reset-password').onclick = async () => {
  if (!email.value.trim() || !email.reportValidity()) { email.focus(); return; }
  try { const response=await fetch('/auth-api/password-reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:await resolveLogin(email.value.trim())})}); if(!response.ok)throw Error('Unable to send'); message('If this account exists, a password reset email has been sent.'); } catch { message('Unable to send password reset email. Please try again later.', true); }
};
try {
  const response = await fetch('/__/firebase/init.json'); if (!response.ok) throw new Error('Configuration unavailable');
  auth = getAuth(initializeApp(await response.json()));
  await setPersistence(auth, browserSessionPersistence);
  submit.disabled = false; message('');
  if (passkeySupported) $('mobile-passkey-signin').disabled = false;
  onAuthStateChanged(auth, current => { if (current && !authenticating) completeSignIn(current).catch(async error => { if (!await maybeAutoPasskey()) message(error.message, true); }); else if (!current) { user = null; show('has-login-form'); $('verify-email').hidden = true; submit.disabled = false; if (!authenticating) void maybeAutoPasskey(); } });
} catch { message('Unable to connect. Please reload and try again.', true); }


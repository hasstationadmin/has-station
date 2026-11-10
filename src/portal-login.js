import { initializeApp } from 'firebase/app';
import { getAuth, signOut, signInWithEmailAndPassword, signInWithCustomToken, onAuthStateChanged, setPersistence, browserSessionPersistence, sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth';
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
if (passkeySupported) form.insertAdjacentHTML('afterbegin', `<div class="mobile-passkey-login"><button id="mobile-passkey-signin" type="button" aria-label="Sign in with Face ID / Passkey" title="Sign in with Face ID / Passkey" disabled><svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 5H10a5 5 0 0 0-5 5v6M32 5h6a5 5 0 0 1 5 5v6M43 32v6a5 5 0 0 1-5 5h-6M16 43h-6a5 5 0 0 1-5-5v-6M16 17v5M32 17v5M25 17v11h-4M16 32c4 5 12 5 16 0"/></svg><span class="faceid-copy"><strong class="mobile-faceid-caption">${mobilePasskey ? 'Sign in with Face ID' : 'Sign in with passkey'}</strong><small>${mobilePasskey ? 'Use Face ID for a fast, secure sign in.' : 'Use your device for a fast, secure sign in.'}</small></span><span class="faceid-card-arrow" aria-hidden="true">→</span></button><p id="mobile-passkey-help">Use Face ID to sign in.<br>First time? Sign in below to set it up.</p><div id="mobile-passkey-recovery" role="status" aria-live="polite" hidden><strong>Reconnect Face ID</strong><p>This passkey was removed from HAS-Station. The saved copy on your phone is no longer linked. Sign in below and verify your account, then add a new passkey.</p><button id="mobile-passkey-rebind" type="button">Sign in and rebind Face ID</button></div></div><div class="login-or" aria-hidden="true"><span>OR</span></div>`);

form.insertAdjacentHTML('afterend', `
<section id="factor-chooser" class="factor-chooser" hidden aria-labelledby="factor-title">
  <h3 id="factor-title">Choose a way to verify</h3>
  <div id="factor-methods" role="list"></div>
  <button id="factor-chooser-back" class="login-link" type="button">Back</button>
</section>
<section id="authenticator-panel" hidden aria-labelledby="authenticator-title">
  <h3 id="authenticator-title">Microsoft Authenticator</h3>
  <p id="authenticator-description"></p>
  <img id="authenticator-qr" alt="" width="220" height="220" hidden>
  <p id="authenticator-secret" hidden></p>
  <form id="authenticator-form"><label>6-digit code<input id="authenticator-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,8}" maxlength="8" required></label><button type="submit">Verify code</button></form>
  <button id="authenticator-lost" class="login-link" type="button">Authenticator deleted? Rebind securely</button><button id="authenticator-back" class="login-link" type="button">Choose another method</button>
</section>
<section id="passkey-panel" hidden aria-labelledby="passkey-title">
  <h3 id="passkey-title">Verify your passkey</h3><p id="passkey-description"></p>
  <p class="passkey-note">On a shared computer, use your personal phone or security key. Avoid saving a passkey in a shared Windows account.</p>
  <label id="passkey-name-label" hidden>Name this passkey<input id="passkey-name" maxlength="80" placeholder="My phone or security key" autocomplete="off"></label>
  <button id="passkey-action" type="button">Continue with passkey</button>
  <button id="use-recovery" class="login-link" type="button">Use a recovery code</button>
  <form id="recovery-form" hidden><label>Recovery code<input id="recovery-code" autocomplete="off" spellcheck="false" required maxlength="39" placeholder="xxxx-xxxx-xxxx-xxxx-xxxx-xxxx-xxxx-xxxx"></label><button type="submit">Recover and add a new passkey</button></form>
  <p id="recovery-help">Lost all passkeys and recovery codes? Contact your account administrator for identity verification and a security reset.</p>
  <button id="factor-back" class="login-link" type="button">Choose another method</button>
</section>
<section id="recovery-codes-panel" hidden><h3>Save your recovery codes</h3><p>Each code works once, after your email and password. Keep them somewhere safe, separate from your passkey device. These codes are shown only now.</p><pre id="recovery-codes"></pre><button id="download-codes" type="button">Download codes</button><label class="save-codes"><input id="codes-saved" type="checkbox">I have saved my recovery codes</label><button id="codes-continue" type="button" disabled>Continue</button></section>
<section id="security-panel" hidden><h3>Passkeys</h3><p>Each phone, computer, or security key can have its own passkey.</p><ul id="passkey-list"></ul><p id="recovery-count"></p><label>Name a new passkey<input id="backup-name" maxlength="80" placeholder="This phone or computer" autocomplete="off"></label><button id="add-passkey" type="button">Add this device</button><button id="add-other-passkey" type="button">Add a phone or another device</button><button id="rotate-codes" class="login-link" type="button">Replace recovery codes</button><button id="security-continue" type="button">Continue to HAS-STATION</button></section>
<section id="device-passkey-panel" hidden><h3>Add a passkey for this device</h3><p>This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.</p><label>Name this passkey<input id="device-passkey-name" maxlength="80" placeholder="This phone or computer" autocomplete="off"></label><button id="save-device-passkey" type="button">Add a passkey</button><button id="skip-device-passkey" class="login-link" type="button">Not now</button></section>
<div id="login-tools"><button id="verify-email" class="login-link" type="button" hidden>Send verification email</button><button id="reset-password" class="login-link" type="button">Forgot password?</button><button id="switch-account" class="login-link" type="button" hidden>Sign in with another account</button></div>`);
const $ = id => document.getElementById(id);
$('login-tools').after(status);
let auth, user, authenticating = false, busy = false, enrolling = false, recoveryCodes = [], offerDevicePasskey = false, rebindPasskey = false, autoPasskeyAttempted = false, suppressAutoPasskey = false, factorState = { enrolled: false, authenticator: false };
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
const managing = new URLSearchParams(location.search).get('security') === 'passkeys';
function message(text, error = false) { status.textContent = text; status.classList.toggle('has-login-error', error); }
function show(panel) {
  for (const id of ['has-login-form', 'factor-chooser', 'authenticator-panel', 'passkey-panel', 'recovery-codes-panel', 'security-panel', 'device-passkey-panel']) $(id).hidden = id !== panel;
  $('switch-account').hidden = panel === 'has-login-form';
}
function promptPasskey(state) {
  $('passkey-action').hidden = false;
  enrolling = !state.enrolled || state.recovery;
  show('passkey-panel');
  $('passkey-title').textContent = enrolling ? 'Create your passkey' : 'Verify your passkey';
  $('passkey-description').textContent = state.recovery ? 'Your recovery code was accepted. Create a replacement passkey to complete sign-in.' : enrolling ? 'After email and password, use Face ID, fingerprint, Windows Hello or a security key to protect your account.' : 'Confirm using your passkey with Face ID, fingerprint, Windows Hello or a security key.';
  $('passkey-action').textContent = enrolling ? 'Create a passkey' : 'Continue with passkey';
  $('passkey-name-label').hidden = !enrolling;
  $('use-recovery').hidden = enrolling;
  $('factor-back').hidden = Boolean(state.recovery);
  $('recovery-form').hidden = true;
  $('passkey-authenticator-fallback')?.remove();
  if (!enrolling && browserSupportsWebAuthn()) setTimeout(() => { if (!$('passkey-panel').hidden && !busy) $('passkey-action').click(); }, 0);
  message('');
  if (!browserSupportsWebAuthn()) {
    $('passkey-action').disabled = true;
    message('This browser cannot use passkeys. Use an updated browser, or use a recovery code to enroll on a supported device.', true);
  }
}
const factorIcons = {
  passkey: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M6 19c1.2-3 3.2-4.5 6-4.5S16.8 16 18 19"/><path d="M16 8.5 18 7"/></svg>',
  totp: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 7h6M10 17h4"/></svg>',
};
function showChooser(state) {
  factorState = { ...factorState, ...state, enrollTotp: false };
  const methods = [];
  const onThisDevice = !state.enrolled || deviceHasPasskey(state.credentialIds || []);
  if (state.enrolled) methods.push({ id: 'choose-passkey', kind: 'passkey', label: 'Passkey / Face ID / Windows Hello', detail: onThisDevice ? 'Face ID, fingerprint, Windows Hello, or a security key' : 'Try a passkey on this device; Authenticator is available if needed' });
  if (state.authenticator) methods.push({ id: 'choose-authenticator', kind: 'totp', label: 'Microsoft Authenticator', detail: onThisDevice ? 'Enter the 6-digit code from the app' : 'Easier on a new phone or computer' });
  else methods.push({ id: 'choose-authenticator-setup', kind: 'totp-setup', label: 'Set up Microsoft Authenticator', detail: 'Scan a QR code, then enter the 6-digit code' });
  $('factor-methods').replaceChildren(...methods.map(method => {
    const button = document.createElement('button');
    button.type = 'button'; button.id = method.id; button.className = 'factor-option'; button.dataset.factor = method.kind; button.setAttribute('role', 'listitem');
    button.innerHTML = `<span class="factor-icon">${factorIcons[method.kind === 'totp-setup' ? 'totp' : method.kind]}</span><span class="factor-copy"><strong></strong><small></small></span>`;
    button.querySelector('strong').textContent = method.label;
    button.querySelector('small').textContent = method.detail;
    button.onclick = () => {
      if (method.kind === 'passkey') {
        factorState = { ...factorState, enrollTotp: false };
        promptPasskey(factorState);
        if (factorState.enrolled) return $('passkey-action').onclick();
      }
      else action(() => openAuthenticator());
    };
    return button;
  }));
  show('factor-chooser');
  if (mobilePasskey && state.enrolled && onThisDevice) setTimeout(() => { if (!$('factor-chooser').hidden && !busy) $('choose-passkey')?.click(); }, 0);
  if (methods.length) { message(''); const first = $('factor-methods').querySelector('button'); if (typeof first?.focus === 'function') first.focus(); }
  else message('No verification method is available for this account. Contact your administrator.', true);
}
async function openAuthenticator({ verifiedPasskey = false } = {}) {
  const replacing = verifiedPasskey && factorState.replaceTotp;
  if (replacing) factorState = { ...factorState, authenticator: false, replaceTotp: false };
  if (!factorState.authenticator && factorState.enrolled && !verifiedPasskey) {
    factorState = { ...factorState, enrollTotp: true };
    promptPasskey(factorState);
    $('passkey-description').textContent = 'Verify your passkey first. You can then set up Microsoft Authenticator.';
    return;
  }
  show('authenticator-panel');
  $('authenticator-code').value = '';
  if (factorState.authenticator) {
    $('authenticator-title').textContent = 'Microsoft Authenticator';
    $('authenticator-description').textContent = 'Enter the 6-digit code currently shown in Microsoft Authenticator.';
    $('authenticator-qr').hidden = true;
    $('authenticator-secret').hidden = true;
    $('authenticator-form').dataset.mode = 'verify';
    message('');
    return;
  }
  const setup = await api('/totp/enroll', {});
  $('authenticator-title').textContent = 'Set up Microsoft Authenticator';
  $('authenticator-description').textContent = 'Add an account in Microsoft Authenticator and scan this QR code, then enter the 6-digit code.';
  $('authenticator-qr').hidden = !setup.qr;
  if (setup.qr) { $('authenticator-qr').src = setup.qr; $('authenticator-qr').alt = 'Microsoft Authenticator setup QR code'; }
  $('authenticator-secret').hidden = false;
  $('authenticator-secret').textContent = 'Or enter this key manually: ' + setup.secret;
  $('authenticator-form').dataset.mode = 'confirm';
  message('');
}
function showCodes(codes) {
  recoveryCodes = codes;
  $('recovery-codes').textContent = codes.join('\n');
  $('codes-saved').checked = false; $('codes-continue').disabled = true;
  show('recovery-codes-panel'); message('Save these codes before continuing.');
}
async function friendlyError(error) {
  if (error.code === 'REAUTH_REQUIRED' || error.code === 'PASSKEY_REQUIRED') {
    if (rebindPasskey && mobilePasskey) return showRebindNotice();
    show('has-login-form');
    return message('Enter your email and password again, then verify your passkey.', true);
  }
  const duplicate = error.name === 'InvalidStateError' || error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' || /previously registered|already registered/i.test(error.message || '');
  if (duplicate) { offerDevicePasskey = false; message(rebindPasskey ? 'Your phone still has the old passkey. Remove the outdated HAS-Station entry from your phone’s saved passwords/passkeys, then tap Bind Face ID again.' : 'A passkey for this account is already saved in the selected authenticator. You can continue, or choose another device to add a different passkey.'); return; }
  const cancelled = error.name === 'NotAllowedError' || error.code === 'ERROR_CEREMONY_ABORTED' || error.code === 'ERROR_PASSTHROUGH_SEE_CAUSE' && error.cause?.name === 'NotAllowedError';
  if (cancelled && factorState.authenticator && factorState.enrolled) {
    factorState = { ...factorState, offerPasskeyAfterAuthenticator: true };
    await openAuthenticator();
    message('');
    return;
  }
  message(cancelled ? 'Passkey verification was cancelled or timed out. Try again or use your recovery code.' : error.message || 'Unable to verify. Please try again.', true);
}
async function action(fn) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll('#device-passkey-panel button,#factor-chooser button,#authenticator-panel button,#passkey-panel button,#security-panel button,#recovery-codes-panel button')];
  const states = buttons.map(button => button.disabled); buttons.forEach(button => button.disabled = true);
  try { await fn(); } catch (error) { await friendlyError(error); }
  finally { busy = false; buttons.forEach((button, index) => button.disabled = states[index]); $('codes-continue').disabled = !$('codes-saved').checked; }
}
async function security() {
  const data = await api('/credentials');
  show('security-panel');
  const lastFactor = data.credentials.length <= 1 && !data.authenticator;
  $('passkey-list').replaceChildren(...data.credentials.map(item => {
    const li = document.createElement('li'), label = document.createElement('span'), meta = document.createElement('small'), button = document.createElement('button');
    label.textContent = item.name;
    meta.textContent = 'Added ' + new Date(item.created).toLocaleDateString() + (item.lastUsed ? ' · Last used ' + new Date(item.lastUsed).toLocaleDateString() : ' · Not used yet');
    button.type = 'button'; button.textContent = 'Remove'; button.className = 'login-link'; button.disabled = lastFactor;
    button.onclick = () => { if (window.confirm('Remove this passkey? Other signed-in devices will need to verify again.')) action(async () => { await api('/credentials/remove', { id: item.id }); await security(); message('Passkey removed from HAS-Station. Saved copies on your devices will no longer sign in. Use another sign-in method to add a new passkey.'); }); };
    li.append(label, meta, button); return li;
  }));
  $('recovery-count').textContent = data.recoveryCodesRemaining + ' recovery codes remaining.';
  const totp = document.createElement('button');
  totp.type = 'button'; totp.className = 'login-link';
  totp.textContent = data.authenticator ? 'Reset Microsoft Authenticator' : 'Set up Microsoft Authenticator';
  totp.onclick = () => action(async () => {
    if (data.authenticator && !window.confirm('Reset Microsoft Authenticator? The current app entry will stop working until you verify a new code.')) return;
    // Keep the old binding active until the replacement code is confirmed.
    factorState = { ...factorState, authenticator: false };
    await openAuthenticator();
  });
  document.getElementById('manage-authenticator')?.remove(); totp.id = 'manage-authenticator';
  $('recovery-count').before(totp);
}
function maybeOfferDevicePasskey() { offerDevicePasskey = localPasskeyIds() !== null && !deviceHasPasskey(factorState.credentialIds || []); }
async function finish() {
  recoveryCodes = []; $('recovery-codes').textContent = '';
  if (rebindPasskey) return offerPasskeyRebind();
  if (managing) { await security(); message(''); return; }
  if (!factorState.authenticator && factorState.enrolled) {
    factorState = { ...factorState, enrollTotp: true };
    promptPasskey(factorState);
    $('passkey-description').textContent = 'Set up Microsoft Authenticator to finish securing your account.';
    return;
  }
  if (offerDevicePasskey) { offerDevicePasskey = false; show('device-passkey-panel'); message(''); return; }
  enter();
}
async function register(name, otherDevice = false) {
  const request = await api('/register/options', {});
  if (otherDevice) { request.options.authenticatorSelection = { ...request.options.authenticatorSelection, authenticatorAttachment: 'cross-platform' }; request.options.hints = ['hybrid', 'security-key']; }
  const response = await startRegistration({ optionsJSON: request.options });
  const result = await api('/register/verify', { requestId: request.requestId, response, name });
  rememberMobilePasskey(true);
  rebindPasskey = false;
  if (passkeySupported) { $('mobile-passkey-recovery').hidden = true; $('mobile-passkey-signin').hidden = false; $('mobile-passkey-help').hidden = false; }
  rememberPasskey(result.credentialId);
  factorState = { ...factorState, enrolled: true, requirePasskey: false, credentialIds: [...new Set([...(factorState.credentialIds || []), result.credentialId])] };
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
  return data;
}
async function completeSignIn(current) {
  user = current;
  try {
    const state = await api('/status');
    $('verify-email').hidden = true;
    if (rebindPasskey && !state.needsReauthentication) {
      factorState = { ...factorState, ...state };
      if (state.verified) return offerPasskeyRebind();
      if (state.authenticator) return openAuthenticator();
    }
    if (state.verified && !managing) return enter();
    if (!authenticating && await maybeAutoPasskey()) return;
    if (state.needsReauthentication) { show('has-login-form'); message('Enter your email and password again to continue.'); return; }
    if (state.verified) { await security(); message(''); }
    else if (state.recovery) promptPasskey(state);
    else showChooser(state);
  } catch (error) {
    $('verify-email').hidden = error.code !== 'EMAIL_VERIFICATION_REQUIRED';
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
$('authenticator-back').onclick = () => showChooser(factorState);
$('factor-back').onclick = () => showChooser(factorState);
$('authenticator-form').onsubmit = event => { event.preventDefault(); action(async () => {
  const mode = $('authenticator-form').dataset.mode;
  const code = $('authenticator-code').value.trim();
  await api(mode === 'confirm' ? '/totp/confirm' : '/totp/verify', { code });
  $('authenticator-code').value = '';
  factorState = { ...factorState, authenticator: true };
  if (rebindPasskey || factorState.offerPasskeyAfterAuthenticator || !factorState.enrolled || !deviceHasPasskey(factorState.credentialIds || [])) {
    factorState = { ...factorState, offerPasskeyAfterAuthenticator: false };
    offerDevicePasskey = false;
    offerPasskeyRebind();
    return;
  }
  maybeOfferDevicePasskey();
  await finish();
}); };
$('passkey-action').onclick = () => action(async () => {
  message(enrolling ? 'Follow your device instructions to create a passkey…' : 'Confirm on your device…');
  if (enrolling) return register($('passkey-name').value.trim());
  const request = await api('/authenticate/options', {});
  request.options.hints = ['client-device'];
  const response = await startAuthentication({ optionsJSON: request.options });
  await api('/authenticate/verify', { requestId: request.requestId, response });
  if (response?.id) rememberPasskey(response.id);
  if (factorState.enrollTotp || !factorState.authenticator) { factorState = { ...factorState, enrollTotp: false }; await openAuthenticator({ verifiedPasskey: true }); return; }
  if (response?.id && localPasskeyIds() && !localPasskeyIds().includes(response.id)) offerDevicePasskey = true;
  await finish();
});
$('use-recovery').onclick = () => { $('recovery-form').hidden = !$('recovery-form').hidden; };
$('recovery-form').onsubmit = event => { event.preventDefault(); action(async () => {
  await api('/recovery', { code: $('recovery-code').value.trim() });
  $('recovery-code').value = '';
  promptPasskey({ enrolled: true, recovery: true });
}); };
$('codes-saved').onchange = () => { $('codes-continue').disabled = !$('codes-saved').checked; };
$('codes-continue').onclick = () => { if ($('codes-saved').checked) action(finish); };
$('download-codes').onclick = () => {
  const blob = new Blob(['HAS-STATION recovery codes\nAccount: '+user.email+'\nEach code works once after email/password sign-in.\n\n'+recoveryCodes.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = 'HAS-STATION-recovery-codes.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('add-other-passkey').onclick = () => action(async () => { message('On this computer, choose another device in the system prompt. Scan the computer QR code with your phone, keep Bluetooth on, and save the passkey on your phone.'); await register($('backup-name').value.trim() || 'Phone or other device', true); });
$('authenticator-lost').onclick = () => { if (factorState.enrolled) { factorState = { ...factorState, enrollTotp: true, replaceTotp: true }; promptPasskey(factorState); $('passkey-description').textContent = 'Verify your saved passkey first, then scan a new Authenticator setup QR code. If no passkey is accessible, use a recovery code below or contact your administrator.'; } else { promptPasskey({ ...factorState, enrolled: true }); $('passkey-action').hidden = true; $('recovery-form').hidden = false; message('Use a saved recovery code to enroll a replacement passkey, then open security settings to rebind Authenticator. Without a recovery code, contact your administrator for identity verification.'); } };
$('add-passkey').onclick = () => action(() => register($('backup-name').value.trim()));
$('save-device-passkey').onclick = () => action(() => register($('device-passkey-name').value.trim()));
$('skip-device-passkey').onclick = () => { offerDevicePasskey = false; enter(); };
$('rotate-codes').onclick = () => { if (window.confirm('Replace all previous recovery codes? Save the new codes before leaving this page.')) action(async () => showCodes((await api('/recovery/rotate', {})).recoveryCodes)); };
$('security-continue').onclick = enter;
$('switch-account').onclick = () => action(async () => { suppressAutoPasskey = true; await api('/logout', {}); await signOut(auth); user = null; show('has-login-form'); recoveryCodes = []; $('recovery-codes').textContent = ''; message(''); });
toggle.onclick = () => { const visible = password.type === 'password'; password.type = visible ? 'text' : 'password'; toggle.textContent = visible ? 'Hide' : 'Show'; toggle.setAttribute('aria-pressed', String(visible)); toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password'); };
form.onsubmit = async event => {
  event.preventDefault();
  if (busy || !auth) return;
  busy = authenticating = true; submit.disabled = true; message('Checking sign-in…');
  try { const result = await signInWithEmailAndPassword(auth, await resolveLogin(email.value.trim()), password.value); await completeSignIn(result.user); }
  catch (error) { message(error.code === 'auth/too-many-requests' ? 'Too many attempts. Please wait and try again.' : error.code?.startsWith('auth/') ? 'Unable to sign in. Check your email and password.' : error.message, true); }
  finally { password.value = ''; busy = authenticating = false; submit.disabled = false; }
};
$('verify-email').onclick = async () => { try { await sendEmailVerification(user); message('Verification email sent. Check your inbox, then sign in again.'); } catch { message('Unable to send verification email. Please try again later.', true); } };
$('reset-password').onclick = async () => {
  if (!email.value.trim() || !email.reportValidity()) { email.focus(); return; }
  try { await sendPasswordResetEmail(auth, email.value.trim()); message('If this account exists, a password reset email has been sent.'); } catch { message('Unable to send password reset email. Please try again later.', true); }
};
try {
  const response = await fetch('/__/firebase/init.json'); if (!response.ok) throw new Error('Configuration unavailable');
  auth = getAuth(initializeApp(await response.json()));
  await setPersistence(auth, browserSessionPersistence);
  submit.disabled = false; message('');
  if (passkeySupported) $('mobile-passkey-signin').disabled = false;
  onAuthStateChanged(auth, current => { if (current && !authenticating) completeSignIn(current).catch(async error => { if (!await maybeAutoPasskey()) message(error.message, true); }); else if (!current) { user = null; show('has-login-form'); $('verify-email').hidden = true; submit.disabled = false; if (!authenticating) void maybeAutoPasskey(); } });
} catch { message('Unable to connect. Please reload and try again.', true); }

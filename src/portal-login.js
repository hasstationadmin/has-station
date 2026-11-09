import { initializeApp } from 'firebase/app';
import { getAuth, signOut, signInWithEmailAndPassword, onAuthStateChanged, setPersistence, browserSessionPersistence, sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth';
import './portal-login.css';

const form = document.getElementById('has-login-form');
const email = document.getElementById('has-login-email');
const password = document.getElementById('has-login-password');
const submit = document.getElementById('has-signin');
const status = document.getElementById('has-login-status');
const toggle = document.getElementById('toggle-password');
import { startRegistration, startAuthentication, browserSupportsWebAuthn } from '@simplewebauthn/browser';

form.insertAdjacentHTML('afterend', `
<section id="factor-chooser" class="factor-chooser" hidden aria-labelledby="factor-title">
  <h3 id="factor-title">Choose a way to verify</h3>
  <div id="factor-methods" role="list"></div>
  <button id="factor-chooser-back" type="button">Back</button>
</section>
<section id="email-otp-panel" hidden aria-labelledby="email-otp-title">
  <h3 id="email-otp-title">Email code</h3>
  <p id="email-otp-description">Enter the 6-digit code sent to your email.</p>
  <form id="email-otp-form"><label>6-digit code<input id="email-otp-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,8}" maxlength="8" required></label><button type="submit">Verify code</button></form>
  <button id="email-otp-resend" class="login-link" type="button">Send another code</button>
  <button id="email-otp-back" class="login-link" type="button">Choose another method</button>
</section>
<section id="authenticator-panel" hidden aria-labelledby="authenticator-title">
  <h3 id="authenticator-title">Microsoft Authenticator</h3>
  <p id="authenticator-description"></p>
  <img id="authenticator-qr" alt="" width="220" height="220" hidden>
  <p id="authenticator-secret" hidden></p>
  <form id="authenticator-form"><label>6-digit code<input id="authenticator-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,8}" maxlength="8" required></label><button type="submit">Verify code</button></form>
  <button id="authenticator-back" class="login-link" type="button">Choose another method</button>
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
<section id="security-panel" hidden><h3>Passkeys &amp; recovery</h3><p>Add a spare phone or security key so you can still sign in if a device is lost.</p><ul id="passkey-list"></ul><p id="recovery-count"></p><label>Name a new passkey<input id="backup-name" maxlength="80" placeholder="Spare phone or security key" autocomplete="off"></label><button id="add-passkey" type="button">Add a backup passkey</button><button id="rotate-codes" class="login-link" type="button">Replace recovery codes</button><button id="security-continue" type="button">Continue to HAS-STATION</button></section>
<div id="login-tools"><button id="verify-email" class="login-link" type="button" hidden>Send verification email</button><button id="reset-password" class="login-link" type="button">Forgot password?</button><button id="switch-account" class="login-link" type="button" hidden>Sign in with another account</button></div>`);
const $ = id => document.getElementById(id);
$('login-tools').after(status);
let auth, user, authenticating = false, busy = false, enrolling = false, recoveryCodes = [], factorState = { enrolled: false, authenticator: false };
const managing = new URLSearchParams(location.search).get('security') === 'passkeys';
function message(text, error = false) { status.textContent = text; status.classList.toggle('has-login-error', error); }
function show(panel) {
  for (const id of ['has-login-form', 'factor-chooser', 'authenticator-panel', 'email-otp-panel', 'passkey-panel', 'recovery-codes-panel', 'security-panel']) $(id).hidden = id !== panel;
  $('switch-account').hidden = panel === 'has-login-form';
}
function promptPasskey(state) {
  enrolling = !state.enrolled || state.recovery;
  show('passkey-panel');
  $('passkey-title').textContent = enrolling ? 'Create your passkey' : 'Verify your passkey';
  $('passkey-description').textContent = state.recovery ? 'Your recovery code was accepted. Create a replacement passkey to complete sign-in.' : enrolling ? 'After email and password, use Face ID, fingerprint, Windows Hello or a security key to protect your account.' : 'Confirm using your passkey with Face ID, fingerprint, Windows Hello or a security key.';
  $('passkey-action').textContent = enrolling ? 'Create a passkey' : 'Continue with passkey';
  $('passkey-name-label').hidden = !enrolling;
  $('use-recovery').hidden = enrolling;
  $('factor-back').hidden = Boolean(state.recovery);
  $('recovery-form').hidden = true;
  message('');
  if (!browserSupportsWebAuthn()) {
    $('passkey-action').disabled = true;
    message('This browser cannot use passkeys. Use an updated browser, or use a recovery code to enroll on a supported device.', true);
  }
}
const factorIcons = {
  passkey: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M6 19c1.2-3 3.2-4.5 6-4.5S16.8 16 18 19"/><path d="M16 8.5 18 7"/></svg>',
  totp: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 7h6M10 17h4"/></svg>',
  email: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>',
};
function showChooser(state) {
  factorState = state;
  const methods = [];
  if (state.enrolled || (!state.authenticator && !state.email && browserSupportsWebAuthn())) methods.push({ id: 'choose-passkey', kind: 'passkey', label: 'Passkey / Face ID / Windows Hello' });
  if (state.authenticator) methods.push({ id: 'choose-authenticator', kind: 'totp', label: 'Microsoft Authenticator 6-digit code' });
  if (state.email) methods.push({ id: 'choose-email', kind: 'email', label: 'Email code' });
  $('factor-methods').replaceChildren(...methods.map(method => {
    const button = document.createElement('button');
    button.type = 'button'; button.id = method.id; button.dataset.factor = method.kind;
    button.innerHTML = `<span class="factor-icon">${factorIcons[method.kind]}</span><span>${method.label}</span>`;
    button.onclick = () => {
      if (method.kind === 'passkey') promptPasskey(factorState);
      else if (method.kind === 'totp') action(() => openAuthenticator());
      else action(sendEmailCode);
    };
    return button;
  }));
  show('factor-chooser');
  message(methods.length ? '' : 'No verification method is available for this account. Contact your administrator.', !methods.length);
}
async function sendEmailCode() {
  const sent = await api('/email-otp/send', {});
  show('email-otp-panel');
  $('email-otp-code').value = '';
  $('email-otp-description').textContent = 'Enter the 6-digit code sent to ' + (sent.hint || 'your email') + '. It expires in 10 minutes.';
  message('');
}
async function openAuthenticator() {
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
function friendlyError(error) {
  if (error.code === 'REAUTH_REQUIRED' || error.code === 'PASSKEY_REQUIRED') {
    show('has-login-form');
    return message('Enter your email and password again, then verify your passkey.', true);
  }
  const cancelled = error.name === 'NotAllowedError' || error.code === 'ERROR_CEREMONY_ABORTED' || error.code === 'ERROR_PASSTHROUGH_SEE_CAUSE' && error.cause?.name === 'NotAllowedError';
  message(cancelled ? 'Passkey verification was cancelled or timed out. Try again or use your recovery code.' : error.message || 'Unable to verify. Please try again.', true);
}
async function action(fn) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll('#factor-chooser button,#email-otp-panel button,#authenticator-panel button,#passkey-panel button,#security-panel button,#recovery-codes-panel button')];
  const states = buttons.map(button => button.disabled); buttons.forEach(button => button.disabled = true);
  try { await fn(); } catch (error) { friendlyError(error); }
  finally { busy = false; buttons.forEach((button, index) => button.disabled = states[index]); $('codes-continue').disabled = !$('codes-saved').checked; }
}
async function security() {
  const data = await api('/credentials');
  show('security-panel');
  $('passkey-list').replaceChildren(...data.credentials.map(item => {
    const li = document.createElement('li'), label = document.createElement('span'), button = document.createElement('button');
    label.textContent = item.name;
    button.type = 'button'; button.textContent = 'Remove'; button.className = 'login-link'; button.disabled = data.credentials.length <= 1;
    button.onclick = () => { if (window.confirm('Remove this passkey? Other signed-in devices will need to verify again.')) action(async () => { await api('/credentials/remove', { id: item.id }); await security(); message('Passkey removed.'); }); };
    li.append(label, button); return li;
  }));
  $('recovery-count').textContent = data.recoveryCodesRemaining + ' recovery codes remaining.';
  const totp = document.createElement('button');
  totp.type = 'button'; totp.className = 'login-link';
  totp.textContent = data.authenticator ? 'Reset Microsoft Authenticator' : 'Set up Microsoft Authenticator';
  totp.onclick = () => action(async () => {
    if (data.authenticator && !window.confirm('Reset Microsoft Authenticator? The current app entry will stop working until you verify a new code.')) return;
    if (data.authenticator) await api('/totp/reset', {});
    factorState = { ...factorState, authenticator: false };
    await openAuthenticator();
  });
  $('recovery-count').before(totp);
}
async function finish() { recoveryCodes = []; $('recovery-codes').textContent = ''; if (managing) { await security(); message(''); } else enter(); }
async function register(name) {
  const request = await api('/register/options', {});
  const response = await startRegistration({ optionsJSON: request.options });
  const result = await api('/register/verify', { requestId: request.requestId, response, name });
  if (result.recoveryCodes) showCodes(result.recoveryCodes);
  else if (managing) { await security(); message('Passkey added.'); }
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
    if (state.verified && !managing) return enter();
    if (state.needsReauthentication) { show('has-login-form'); message('Enter your email and password again to continue.'); return; }
    if (state.verified) { await security(); message(''); }
    else if (state.recovery) promptPasskey(state);
    else showChooser(state);
  } catch (error) {
    $('verify-email').hidden = error.code !== 'EMAIL_VERIFICATION_REQUIRED';
    throw error;
  }
}
$('factor-chooser-back').onclick = () => { show('has-login-form'); message(''); };
$('authenticator-back').onclick = () => showChooser(factorState);
$('email-otp-back').onclick = () => showChooser(factorState);
$('email-otp-resend').onclick = () => action(sendEmailCode);
$('email-otp-form').onsubmit = event => { event.preventDefault(); action(async () => {
  await api('/email-otp/verify', { code: $('email-otp-code').value.trim() });
  $('email-otp-code').value = '';
  await finish();
}); };
$('factor-back').onclick = () => showChooser(factorState);
$('authenticator-form').onsubmit = event => { event.preventDefault(); action(async () => {
  const code = $('authenticator-code').value.trim();
  await api($('authenticator-form').dataset.mode === 'confirm' ? '/totp/confirm' : '/totp/verify', { code });
  $('authenticator-code').value = '';
  await finish();
}); };
$('passkey-action').onclick = () => action(async () => {
  message(enrolling ? 'Follow your device instructions to create a passkey…' : 'Confirm on your device…');
  if (enrolling) return register($('passkey-name').value.trim());
  const request = await api('/authenticate/options', {});
  const response = await startAuthentication({ optionsJSON: request.options });
  await api('/authenticate/verify', { requestId: request.requestId, response });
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
$('add-passkey').onclick = () => action(() => register($('backup-name').value.trim()));
$('rotate-codes').onclick = () => { if (window.confirm('Replace all previous recovery codes? Save the new codes before leaving this page.')) action(async () => showCodes((await api('/recovery/rotate', {})).recoveryCodes)); };
$('security-continue').onclick = enter;
$('switch-account').onclick = () => action(async () => { await api('/logout', {}); await signOut(auth); user = null; show('has-login-form'); recoveryCodes = []; $('recovery-codes').textContent = ''; message(''); });
toggle.onclick = () => { const visible = password.type === 'password'; password.type = visible ? 'text' : 'password'; toggle.textContent = visible ? 'Hide' : 'Show'; toggle.setAttribute('aria-pressed', String(visible)); toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password'); };
form.onsubmit = async event => {
  event.preventDefault();
  if (busy || !auth) return;
  busy = authenticating = true; submit.disabled = true; message('Checking sign-in…');
  try { const result = await signInWithEmailAndPassword(auth, email.value.trim(), password.value); await completeSignIn(result.user); }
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
  onAuthStateChanged(auth, current => { if (current && !authenticating) completeSignIn(current).catch(error => message(error.message, true)); else if (!current) { user = null; show('has-login-form'); $('verify-email').hidden = true; submit.disabled = false; } });
} catch { message('Unable to connect. Please reload and try again.', true); }

import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence, sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth';
import QRCode from 'qrcode';
import './portal-login.css';

const form = document.getElementById('has-login-form');
const email = document.getElementById('has-login-email');
const password = document.getElementById('has-login-password');
const submit = document.getElementById('has-signin');
const status = document.getElementById('has-login-status');
const toggle = document.getElementById('toggle-password');
form.insertAdjacentHTML('afterend', `<section id="mfa-panel" hidden><h3 id="mfa-title">Microsoft Authenticator</h3><p id="mfa-instructions"></p><div id="mfa-qr" hidden><canvas id="mfa-canvas"></canvas><details><summary>Enter setup key manually</summary><code id="mfa-secret"></code></details></div><form id="mfa-form"><label for="mfa-code">6-digit verification code</label><input id="mfa-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required><button id="mfa-continue" type="submit">Verify and continue</button></form><button id="mfa-recovery-toggle" class="mfa-link" type="button">Use a recovery code</button><button id="mfa-back" class="mfa-link" type="button">Sign in with another account</button></section><section id="mfa-recovery" hidden><h3>Save your recovery codes</h3><p>Keep these codes somewhere safe. Each code works once if you lose access to Microsoft Authenticator.</p><pre id="recovery-codes"></pre><button id="recovery-download" type="button">Download recovery codes</button><label class="mfa-check"><input id="recovery-saved" type="checkbox">I have saved my recovery codes</label><button id="recovery-continue" type="button" disabled>Continue to HAS-STATION</button></section><div id="login-tools"><button id="verify-email" class="mfa-link" type="button" hidden>Send verification email</button><button id="reset-password" class="mfa-link" type="button">Forgot password?</button></div>`);
const $ = id => document.getElementById(id);
$('login-tools').after(status);
let auth, user, enrolling = false, recovery = false, authenticating = false, busy = false, recoveryCodes = [];
function message(text, error = false) { status.textContent = text; status.classList.toggle('has-login-error', error); }
function show(panel) { for (const [name, id] of [['login', 'has-login-form'], ['mfa', 'mfa-panel'], ['recovery', 'mfa-recovery']]) $(id).hidden = panel !== name; }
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
async function prepareMfa(current) {
  user = current;
  const state = await api('/status');
  if (state.verified) return enter();
  if (state.needsReauthentication) { await signOut(auth); user = null; message('Please enter your email and password to begin a new sign-in.'); return; }
  if (!state.emailVerified) {
    $('verify-email').hidden = false;
    message('Verify your email before setting up Microsoft Authenticator. After verification, sign in again.', true);
    return;
  }
  $('verify-email').hidden = true;
  enrolling = !state.enrolled;
  recovery = false;
  $('mfa-code').value = '';
  $('mfa-qr').hidden = !enrolling;
  $('mfa-recovery-toggle').hidden = enrolling;
  $('mfa-instructions').textContent = enrolling ? 'Open Microsoft Authenticator, choose + → Other account, then scan this QR code. Enter its 6-digit code below.' : 'Enter the 6-digit code currently shown for HAS-STATION in Microsoft Authenticator.';
  if (enrolling) {
    const setup = await api('/enroll', {});
    $('mfa-secret').textContent = setup.secret;
    await QRCode.toCanvas($('mfa-canvas'), setup.uri, { width: 210, margin: 2, errorCorrectionLevel: 'M' });
  }
  show('mfa');
  message('');
  $('mfa-code').focus();
}
toggle.onclick = () => { const visible = password.type === 'password'; password.type = visible ? 'text' : 'password'; toggle.textContent = visible ? 'Hide' : 'Show'; toggle.setAttribute('aria-pressed', String(visible)); toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password'); };
form.onsubmit = async event => {
  event.preventDefault();
  if (busy || !auth) return;
  busy = authenticating = true; submit.disabled = true; message('Checking sign-in…');
  try { const result = await signInWithEmailAndPassword(auth, email.value.trim(), password.value); await prepareMfa(result.user); }
  catch (error) { message(error.code === 'auth/too-many-requests' ? 'Too many attempts. Please wait and try again.' : error.code?.startsWith('auth/') ? 'Unable to sign in. Check your email and password.' : error.message, true); }
  finally { password.value = ''; busy = authenticating = false; submit.disabled = false; }
};
$('mfa-form').onsubmit = async event => {
  event.preventDefault(); if (busy) return;
  busy = true; $('mfa-continue').disabled = true; message('Verifying…');
  try {
    const result = await api(enrolling ? '/enroll/confirm' : '/verify', { code: $('mfa-code').value.trim() });
    $('mfa-code').value = '';
    $('mfa-secret').textContent = '';
    $('mfa-canvas').getContext('2d').clearRect(0, 0, $('mfa-canvas').width, $('mfa-canvas').height);
    if (result.recoveryCodes) { recoveryCodes = result.recoveryCodes; $('recovery-codes').textContent = recoveryCodes.join('\n'); show('recovery'); message('Authenticator connected. Save your recovery codes before continuing.'); }
    else enter();
  } catch (error) { message(error.message, true); }
  finally { busy = false; $('mfa-continue').disabled = false; }
};
$('mfa-recovery-toggle').onclick = () => {
  recovery = !recovery;
  $('mfa-code').value = ''; $('mfa-code').pattern = recovery ? '[a-fA-F0-9-]{20,23}' : '[0-9]{6}';
  $('mfa-code').maxLength = recovery ? 23 : 6; $('mfa-code').inputMode = recovery ? 'text' : 'numeric';
  $('mfa-code').placeholder = recovery ? 'xxxxx-xxxxx-xxxxx-xxxxx' : '000000';
  $('mfa-recovery-toggle').textContent = recovery ? 'Use Microsoft Authenticator' : 'Use a recovery code';
};
$('mfa-back').onclick = async () => {
  try { if (user) await api('/logout', {}); await signOut(auth); user = null; $('mfa-secret').textContent = ''; show('login'); message(''); }
  catch { message('Unable to sign out. Please reload and try again.', true); }
};
$('recovery-download').onclick = () => {
  const blob = new Blob(['HAS-STATION recovery codes\nAccount: ' + user.email + '\nEach code can be used once. Store securely.\n\n' + recoveryCodes.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = 'HAS-STATION-recovery-codes.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('recovery-saved').onchange = () => { $('recovery-continue').disabled = !$('recovery-saved').checked; };
$('recovery-continue').onclick = enter;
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
  onAuthStateChanged(auth, current => { if (current && !authenticating) prepareMfa(current).catch(error => message(error.message, true)); else if (!current) { user = null; show('login'); submit.disabled = false; } });
} catch { message('Unable to connect. Please reload and try again.', true); }

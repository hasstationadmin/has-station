import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, setPersistence, browserSessionPersistence, sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth';
import './portal-login.css';

const form = document.getElementById('has-login-form');
const email = document.getElementById('has-login-email');
const password = document.getElementById('has-login-password');
const submit = document.getElementById('has-signin');
const status = document.getElementById('has-login-status');
const toggle = document.getElementById('toggle-password');
form.insertAdjacentHTML('afterend', `<div id="login-tools"><button id="verify-email" class="login-link" type="button" hidden>Send verification email</button><button id="reset-password" class="login-link" type="button">Forgot password?</button></div>`);
const $ = id => document.getElementById(id);
$('login-tools').after(status);
let auth, user, authenticating = false, busy = false;
function message(text, error = false) { status.textContent = text; status.classList.toggle('has-login-error', error); }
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
    await api('/status');
    $('verify-email').hidden = true;
    enter();
  } catch (error) {
    $('verify-email').hidden = error.code !== 'EMAIL_VERIFICATION_REQUIRED';
    throw error;
  }
}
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
  onAuthStateChanged(auth, current => { if (current && !authenticating) completeSignIn(current).catch(error => message(error.message, true)); else if (!current) { user = null; $('verify-email').hidden = true; submit.disabled = false; } });
} catch { message('Unable to connect. Please reload and try again.', true); }

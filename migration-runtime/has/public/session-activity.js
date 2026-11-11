(() => {
  let lastSent = 0, pending = false;
  async function nativeUser() {
    const user = window.firebase?.auth?.().currentUser;
    if (!user || (await user.getIdTokenResult()).claims.mufcWorkspace) return null;
    return user;
  }
  function lock() {
    document.body?.replaceChildren();
    location.replace('/has-login.html?reauth=1&next='+encodeURIComponent(location.pathname+location.search));
  }
  async function activity(event) {
    if (!event.isTrusted || document.visibilityState !== 'visible' || pending || Date.now()-lastSent < 45000) return;
    pending = true;
    try {
      const user = await nativeUser();
      if (!user) return;
      lastSent = Date.now();
      const response = await fetch('/auth-api/activity', { method: 'POST', headers: { Authorization: 'Bearer '+await user.getIdToken(), 'Content-Type': 'application/json' }, body: '{}' });
      // MUFC bridge sessions have their own scoped authentication and are not native HAS sessions.
      if (response.status === 401) lock();
    } catch {} finally { pending = false; }
  }
  for (const name of ['pointerdown','keydown','touchstart','wheel']) document.addEventListener(name, activity, { capture: true, passive: true });
  // Read-only checks hide an expired workspace; they never call the activity endpoint.
  async function check() {
    try {
      const user = await nativeUser(); if (!user) return;
      const response = await fetch('/auth-api/status', { headers: { Authorization: 'Bearer '+await user.getIdToken() } });
      if (response.status === 401 || response.ok && !(await response.json()).verified) lock();
    } catch {}
  }
  setInterval(check, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void check(); });
})();

export function sensitiveOperation(path, method) {
  // PBB-only saves cannot alter identity or permissions; normal passkey sessions and scoped employee checks still apply.
  if (method === 'POST' && /^\/employee-admin-api\/pbb\/?$/.test(path)) return false;
  return !['GET','HEAD','OPTIONS'].includes(method) && (
    /^\/(?:role-permissions|personal-access|employee-scope|employee-admin|employee-security|employee-preview)-api(?:\/|$)/.test(path)
    || path==='/new-access-api/existing-accounts'
    || /^\/account-recovery-api(?:\/|$)/.test(path)
    || /^\/employee-api\/people\/[^/]+\/accounts$/.test(path)
    || /^\/profile-api(?:$|\/(?:link|register)$)/.test(path));
}

// Everyday employee administration (profile edits, PBB certificates, reporting lines, account
// assignments, pending people) uses the normal signed-in session; each API still checks the editor's
// role and scope. A recent passkey is required for changes to permissions, identity and sign-in
// security, and for disabling, deleting or merging people.
export function sensitiveOperation(path, method) {
  return !['GET','HEAD','OPTIONS'].includes(method) && (
    /^\/(?:role-permissions|personal-access|employee-scope|employee-security|employee-preview)-api(?:\/|$)/.test(path)
    || /^\/employee-admin-api\/?$/.test(path)
    || /^\/employee-admin-api\/organization\/(?:passkey-authorization|account-status|delete-employee|merge|permissions|link-google)(?:\/|$)/.test(path)
    || path==='/new-access-api/existing-accounts'
    || /^\/account-recovery-api(?:\/|$)/.test(path)
    || /^\/profile-api(?:$|\/(?:link|register)$)/.test(path));
}

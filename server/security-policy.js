// Everyday employee administration (profile edits, PBB certificates, reporting lines, account
// assignments, pending people) and role, personal, scope and employee permissions use the normal signed-in
// session; each API still checks the editor's role and scope. A recent passkey is required for
// identity and sign-in security changes, and for disabling, deleting or merging people.
export function sensitiveOperation(path, method) {
  return !['GET','HEAD','OPTIONS'].includes(method) && (
    /^\/(?:employee-security|employee-preview)-api(?:\/|$)/.test(path)
    || /^\/employee-admin-api\/?$/.test(path)
    || /^\/employee-admin-api\/organization\/(?:passkey-authorization|account-status|delete-employee|merge|link-google)(?:\/|$)/.test(path)
    || path==='/new-access-api/existing-accounts'
    || /^\/account-recovery-api(?:\/|$)/.test(path)
    || /^\/profile-api(?:$|\/(?:link|register)$)/.test(path));
}

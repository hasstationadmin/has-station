// Employee administration (profiles, accounts, reporting lines, deletions) and permission
// changes use the normal signed-in session; each API still checks the editor's role and scope.
// A recent passkey is only required for changes to sign-in security itself.
export function sensitiveOperation(path, method) {
  return !['GET','HEAD','OPTIONS'].includes(method) && (
    /^\/(?:employee-security|employee-preview)-api(?:\/|$)/.test(path)
    || /^\/employee-admin-api\/organization\/passkey-authorization(?:\/|$)/.test(path)
    || /^\/account-recovery-api(?:\/|$)/.test(path)
    || /^\/profile-api(?:$|\/(?:link|register)$)/.test(path));
}

export function sensitiveOperation(path, method) {
  return !['GET','HEAD','OPTIONS'].includes(method) && (
    /^\/(?:role-permissions|personal-access|employee-scope|employee-admin|employee-security|employee-preview)-api(?:\/|$)/.test(path)
    || path==='/new-access-api/existing-accounts'
    || /^\/profile-api(?:$|\/(?:link|register)$)/.test(path));
}

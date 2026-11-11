export function sensitiveOperation(path, method) {
  return !['GET','HEAD','OPTIONS'].includes(method) && (
    /^\/(?:role-permissions|personal-access|employee-scope|employee-admin|employee-preview)-api(?:\/|$)/.test(path)
    || /^\/profile-api(?:$|\/(?:link|register)$)/.test(path));
}

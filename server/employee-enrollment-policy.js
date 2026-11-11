// Eligibility comes only from the server's managed employee directory.
export function createEmployeeEnrollmentPolicy({ employees, accountStatus, isOwner }) {
  const normalize = value => String(value || '').trim().toLowerCase();
  return user => {
    if (!user?.uid || !normalize(user.email) || accountStatus.blocked(employees.db, user)) return false;
    if (isOwner(user)) return true;
    const hasLinks = employees.db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_accounts'").get();
    const link = hasLinks && employees.db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(user.uid);
    const linkedId = link && (employees.resolveId?.(link.employee_id) || link.employee_id);
    const matches = employees.get().employees.filter(row => !row.mergedInto &&
      (linkedId && row.id === linkedId || normalize(row.loginId) === normalize(user.email)));
    return matches.length === 1 && !matches[0].accountDisabled && !matches[0].accountStatusPending;
  };
}

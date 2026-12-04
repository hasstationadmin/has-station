import test from 'node:test';
import assert from 'node:assert/strict';
import { sensitiveOperation } from '../server/security-policy.js';
test('identity, access, permission and disable routes require recent passkey authentication', () => {
  assert.equal(sensitiveOperation('/account-recovery-api/request-id/decision','POST'),true);
  assert.equal(sensitiveOperation('/account-recovery-api/request-id/retry-rebuild','POST'),true);
  for(const path of ['/employee-security-api/welcome-resend/employee-id','/employee-security-api/recreate/employee-id','/employee-admin-api','/employee-admin-api/organization/account-status','/employee-admin-api/organization/merge','/employee-admin-api/organization/delete-employee','/employee-admin-api/organization/link-google','/new-access-api/existing-accounts','/profile-api/link','/profile-api/register','/profile-api']) assert.equal(sensitiveOperation(path,'POST'),true,path);
  for(const path of ['/has-report-api/da/2026-11/rows','/profile-api/select-account','/profile-api/lookup']) assert.equal(sensitiveOperation(path,'POST'),false,path);
  assert.equal(sensitiveOperation('/employee-security-api/password-reset/employee-id','GET'),false);
});
test('everyday employee administration uses the normal signed-in session', () => {
  for(const path of ['/employee-admin-api/organization','/employee-admin-api/organization/','/employee-admin-api/organization/membership-reporting','/employee-admin-api/organization/insert','/employee-admin-api/pbb','/employee-admin-api/pending/assign','/employee-admin-api/pending/create','/employee-admin-api/add-employee','/employee-api/people/employee-id','/employee-api/people/employee-id/accounts','/role-permissions-api','/personal-access-api','/personal-access-api/roles','/employee-scope-api','/employee-admin-api/organization/permissions','/employee-security-api/password-reset/employee-id','/employee-admin-api/organization/passkey-authorization/employee-id']) assert.equal(sensitiveOperation(path,'POST'),false,path);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { sensitiveOperation } from '../server/security-policy.js';
test('identity, access, permission and disable routes require recent passkey authentication', () => {
  assert.equal(sensitiveOperation('/account-recovery-api/request-id/decision','POST'),true);
  assert.equal(sensitiveOperation('/account-recovery-api/request-id/retry-rebuild','POST'),true);
  for(const path of ['/employee-security-api/password-reset/employee-id','/role-permissions-api','/employee-scope-api','/employee-admin-api/organization/passkey-authorization/employee-id','/employee-admin-api/organization/account-status','/employee-admin-api/organization/merge','/profile-api/link','/profile-api/register','/profile-api']) assert.equal(sensitiveOperation(path,'POST'),true,path);
  for(const path of ['/has-report-api/da/2026-11/rows','/profile-api/select-account','/profile-api/lookup']) assert.equal(sensitiveOperation(path,'POST'),false,path);
  assert.equal(sensitiveOperation('/role-permissions-api','GET'),false);
});


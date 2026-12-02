# HAS-STATION Authentication and Account Recovery Policy

Version: 2026-11-10. Status: implemented controls subject to evidence review; management approval of this policy remains required. Scope: native HAS-STATION login. Target: NIST SP 800-63B-4 AAL2; relevant authentication evidence for 11 CCR §7123. No certification or independent assurance opinion is asserted.

## Responsibilities

Management owns risk acceptance, applicable-law determination, resources, and adoption. HR/identity administration verifies employee enrollment and recovery requests, using a documented process and ticket. Server operators implement approved changes and retain evidence. Security operations reviews exceptions, delivery failures, suspicious events, and revocations. Independent auditors assess evidence without implementing the controls they audit. Assign named owners before adopting the policy.

## Approved user experience

Native login uses WebAuthn passkeys with mandatory user verification (UV) and user presence. Biometric/PIN activation occurs locally; the site does not collect biometric templates. The website does not promise Face-ID-only verification: the authenticator may use a qualifying PIN. No phone number or SMS is required. Shared workstations must use a personal phone or personal FIDO2 key instead of storing credentials in a shared operating-system profile.

Authentication and registration validate the origin, RP ID, challenge and WebAuthn response. Challenges are browser/account scoped, single use, and expire after five minutes. Verification failures are throttled. Credential registration requests discoverable credentials and mandatory UV. Device-type and backup-state metadata are retained; metadata alone is not certification of device security or sync-provider conformity.

Passkey providers/devices require a documented assessment against SP 800-63B-4 §3 and Appendix B, including local activation, cryptography, sync encryption, access protection and recovery. Do not declare every credential accepted by a generic browser automatically AAL2 conformant. Federal-specific requirements apply only if the deployment is operated by/on behalf of a federal agency or otherwise contractually required; determine this separately.

## Enrollment and migration

An enabled, verified Firebase identity and current employee/account eligibility remain required. Existing passkeys, account IDs, permissions and employee records are preserved; retired OTP bindings and their sessions are revoked during migration. Existing password-only sessions are not evidence of MFA.

For an enabled administrator-managed employee login or configured owner identity that has never registered a passkey and has not undergone a security reset, recent password authentication and a verified email authorize first enrollment without a separate operator grant. Server-managed directory eligibility is rechecked during registration; client-provided eligibility is never trusted. This owner-approved workflow relies on existing account provisioning and records a distinct policy-based enrollment event, not an assertion that separate identity proofing occurred. Unmatched accounts and recovery/reset cases retain the operator-grant or recovery process. Operator grants last 24 hours and are consumed on registration, while their authorization history is retained. Initial identity proofing must be separately designed and assessed under SP 800-63A-4 if an IAL claim is needed; a free-text operator statement does not establish an IAL.

Existing passkey users continue with passkeys. Authenticator login and enrollment are retired entirely. Existing passkeys are retained. The owner explicitly directed existing Authenticator-only accounts to be treated as first-passkey accounts; the cutover records this owner-authorized bulk reset and creates 24-hour enrollment grants for enabled verified identities. This is an exceptional administrative migration, not evidence of NIST-conforming recovery or independent employee identity proofing. Complete and retain the required identity/recovery assessment before asserting full conformity.

Adding a credential to an already passkey-enrolled account requires a recent passkey MFA session. OTP never authorizes login, activity renewal, registration or recovery. Normal credential management and removal require a passkey assertion within five minutes. At least one passkey must remain. Every user should maintain a separately held backup FIDO2 security key; absence of a backup is an exception to review, not proof that recovery is impossible.

## Sessions and privilege changes

Overall session lifetime is eight hours. Inactivity limits are 30 minutes for ordinary employees and 15 minutes for privileged identities. The implementation conservatively classifies configured administrators and linked positions other than Agent/Lead as privileged. Review this mapping when roles change.

Only the explicit activity endpoint updates activity time; normal API traffic, status queries and token refresh do not. Browser code calls activity after trusted foreground input, at most once per 45 seconds. This avoids accidental extension by polling; it is not remote attestation of human activity. Session reauthentication requires a fresh cryptographic ceremony. Credential registration preserves an existing session's absolute expiry rather than extending it implicitly.

Credential management, access/role administration, employee-administration mutations and identity-link/profile mutations require a passkey assertion within five minutes. A denied change is not replayed automatically: the operator must reauthenticate, return and retry deliberately. Server authorization remains authoritative. Disabled employees are blocked and related sessions revoked; revocation and eligibility are rechecked on protected traffic and long-lived connections. Tests and production checks must separately establish any Firebase revocation/cache delay.

## Recovery

Preferred: authenticate with the separately held backup passkey/security key, bind a replacement, then remove the lost key. Without a backup, a recent bound password plus one unused offline recovery code can authorize a five-minute recovery session. That session cannot access business APIs or credential listings. It can only complete replacement enrollment. Successful replacement revokes prior credentials, sessions, challenges and recovery codes, and generates a fresh set.

Eight random 128-bit offline codes are displayed once. Store only account-bound one-way hashes, limit attempts, and atomically consume each code. Tell the employee to keep a copy offline separately from the phone. The policy does not enable email OTP or SMS as ordinary login MFA. Notifications contain no recovery code.

If the password and backup factors/codes are all unavailable, use the previously established identity-proofing process, consistent with the original IAL where applicable. Operator resets must record the requesting authority, actual verification performed, ticket and scope. Never invent independent identity proofing or label an owner authorization as an employee biometric/IAL verification. An owner-authorized exceptional reset must be disclosed as such in the exception register.

## Security notification and audit

Significant credential, recovery, authorization, reset and revocation events create a persistent mail queue. The worker resolves the Firebase account's verified email, sends through the existing Gmail integration, records provider acceptance and retries failures. A verified-account flag does not prove inbox access or delivery; investigate failures and test real inbox delivery. No secrets are sent. Delivery is at least once; an ambiguous provider timeout may cause a duplicate notification.

Significant authentication events and authorization history are retained locally. New events include hash-chain linkage; older audit records remain separate. Export a redacted evidence snapshot and checkpoint at deployment and each audit collection. Store checkpoints/copies off-host with separate access controls, and establish a central log/retention system. A local hash chain alone cannot establish tamper-proof storage, detect removal of its last records without an external checkpoint, or replace independent audit.

Audit-relevant documents must be retained for at least five years after audit completion where §7122(g) applies. Set a separate privacy-appropriate raw-log retention schedule. Restrict evidence access, especially free-text verification reasons. Implement legal holds and controlled disposal.

## Operating commands (restricted operator access)

After actual documented employee verification, from the server source directory:

```sh
node --env-file=/etc/has-station/app.env scripts/authorize-passkey-enrollment.js UID OPERATOR "Verification method; ticket reference" --identity-verified
```

For a verified recovery/reset request:

```sh
node --env-file=/etc/has-station/app.env scripts/reset-passkeys.js UID OPERATOR "Actual verification method; ticket reference" --identity-verified
```

The identity-verified flag is an operator attestation, not a technical identity-proofing result. Never supply it when the attestation is untrue. Record owner-authorized exceptions accurately and review them before making assurance claims.

Export evidence to a private directory, outside public web roots and GitHub:

```sh
node --env-file=/etc/has-station/app.env scripts/export-security-audit.js /home/ubuntu/has-station-backups/security-audit-TIMESTAMP
```

Independent reviewers may inspect the read-only source database under controlled access to verify the raw event-chain inputs and reconcile redacted account tags. The redacted export intentionally lacks raw identifiers needed for independent recomputation.

## Authoritative references

- https://pages.nist.gov/800-63-4/sp800-63b/aal/
- https://pages.nist.gov/800-63-4/sp800-63b/authenticators/
- https://pages.nist.gov/800-63-4/sp800-63b/events/
- https://pages.nist.gov/800-63-4/sp800-63b/session/
- https://pages.nist.gov/800-63-4/sp800-63b/syncable/
- https://pages.nist.gov/800-63-4/sp800-63a.html
- https://cppa.ca.gov/regulations/pdf/ccpa_updates_cyber_risk_admt_appr_text.pdf

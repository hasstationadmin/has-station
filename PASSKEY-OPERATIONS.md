# Passkey operations

Desktop sign-in uses verified Firebase email/password as the first step. Phones also offer direct Passkey / Face ID sign-in after enrollment, without a password or second-factor prompt. Discoverable WebAuthn assertions require user verification and an unexpired, single-use browser-bound challenge. The server checks the current Firebase account and employee status, then issues a Firebase custom token bound to a local eight-hour session cookie. Revoked or removed credentials and expired/logout sessions cannot be reused. Security-setting changes still require a fresh password login. WebAuthn credentials and sessions are managed locally in `/var/lib/has-station/passkeys.db`.

Microsoft Authenticator is required for accounts that have not enrolled it. A registered Passkey can verify an existing account directly; if the device cannot use that Passkey, the sign-in flow falls back to Authenticator. On first setup, verify email and password, enroll Authenticator, then optionally add a Passkey. Skipping Passkey completes sign-in. Passkeys can be added or removed from **Passkeys & recovery** after sign-in. At least one second-step method must remain: the last Passkey may be removed when Authenticator is active. Email one-time codes are not used. Existing Authenticator enrollments are copied from authentication.db when MFA_ENCRYPTION_KEY can open them. Adding a Passkey creates eight one-time recovery codes. Removing a credential revokes other second-step sessions.

On shared computers, store the passkey on your personal phone or security key. Do not register it in a shared Windows user profile. The site requests device user verification; the operating system chooses Face ID, fingerprint, Windows Hello or device PIN. It never sends biometrics to the server.

On a remembered phone, the sign-in page tries to open Face ID / Passkey once automatically; the Face ID icon remains available when a browser requires a tap or the automatic request is cancelled. New phones do not auto-prompt, and explicit sign-out suppresses immediate automatic sign-in. Removing a credential on HAS-Station does not delete its saved copy from the phone. A stale saved credential now shows a reconnect notice and an action to sign in with password plus an existing second factor before registering a replacement. Deleted credentials never restore their own server binding.

Recovery requires a fresh email/password login and an unused recovery code. A recovery code grants only temporary permission to register a replacement passkey; it does not unlock business APIs. Old credentials remain visible so the user can remove lost credentials after enrolling the replacement. Register a second passkey and regenerate codes if remaining codes are low or compromised.

If all passkeys and recovery codes are lost, an administrator must independently verify the employee using an established company channel. Do not accept only an email or knowledge of a password as identity proof. Determine the employee's Firebase UID, record the operator and verification method, then run on the server:

```bash
cd /var/www/has-station
node scripts/reset-passkeys.js FIREBASE_UID OPERATOR "Verified employee identity through established company process; ticket reference" --identity-verified
```

This revokes all passkeys, recovery codes, pending challenges and second-step sessions for that UID and writes an audit event. The employee then reauthenticates with email/password and enrolls a new passkey. Never share a server-generated session or enroll an administrator's device on behalf of an employee.

Back up the SQLite database with its WAL consistently (SQLite backup API or the existing SQLite backup job). A filesystem copy of only the `.db` while the app is running can miss WAL data. Recovery codes are displayed once and stored only as hashes. Audit records contain account IDs and action descriptions, never recovery codes, challenges or private keys.

After deployment, validate registration and subsequent login using a real phone/Windows Hello device, add a spare credential, and securely retain recovery codes. Automated tests exercise WebAuthn signatures and rejection cases; they cannot confirm every device's biometric prompt.

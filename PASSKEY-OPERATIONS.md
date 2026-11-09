# Passkey operations

HAS Station uses verified Firebase email/password as the first step. WebAuthn verification and second-step sessions are managed locally in `/var/lib/has-station/passkeys.db`. Firebase Custom Authentication is not required.

An account can keep a separate passkey on each phone, computer, or security key. After signing in with Microsoft Authenticator, or with a passkey from another device, HAS-STATION offers to add a passkey for the device you are using. That offer can be dismissed. Passkeys can also be added or removed from Passkeys & recovery for 10 minutes after a full sign-in. The last remaining sign-in method cannot be removed. After email and password, the sign-in list offers a passkey (Face ID, Windows Hello, or a security key, including a QR code from another device) when one is enrolled, and Microsoft Authenticator when that app is already active. An account with neither can set up Authenticator immediately after the password. An account that already has a passkey must verify that passkey before adding Authenticator. Email one-time codes are not used. Existing Authenticator enrollments are copied from authentication.db when MFA_ENCRYPTION_KEY can open them. A new passkey is followed by eight one-time recovery codes. Under the account menu, **Passkeys & recovery** opens security management: add a spare phone or security key, remove a lost credential, or replace recovery codes. Removing the last passkey is blocked. Removing a credential revokes other second-step sessions.

On shared computers, store the passkey on your personal phone or security key. Do not register it in a shared Windows user profile. The site requests device user verification; the operating system chooses Face ID, fingerprint, Windows Hello or device PIN. It never sends biometrics to the server.

Recovery requires a fresh email/password login and an unused recovery code. A recovery code grants only temporary permission to register a replacement passkey; it does not unlock business APIs. Old credentials remain visible so the user can remove lost credentials after enrolling the replacement. Register a second passkey and regenerate codes if remaining codes are low or compromised.

If all passkeys and recovery codes are lost, an administrator must independently verify the employee using an established company channel. Do not accept only an email or knowledge of a password as identity proof. Determine the employee's Firebase UID, record the operator and verification method, then run on the server:

```bash
cd /var/www/has-station
node scripts/reset-passkeys.js FIREBASE_UID OPERATOR "Verified employee identity through established company process; ticket reference" --identity-verified
```

This revokes all passkeys, recovery codes, pending challenges and second-step sessions for that UID and writes an audit event. The employee then reauthenticates with email/password and enrolls a new passkey. Never share a server-generated session or enroll an administrator's device on behalf of an employee.

Back up the SQLite database with its WAL consistently (SQLite backup API or the existing SQLite backup job). A filesystem copy of only the `.db` while the app is running can miss WAL data. Recovery codes are displayed once and stored only as hashes. Audit records contain account IDs and action descriptions, never recovery codes, challenges or private keys.

After deployment, validate registration and subsequent login using a real phone/Windows Hello device, add a spare credential, and securely retain recovery codes. Automated tests exercise WebAuthn signatures and rejection cases; they cannot confirm every device's biometric prompt.

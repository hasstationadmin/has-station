# Passkey operations

Native HAS-STATION login is passkey-first. Phones use Face ID, fingerprint or a qualifying device PIN through WebAuthn. No phone number or SMS is required. Microsoft Authenticator is no longer a prerequisite for passkey registration or session validity. Existing passkeys and employee data remain. Authenticator login is fully retired; former OTP-only accounts become first-passkey setup accounts with recorded owner-authorized migration grants.

See [the policy](docs/security-audit/POLICY.md), [Chinese overview](docs/security-audit/README.zh-CN.md), [control matrix](docs/security-audit/CONTROL-MATRIX.csv) and [evidence/gaps register](docs/security-audit/EVIDENCE-AND-GAPS.md). These are audit preparation, not a completed independent audit or certification.

First enrollment requires recent password authentication plus a 24-hour operator grant after documented employee verification. Use scripts/authorize-passkey-enrollment.js with the actual operator, verification method and ticket. The authorization history survives consumption of the grant. OTP cannot authorize login or bootstrap any credential. Former OTP-only accounts use the recorded cutover grant and a fresh password login. Subsequent credential management and sensitive access changes require a passkey verified within five minutes.

Sessions have an eight-hour absolute limit and a 30-minute ordinary/15-minute privileged idle limit. Background traffic and token refresh do not update activity. Old sessions without activity/factor history expire once on rollout. Disabled employees are blocked and their related sessions revoked. Privileged role mappings must be reviewed.

Prefer a separately held backup FIDO2 security key for recovery. Otherwise use a recent bound password plus one unused offline recovery code. Recovery sessions cannot access business APIs and permit only replacement enrollment. Completion revokes old credentials, sessions and recovery codes and generates a replacement set. The last passkey cannot be removed until another has been added. Server-side resets require an accurately documented authorization and verification reason; an owner request alone must not be falsely described as NIST identity proofing.

Significant changes queue security notifications to the Firebase account's verified email using the existing Gmail integration. Provider acceptance IDs, retries and failures are exportable. This does not prove inbox delivery. Review exceptions and failed mail operationally.

Back up SQLite using its backup API, consistently with WAL. Export private evidence with scripts/export-security-audit.js outside the public web root. Retain audit-related records for at least five years after audit completion where applicable, with a separate privacy-appropriate raw-log schedule. Keep checkpoint copies off-host with separate access controls; a local hash chain alone is not tamper-proof. Never publish raw databases, tokens or recovery codes in source backup.

Before any full AAL2 or company-wide regulatory claim, complete device/provider, password, proofing, federation, infrastructure and independent-audit assessments listed in the gaps register. Validate actual phone, Windows Hello and backup-key flows with real users.

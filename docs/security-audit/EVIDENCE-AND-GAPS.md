# Audit preparation, evidence register and open items

Prepared 2026-11-10. This is management/engineering preparation material, not the independent audit report required by 11 CCR §7123(e).

## Evidence register

| ID | Evidence | What it establishes | Limitation |
|---|---|---|---|
| E01 | POLICY.md | Intended controls and operator procedure | Requires management adoption and actual operating records |
| E02 | CONTROL-MATRIX.csv | Requirement-to-control mapping | Partial/not-assessed items must remain visible |
| E03 | Automated test output | Specific software behaviors, including real generated WebAuthn signatures | Not a real biometric-device or organizational audit |
| E04 | Build/release manifest and live resource hashes | Which source and resources were deployed | Does not prove all runtime configuration is secure |
| E05 | security-evidence.json | Point-in-time counts, event-chain check, metadata, authorization history, mail and migration exceptions | Pseudonymized account IDs; free-text reasons may contain personal data; restrict access |
| E06 | SHA256SUMS and off-host checkpoint | Integrity of the collected snapshot relative to that checkpoint | Source event-chain trust starts with this release; old events are not retroactively chained |
| E07 | Verification tickets and approvals | Who approved enrollment/recovery and what was actually verified | Owner requests alone are not NIST identity proofing |
| E08 | Actual phone, computer, FIDO2-key and recovery drill | End-user ceremony and recovery operation | Pending until witnessed and recorded |
| E09 | Access reviews and offboarding samples | Actual operational permission and revocation controls | Must be gathered from HR/IT operations |
| E10 | Infrastructure and vendor evidence | Encryption, backups, monitoring, patching and suppliers | Outside this authentication release's completed assessment |

## Applicability worksheet (management/privacy counsel)

Identify the legal business/entity and system boundary; determine whether CCPA applies and §7120 thresholds are met using actual revenue and processing records. Record the §7121 audit period and deadline. Do not infer applicability from the site being used in California. Consider airport/airline contracts, federal-system relationships and insurance obligations separately. The company/entity, conclusion, preparer, supporting financial/data-volume records and approval are currently outstanding.

## Independent audit report structure

The auditor should complete the report from evidence and sampling: system description and scope; policies and criteria assessed; applicable controls and effectiveness; exact evidence and why it supports findings; gaps/weaknesses and status; remediation owners and deadlines; prior-report corrections; responsible management titles; auditor identity/affiliation/qualifications; the required signed and dated independent-review statement; and applicable redacted breach notices or descriptions. Management separately handles any §7124 certification. Never prefill an auditor signature, a no-findings conclusion, or a false completion declaration.

## Open-item register

Suggested timelines below are planning targets from deployment, not statutory deadlines or completed commitments. Management must assign named owners and approve dates.

| Priority | Gap | Owner function | Target | Closure evidence |
|---|---|---|---|---|
| High | Initial enrollment/proofing procedure and operator access need formal assessment; exceptional owner resets are not IAL proof | HR/security | Before any IAL claim | Approved proofing process and sampled tickets |
| High | Sync providers and permitted authenticators not independently assessed against all AAL2 requirements | Identity security | Before full AAL2 claim | Per-provider/device conformity assessment |
| High | Owner-authorized bulk reset of former OTP-only accounts is an administrative exception; it does not by itself prove NIST-conforming recovery | Identity administrator | Inventory immediately; plan within 7 days | Per-account migration/proofing review and closure evidence |
| High | MUFC federation retains a separate upstream model and shorter scoped sessions | Federation owner | Before including MUFC in AAL2 scope | Upstream authentication/federation and reauthentication assessment |
| High | Complete NIST password checks and Firebase configuration review remain outstanding | Identity security | Before full AAL2 claim | Blocklist length throttling recovery and reset evidence |
| High | At-rest encryption, backup encryption, key management and legacy OTP-secret protection need evidence | Infrastructure | Within 7 days | Provider configuration and key/restore tests |
| High | Hash chain has no independently controlled immutable central store in this release | Security operations | Checkpoint at release; centralization plan within 7 days | Off-host access-separated checkpoints and monitoring |
| High | Real inbox delivery and real FIDO2 backup-key/phone acceptance need witnessed testing | Operations | Before rollout signoff | Provider acceptance plus inbox and device test records |
| Medium | Roles with administrative authority require mapping review | Application owner | Within 7 days | Approved 15-minute role list and sample tests |
| Medium | Scan/penetration tests, endpoint/network defenses and port inventories need enterprise evidence | Security testing/IT | Plan within 30 days | Findings, fix verification and configurations |
| Medium | Training, vendor contracts, retention, incident and continuity policies need adoption/evidence | Respective owners | Plan within 30 days | Approved policies, attendance, reviews and drills |
| High | Legal applicability, auditor independence and applicable executive certification remain unresolved | Management/privacy counsel | Before any statutory audit completion claim | Applicability memo, auditor engagement, signed report and submission receipt if required |

## Real-device acceptance record (to be completed)

Record date/time, tester, device/OS/browser/key model, expected result, actual result, evidence reference and issue/ticket for each:

1. Existing passkey-only account signs in without TOTP.
2. Former OTP-only account cannot use its old code; a documented cutover grant permits first-passkey setup without employee data changes.
3. Approved password-only account creates a phone passkey; unapproved account is blocked.
4. Backup FIDO2 key with PIN signs in and can replace a lost phone.
5. Fresh password plus unused offline code allows replacement only; old credentials and sessions fail afterward.
6. Recovery or credential modification produces a security email; inspect outbox and actual inbox.
7. Ordinary idle 30 minutes; privileged idle 15 minutes; background polling does not renew.
8. Foreground use can renew idle time but never the absolute eight-hour deadline without a new authentication ceremony.
9. Sensitive access change after five minutes requires passkey; denied write is not executed/replayed.
10. Disable an employee and show both a normal API and open stream stop granting access.

Keep all private evidence outside public web roots. Preserve relevant audit documents for at least five years after completion where §7122 applies. Assign raw-log retention separately. Review mail failures and migration exceptions weekly; this schedule requires an operational owner and is not an automation created by this release.

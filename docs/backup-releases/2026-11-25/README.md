# Deployed update backup — November 25, 2026

This is a source backup of already-deployed changes. Merging this PR does not deploy either application or migrate operational data.

## HAS Station

The full production source capture is recorded in `BACKUP-SNAPSHOT.json` (825 source files). All 825 SHA-256 values were verified against the downloaded production snapshot. At capture time, application source bytes already matched GitHub `main`; this PR refreshes snapshot metadata and records the consolidated release scope. It does not duplicate those changes as new application diffs.

Changes already backed up on `main` include:

- Access requests: show account creation directly inside Your Review after profile confirmation; retain account collision checks, profile linkage, welcome email delivery and automatic approval.
- Account processing: allow a valid same-station, station-only General Manager as a reporting manager even when their own organization placement is unassigned; retain title, cycle and disabled-account checks.
- Employee login support: owner-only account diagnostics, available login/security history, password reset email and identity-confirmed passkey reset/setup authorization. Existing diagnostic limits remain explicit.
- LAX/OPS PBB: select LAX airline accounts without adding airline memberships. Keep explicit PBB denials, disabled/pending account restrictions, qualification checks, and participation-scoped dashboard/PDF access.
- LAX/OPS Supervisor and above: configure LAX airline flights; employee editing and PBB certificate editing are restricted to LAX/OPS staff. Other LAX airline employees remain read-only under this OPS grant.
- The existing automatic verification-email resend behavior remains in the captured login source.

## MUFC supplementary source backup

`mufc/has/server/hasReports.js` is an exact copy of the deployed MUFC backend module, with its checksum and original location in `MUFC-SNAPSHOT.json`. It is stored here for the requested single consolidated backup PR, and is not loaded by HAS Station.

The module retires DA, WWH and Rechargeable Hours from MUFC: context permissions hide the three report kinds and both legacy API prefixes return HTTP 410 for their operations, with HAS Station destination information. Existing MUFC report data is retained on the server. No databases are included in this PR.

## Validation and boundaries

- Production HAS source: all 825 manifest hashes verified; captured source matched main before supplementary backup documents were added.
- MUFC module: local checksum matched the independently read production SHA-256.
- Changed login/access/PBB modules and the supplementary MUFC module: JavaScript syntax checks passed.
- Previously executed focused checks covered request/account processing, owner-only login diagnostics, OPS account selection, LAX-only configuration, OPS-only employee certificate edits, and legacy MUFC report rejection.
- An earlier PBB regression run had two failures also present on its unchanged baseline (driver signature timestamp fixture and obsolete client function extraction); this backup does not claim a clean full regression suite.
- No production database, employee/password export, private key, environment secret, or dependency directory is included.
- No merge, deployment, user provisioning, password reset or operational data migration is performed by this PR.

Base main commit at capture: `ab8f380159980ab85870bd159d035b0576848c86`.

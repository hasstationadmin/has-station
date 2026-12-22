# Personal employee permissions

The registry and decisions live in `migration-runtime/has/server/personalAccess.js`.
An authorization is an employee ID, a registered feature ID, an exact station/account
pair, and an allow or deny effect. Station names alone and wildcards are not grants.

Unconfigured employees retain the deployed role and account behavior. The first save
activates explicit account ranges for that employee; the review screen lists removed
legacy account ranges. Existing ignored `employee_permission_overrides` rows are never
imported or activated. No employee receives a new grant during deployment.

Configured employees inherit feature defaults only in their actual account memberships.
Added accounts start without feature access. A personal deny overrides a role default.
Registered dependencies must also be allowed in the same account. New feature keys are
excluded from existing configurations until explicitly selected. A title change
saved through the employee store keeps individual access active: a promotion keeps every
personal rule, while any other move drops personal grants and keeps personal denies.
Other affiliation changes, and titles changed outside the store, suspend individual
access until an administrator reviews the current identity.
Disabled and pending accounts are denied; administrator identities are protected.

Only the existing system administrators can use `/personal-access-api`. Writes also
pass the global sensitive-operation passkey check and same-origin check. Preview
identities cannot manage permissions. Saves compare employee identity, registry version
and per-employee revision, and commit settings and audit history in one SQLite transaction.
Delegated permission management is not enabled by any feature grant.

Feature access does not replace record ownership, assigned workflow approvers, management
reporting lines, editable title bounds or PBB driver qualifications. Finance requirement
changes have a separate feature from ordinary Finance use.

## Adding a feature

1. Register a stable ID, group, visible label, action description and intentional legacy
   default. Declare feature dependencies. Duplicate keys, unknown dependencies and cycles
   fail startup. Bump the registry version when the grantable catalog changes.
2. Resolve the resource's station/account on the server, from trusted stored data for
   ID-based records. Use `permitted`, `recordAllowed` or `scopes` for every list, detail,
   write, attachment, download, background task and stream. `decision` is tri-state:
   undefined means only the legacy path applies; false must never fall back to a role.
3. Recheck after asynchronous exports/preparation and before committing writes. Existing
   streams must validate before updates and on heartbeats. Do not cache permission grants
   in login tokens, browser storage or process caches without synchronous invalidation.
4. Add authorization integration tests for allowed/denied scopes, a peer employee,
   direct record IDs, exports, live revocation, unknown keys and account/role changes.
5. Publish the complete set of server consumers and UI metadata together. A new button
   alone is not an authorization implementation. Group drag operations enumerate current
   feature keys; they never store an implicit "all future features" permission.

## Verification and rollback

`test/personal-access.test.js` covers policy, persistence and conflicts.
`test/personal-access-api.test.js` exercises real report, QA, Finance and request routes.
`test/personal-access-fixture.cjs` is an in-memory test fixture, never a production route.
The browser checks exercise touch and drag, per-account changes, review/save, administrator
protection and narrow widths. A physical-phone acceptance check is still useful.

Deploy through `DEPLOYMENT.md` with code and SQLite backups. On rollback, restore the
changed source set atomically and restart the process; retain the new tables and audit
data. The previous release ignores those tables. Do not drop permission or audit rows.


## Role defaults and department actions (v2)

The editor has Employee and Role defaults targets. Role defaults are stored in
`personal_role_defaults` and audited in `personal_role_audit`. Registered feature
defaults are evaluated on every request for every matching employee; they are not
copied into individual records. Personal allow/deny rules remain authoritative
exceptions in their exact account scopes. A role template applies to employee
memberships, never automatically to extra stations added to a personal account list.
Individual edits also check the role revision to reject a stale review screen.

QA, Admin and Finance expose View (`*.access`) and Operate (`*.operate`). Operate
depends on View in the same account. View authorizes safe reads; mutations require
Operate at the stored resource's scope. QA account visibility edits preserve settings
outside the operator's scope. Admin operations retain hierarchy, identity and title
bounds. Finance operations include review markers and requirements. Department
navigation is hidden without effective View; direct APIs still deny access.

The All button enumerates current group features. It is a shortcut, not a permission.
The legacy Role permissions button opens the unified Role defaults editor. Legacy
role writes reject roles already governed by the new templates instead of silently
updating an ignored source.

V1 personal rows are interpreted on read without bulk updates. QA view does not grant
operations. Existing explicit Admin management grants retain bounded operations.
Finance grants that formerly allowed only part of the operation set remain View
until an administrator explicitly assigns Operate; old full Finance requirement
grants retain operations. New role templates and personal grants are never created
automatically during release. New catalog capabilities require explicit role or
personal selection; an explicit new role grant intentionally reaches its members.

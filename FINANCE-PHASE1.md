# HAS Finance — Phase 1

## Access and routes

- Finance homepage: `/finance`
- Report Center: `/finance/report-center`
- Navigation: Home → Finance → Report Center.
- Access is restricted to the existing site owner identities in `migration-runtime/has/server/serverOwners.js`. An ordinary employee, HR administrator or other role does not gain Finance access.
- Page contents stay hidden until the authenticated access check succeeds. The authenticated catalogue API independently checks the same owner restriction.

## Implemented

Finance uses the existing Hallmark brand asset, home header, account menu, fonts, lavender glass backgrounds, border treatment and navigation. It does not replace Home or Login.

The desktop Report Center has a compact station rail, searchable account status list with month and status filters, and a report workspace. All stations and accounts come from the existing configured account directory, read through `employees.get().accounts`. Currently that directory contains LAX only; another configured station appears without a source-code change. Same account codes at different stations have independent identities.

The workspace has WWH, DA and Rechargeable Hours tabs; cumulative demo versions; a version selector; history; per-version review statuses, notes and review history; version-linked sample attachments; and empty/not-applicable/not-yet-due states. Adding a demo version resets that version to Pending Review without replacing prior reviews. Overall account status always follows latest versions. A reviewed account has a subtle green background and marker; a separate lavender selection outline remains visible.

The WWH view uses a template model generated from the existing WWH workbook without reading saved business reports. It uses the existing `has-report-math.js` calculation and formatting functions and the native field/merge definitions. DA uses the existing daily activity fields, paired arrival/departure rows and shared daily flight count. RH uses the native account-specific default role/category schemas. The tables are read-only in Finance.

## Demo boundary

- Real: authentication, owner-only access, current station/account configuration, existing brand assets, native template definitions and numeric formatting.
- Demo: all report values, submissions, versions, applicability/deadline rules, submitted/reviewed identities, review actions and attachment contents.
- Demo edits live only in page memory and reset on reload. No Finance review/submission is written to SQLite, Drive, Gmail or another service.
- Original report downloads are visibly disabled until originals are connected. Sample attachments can be previewed and downloaded only as files ending in `.DEMO.txt`, with `DEMO DATA — NOT A BUSINESS RECORD` inside them.
- RH is not marked missing before its demo deadline. An absent, applicable report before its deadline stays pending; a non-applicable report has a gray dash.
- No business database schema has been changed. Phase 2 has not started.

## Files added

- `migration-runtime/has/public/finance.html`
- `migration-runtime/has/public/finance-report-center.html`
- `migration-runtime/has/public/finance.css`
- `migration-runtime/has/public/finance-page.js`
- `migration-runtime/has/public/finance-demo-data.js`
- `migration-runtime/has/public/finance-report-view.js`
- `migration-runtime/has/public/finance-report-center.js`
- `migration-runtime/has/public/finance-template-wwh.json`
- `migration-runtime/has/server/financeDemo.js`
- `test/finance-phase1.test.js`
- `FINANCE-PHASE1.md`

## Files changed

- `server/station.js`: removes the retired Finance 404 rule; registers Finance pages and administrator-only demo metadata endpoints.
- `migration-runtime/has/public/home.html`: adds the initially hidden Finance navigation link.
- `migration-runtime/has/public/workspace-shell.js`: adds the same link to shared workspace navigation.
- `migration-runtime/has/public/department-access.js`: shows Finance only when the owner-only access endpoint allows it. HR and QA access checks retain their existing behavior.

## Phase 2 integration plan — requires UI approval first

Existing WWH/DA reports are mutable monthly records in `has_reports`, keyed by scope, kind and month. `revision` is a concurrency counter and recent edit history is bounded. It is not an immutable submission/version archive. RH uses the same monthly report storage through its existing service. The current editable reports and Excel import/export flow do not guarantee retention of every original submitted file.

Before Phase 2 implementation, explain and approve an additive migration for:

1. Immutable submission versions identified by station + account + month + report type + version. Retain an exact source snapshot, submitting identity/time, original filename/MIME/size/hash/storage key, and any generated-export metadata separately.
2. Version-linked attachment metadata and immutable original files, preserving upload format.
3. Independent review events/status for each version, with reviewer identity/time and notes. New submissions start pending; old versions and review events remain intact.
4. Account-specific report applicability, deadline and review requirements, plus explicit Finance role/scope policies. Keep owner-only access until those policies are approved.

Keep `has_reports` and the operational auto-save workflow intact. Add an explicit submission boundary; do not treat every auto-save revision as a weekly financial submission. Historical versions that were not retained cannot be reconstructed honestly from the current row. Do not label a regenerated Excel export as an original upload.

Replace the memory store in `finance-demo-data.js` and demo row generation in `finance-report-view.js` with versioned API snapshots. Reuse the native report builders and account-specific RH/export modules behind those endpoints. Wire downloads to immutable original files and attachments; use generated exports only when explicitly labelled. Replace demo due rules and statuses with server-side policy/status calculations. Add scoped authorization checks to every catalogue, snapshot, review, version-history, attachment-preview and download request.

The Phase 1 demo endpoints expose only configured directory metadata. They deliberately reject write operations and are not a review API.

## Validation

Automated coverage includes owner-only metadata and navigation access, no write endpoints, station/account identity isolation, RH applicability/deadline handling, review/version history independence and explicit demo attachment naming. Browser checks cover the homepage, account search/filtering, all report tabs, historic versions, demo review/new-version transitions, attachment preview and access denial.

# Finance — submitted-report review center

Routes remain /finance and /finance/report-center. Only the exact existing owner identities may access Finance or its catalogue, reports, review actions, files, workbook sheets and event stream. Other accounts cannot access Finance. Operational submission checks are enabled only for LAX/MU under MU-SUBMISSION-PILOT.md. Other accounts retain their existing workflow.

Finance displays only immutable submissions already received. It cannot submit saved reports and does not expose working drafts: the prior Finance submit endpoint, draft endpoint, submit controls and submit-dialog script have been removed from the Finance page. Existing mutable reports are not converted into fake submissions. Report submissions now enter through the LAX/MU-only checkmark pilot. Finance itself remains a receiving and review workspace.

The four existing Finance tables retain version snapshots, original/generated file bytes, review events and account/month requirements. No database migration or business-data rewrite is needed for this release. Downloads preserve the exact stored complete file; preview transformations never alter snapshots or file bytes.

DA preview hides unused daily rows, retains entered zero values, relocates date/shared masters and shortens merged row spans. LAX/MU preview additionally hides wheelchair columns O/P. Complete report templates and wheelchair data remain in stored files and downloads. WWH retains the prior fit-to-workspace layout.

Rechargeable Hours displays workbook tabs using the same original XLSX selected by Download, or the frozen generated submission copy when no original is attached. Sheet names/order, cell text, number formatting, dimensions, merged cells, fills, fonts and borders are rendered from that file using the existing worksheet renderer. Users select one sheet at a time; supporting attachments and review stay version-linked. Preview has size limits; the unchanged file remains downloadable if preview is unavailable.

Submission week appears between Month and Search. Week intervals come from native WWH template cells B5:B10. WWH/DA versions and account statuses are filtered by their submitted date in America/Los_Angeles. The filter does not substitute another week's version. RH is monthly: its status is a gray dash and is excluded from required weekly review before the final reporting week. The selected final week (or the final week in the current month for All weeks) shows its actual monthly review status. Existing requirement/deadline rules continue to apply then.

The 30-second page refresh has been removed. An authenticated server event stream announces new submissions; only a changed submission token causes the client to reload data. Keepalives and unchanged reconnects do not redraw the page. Active review-note editing/dialogs defer the update and show a notice. Manual Refresh remains available. No account-count chip appears beside the heading.

Finance homepage reuses the site's blue 3D report icon and omits the card description requested for removal.

Validation covers submitted-only API behavior, owner-only access, weekly boundaries and RH final-week rules, DA row filtering/merged cells/source preservation, exact workbook sheet tabs, streamed submission changes, existing version/review/file persistence, and operational report/account/PBB/WCHR regressions. No test records are inserted into production. Browser screenshot verification is unavailable while local browser use is disabled in Work settings.

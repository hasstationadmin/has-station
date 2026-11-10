# LAX/MU submission pilot

Only the LAX/MU report workspace exposes this pilot. APIs independently check the existing selected-account assignment and DA/WWH/RH permissions; SFO/MU, LAX/SQ and every other workspace receive 403. Finance remains owner-only and cannot submit reports.

## User flow

- WWH: each active native Week cell has a gray/green check. Checking schedules a server-side 30-minute countdown. Unchecking during the countdown cancels it. Repeated checks never reset the deadline.
- DA: date checks confirm one day. Only when every date in the native WWH period is checked does that week's 30-minute countdown begin. Unchecking any date cancels that week; the dashboard can also cancel the whole week's confirmation. Required DA fields and the shared daily flight count are checked; enter a flight count of 0 to confirm a no-flight day.
- RH: Monthly Submit schedules the same cancellable 30-minute countdown. A zero-charge month can be explicitly submitted.
- At expiry, the server prepares a full native monthly snapshot and XLSX, checks revisions again, then atomically archives a Finance version and locks that period's submission checks. Each WWH/DA week and RH month can submit only once.
- Report contents stay editable after submission. Subsequent weekly snapshots are cumulative and include saved corrections to earlier periods. Archived snapshots/files and old reviews never change.

The report page dashboard shows native week ranges, WWH/DA/RH checks, unchecked date counts, missing fields, countdowns and submission results. RH appears in the final week column. Incomplete data prevents arming the relevant check and is checked again at the deadline. A validation failure shows Needs attention; correct the data and re-arm a fresh countdown. Temporary export or revision conflicts retry without reopening the expired cancellation window.

## Persistence and recovery

Three additive tables in the existing backed-up operational SQLite database store DA marks (`mu_submission_marks`), period jobs (`mu_submission_jobs`) and append-only actions (`mu_submission_events`). Operational report records are not altered by this migration. The worker survives closed tabs and resumes interrupted jobs after process restart. Finance archive insertion and job completion share one SQLite transaction, preventing duplicate archives on restart.

Checks use optimistic action revisions to protect simultaneous editors. Countdown time is anchored to the server. Live metadata updates only the dashboard/checks; the one-second timer changes countdown labels, not the report grid.

Snapshots record the intended native `reportingPeriod` (month/week/from/to/label). Finance's weekly report list and received-week colours use this explicit period even for a late submission. Legacy submissions without period metadata retain their submission-date fallback in Los Angeles time.

## Validation

Automated checks use isolated databases and an advanced clock, never real report submissions. Coverage includes WWH cancellation/deadline, DA per-day completion and cancellation, zero RH, repeated actions, source edits entering later cumulative versions, restarted processing, transient retry locks, permission/assignment denial, and report UI checks remaining locked while inputs stay editable. Existing Finance/DA/PBB/WCHR regressions are included.

Browser screenshot review is unavailable while local browser use is disabled in Work settings. Production verification is limited to migration-on-copy, real-data read checks, source/asset checks, authentication denial and service readiness. Production marks/jobs are left empty until users act.

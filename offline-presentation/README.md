# HAS-Station Station Briefing · offline

`dist/HAS-Station-Briefing.exe` is the whole briefing deck in one Windows file. Double-click it:
it opens the deck in a Microsoft Edge app window (Chrome or the default browser as fallback).
No sign-in and no internet connection are needed. Closing the window ends the program.

Windows may show "Windows protected your PC" the first time because the file is not code-signed:
click **More info → Run anyway**.

## What changed from has-station.com/presentation.html
- Works offline: no Firebase sign-in; all numbers are the snapshot in the deck (Dec 10, 2026).
- Slide 1: the 3D apron animation is removed; the cover shows the real sign-in page on a laptop and a phone.
- Slide 4 (new): clickable copy of the home page for LAX / MU (`site/demo-home.html`).
- Last slide: uses the 3D apron animation that used to be on the cover.
- The three "Plan 1" slides (data sources, the report, automation) are removed; the deck has 8 slides.

## Rebuild
```bash
python3 tools/patch_deck.py      # presentation.html -> site/index.html
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui" -o dist/HAS-Station-Briefing.exe .
```
The data lives in the `DATA`, `QA`, `ADOPT` and `SNAP_SCHED` blocks of
`migration-runtime/has/public/presentation.html`, and `site/demo-data.js` for the demo slide.

#!/usr/bin/env bash
# Runs the test suite on the server against a throwaway copy of the deployed app, never the live
# directory. Test-only packages (linkedom) live in /home/ubuntu/has-station-testdeps, outside the app.
# Usage on the server:
#   bash server-test.sh [changes.tar] [test files...]
# changes.tar (optional) holds changed files at their repository paths and is applied to the copy
# first, so a change can be tested before it is deployed. With no test files, every test runs.
set -euo pipefail
app=/var/www/has-station
deps=/home/ubuntu/has-station-testdeps
linkedom=$(python3 -c 'import json;print(json.load(open("'"$app"'/package-lock.json"))["packages"]["node_modules/linkedom"]["version"])')
if [ "$(node -p 'try{require("'"$deps"'/node_modules/linkedom/package.json").version}catch{""}')" != "$linkedom" ]; then
  mkdir -p "$deps"
  npm install --no-save --no-audit --no-fund --prefix "$deps" "linkedom@$linkedom" >/dev/null
fi
stage=$(mktemp -d /tmp/has-station-test-XXXXXXXX)
trap 'rm -rf -- "$stage"' EXIT
(cd "$app" && tar --exclude=./node_modules -cf - .) | tar -xf - -C "$stage"
# The copy uses the live packages read-only, plus the test-only ones.
mkdir "$stage/node_modules"
for entry in "$app"/node_modules/* "$app"/node_modules/.bin; do ln -s "$entry" "$stage/node_modules/"; done
for entry in "$deps"/node_modules/*; do [ -e "$stage/node_modules/$(basename "$entry")" ] || ln -s "$entry" "$stage/node_modules/"; done
if [ $# -gt 0 ] && [[ "$1" == *.tar ]]; then tar -xf "$1" -C "$stage"; shift; fi
cd "$stage"
if [ $# -gt 0 ]; then node --test "$@"; else node --test; fi

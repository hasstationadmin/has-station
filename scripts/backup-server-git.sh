#!/usr/bin/env bash
# Back up the deployed source through the server's existing GitHub deploy key.
set -euo pipefail
cd /var/www/has-station
export GIT_SSH_COMMAND='ssh -i /home/ubuntu/.ssh/has-station-github -o IdentitiesOnly=yes -o UserKnownHostsFile=/home/ubuntu/.ssh/has-station-github-known-hosts -o StrictHostKeyChecking=yes -o BatchMode=yes'
remote=git@github.com:hasstationadmin/has-station.git
git ls-remote "$remote" refs/heads/main >/dev/null
snapshot=$(python3 scripts/package-server-backup.py)
archive=$(printf '%s' "$snapshot" | python3 -c 'import json,sys; print(json.load(sys.stdin)["archive"])')
case "$archive" in /home/ubuntu/has-station-backups/source-*.tar.gz) ;; *) echo 'Unexpected snapshot path' >&2; exit 1 ;; esac
checkout=$(mktemp -d /home/ubuntu/has-station-backups/github-backup-XXXXXXXX)
# The checkout is only a staging area; GitHub keeps the result.
trap 'cd / && rm -rf -- "$checkout"' EXIT
git clone --branch main --single-branch --quiet "$remote" "$checkout"
cd "$checkout"
# This is a newly created isolated checkout, never the live service directory.
git rm -r --quiet --ignore-unmatch .
tar -xzf "$archive" -C "$checkout"
git add --all
if git diff --cached --quiet; then
  echo 'GitHub already matches the deployed snapshot'
else
  git -c user.name=hasstationadmin -c user.email=hasstationadmin@users.noreply.github.com commit --quiet -m "Backup deployed server: mobile passkey login, Main Account vacancies and full-bleed HAS-Station icon"
  git push origin main
fi
echo "GitHub backup commit: $(git rev-parse HEAD)"
echo "Verified source snapshot: $archive"

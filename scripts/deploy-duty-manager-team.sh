#!/usr/bin/env bash
# Deploys the Duty Manager team / automatic Reports to change. Run on the server from a fresh
# clone of this branch: bash scripts/deploy-duty-manager-team.sh
# It copies files only if every live file still matches the server backup it was built on.
set -euo pipefail
APP=/var/www/has-station
BASE=bdaaff4
FILES="migration-runtime/has/public/organization-model.js migration-runtime/has/public/hr.js migration-runtime/has/public/hr.html migration-runtime/has/public/organization.html migration-runtime/has/server/autoAccessProvisioning.js migration-runtime/has/server/employeeOrganization.js migration-runtime/has/server/employeeProcessing.js"
cd "$(dirname "$0")/.."
changed=0
for f in $FILES; do
  if [ "$(git hash-object "$APP/$f")" != "$(git rev-parse "$BASE:$f")" ]; then echo "Changed on the server since the backup: $f"; changed=1; fi
done
[ "$changed" = 0 ] || { echo "STOP: nothing was changed."; exit 1; }
BACKUP=/home/ubuntu/has-station-backups/pre-deploy-$(date -u +%Y%m%dT%H%M%SZ)
for f in $FILES; do mkdir -p "$BACKUP/$(dirname "$f")"; cp -p "$APP/$f" "$BACKUP/$f"; done
for f in $FILES; do cp "$f" "$APP/$f"; done
for f in $FILES; do
  case "$f" in *.js) node --check "$APP/$f" || { for g in $FILES; do cp -p "$BACKUP/$g" "$APP/$g"; done; echo "STOP: syntax check failed, old files restored."; exit 1; };; esac
done
echo "Old files saved in $BACKUP"
pm2 restart has-station
sleep 5
curl -fsS https://has-station.com/api/ready && echo && echo "DEPLOYED"

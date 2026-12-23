#!/bin/sh
# Copies the website's own pictures and checklist questions into the app, so the
# app and the website share one source (migration-runtime/has/public).
set -e
SITE="$SRCROOT/../../migration-runtime/has/public"
OUT="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/Site"
rm -rf "$OUT"
mkdir -p "$OUT"
cp "$SITE/has-pbb-data.js" "$SITE/privacy.html" "$SITE/has-report.html" "$SITE/paf-company-policies.js" "$OUT/"
# The reporting-line rules behind the Organization page.
cp "$SITE/employee-positions.js" "$SITE/employee-account-groups.js" "$SITE/organization-model.js" "$OUT/"
cp "$SITE/assets/fonts/has-gate-poppins-extrabold.ttf" "$OUT/"
for name in login-hallmark-network-v2.webp hero-globe-north-america-mobile-v1.webp checklist-resource-icon-v1.webp; do
  cp "$SITE/assets/$name" "$OUT/"
done
for name in has-gate-terminal-132-205-v4.webp has-movement-night-v1.webp floor-level-lax-v2.webp fuselage-gap-lax-v2.webp \
  departure-spotter-between-has-v1.webp departure-spotter-engine-has-v1.webp departure-spotter-box-v2.png; do
  cp "$SITE/assets/pbb/$name" "$OUT/"
done
cp "$SITE"/assets/pbb/staff/signed-*.webp "$SITE"/assets/pbb/staff/complete-*.webp "$OUT/"
# Every photo a checklist question uses.
grep -oE "[A-Za-z0-9_.-]+\.(webp|jpg|png)" "$SITE/has-pbb-data.js" | sort -u | while read -r name; do
  cp "$SITE/assets/pbb/$name" "$OUT/"
done

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {box, launchChrome, previewServer} from './layout-preview.js';

const profilePath = 'migration-runtime/has/public/profile.html';

function profileFixture({showActivity = false} = {}) {
  let html = fs.readFileSync(profilePath, 'utf8');
  html = html.replace(' data-permission-pending', '');
  html = html.replace(/<script\b[\s\S]*?<\/script>/g, '');
  html = html.replace(/<p class="workspace-permission-notice"[\s\S]*?<\/p>/, '');
  html = html.replace('<div id="profile-content" hidden>', '<div id="profile-content">');
  if (showActivity) html = html.replace('<section hidden style="display:none" class="profile-panel personal-panel activity-card attendance-card">', '<section class="profile-panel personal-panel activity-card attendance-card">');
  return html;
}

test('profile hides only its emergency panel and keeps the record in the page', async () => {
  const html = fs.readFileSync(profilePath, 'utf8');
  const css = fs.readFileSync('migration-runtime/has/public/profile-emergency.css', 'utf8');
  const home = fs.readFileSync('migration-runtime/has/public/home.html', 'utf8');
  assert.match(html, /profile-emergency-panel/);
  assert.match(html, /Emergency Procedure Notification/);
  assert.match(html, /\/has\/home-emergency\.js\?v=20261030-phone-right/);
  assert.match(html, /\/has\/emergency-notification-model\.js\?v=20261030-calls/);
  assert.match(html, /href="\/has\/profile-emergency\.css\?v=20261109-hide-emergency-panel"/);
  assert.match(css, /body\[data-workspace-page="profile"\] \.profile-emergency-panel\{display:none!important\}/);
  assert.match(home, /class="glass-panel home-quick-panel home-emergency-panel"/);
  assert.doesNotMatch(fs.readFileSync('migration-runtime/has/public/home.css', 'utf8'), /profile-emergency-panel\{display:none/);

  const shown = path.join(os.tmpdir(), 'has-profile-emergency-shown.html');
  const stacked = path.join(os.tmpdir(), 'has-profile-emergency-stacked.html');
  fs.writeFileSync(shown, profileFixture({showActivity: true}));
  fs.writeFileSync(stacked, profileFixture({showActivity: false}));
  const preview = await previewServer(new Map([['shown.html', shown], ['stacked.html', stacked]]));
  const chrome = await launchChrome();
  try {
    const desktop = await chrome.open(`${preview.origin}/__fixture/shown.html`, 1280, 1000);
    const emergency = await desktop.measure(box('.profile-emergency-panel'));
    const column = await desktop.measure(box('.profile-dashboard > .profile-side-panels'));
    const pbb = await desktop.measure(box('.profile-pbb-column'));
    const activity = await desktop.measure(box('.profile-activity-panels'));
    const report = await desktop.measure(box('.profile-report-panel'));
    const requests = await desktop.measure(box('.request-panel'));
    assert.equal(emergency.display, 'none');
    assert.equal(column.display, 'none');
    assert.ok(report.height > 20 && requests.height > 20);
    assert.ok(activity.left - pbb.right < 48 && activity.left > pbb.left, `desktop gap ${activity.left - pbb.right}`);
    assert.ok(Math.abs(pbb.top - activity.top) < 8);
    await desktop.screenshot('/opt/cursor/artifacts/profile-desktop-no-emergency.png');
    await desktop.close();

    const mobile = await chrome.open(`${preview.origin}/__fixture/shown.html`, 390, 1000);
    const mobilePbb = await mobile.measure(box('.profile-pbb-column'));
    const mobileActivity = await mobile.measure(box('.profile-activity-panels'));
    const mobileEmergency = await mobile.measure(box('.profile-emergency-panel'));
    assert.equal(mobileEmergency.display, 'none');
    assert.ok(mobileActivity.top >= mobilePbb.bottom - 2);
    assert.ok(mobileActivity.top - mobilePbb.bottom < 48);
    await mobile.screenshot('/opt/cursor/artifacts/profile-mobile-no-emergency.png');
    await mobile.close();

    const collapsed = await chrome.open(`${preview.origin}/__fixture/stacked.html`, 1280, 900);
    const only = await collapsed.measure(box('.profile-pbb-column'));
    const board = await collapsed.measure(box('.profile-dashboard'));
    assert.ok(board.width - only.width < 8, `empty column remains ${board.width - only.width}`);
    await collapsed.close();
  } finally {
    await chrome.close();
    preview.server.close();
  }
});

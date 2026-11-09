import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {box, launchChrome, previewServer} from './layout-preview.js';

const homePath = 'migration-runtime/has/public/home.html';
const cssPath = 'migration-runtime/has/public/home.css';

function overlaps(a, b) {
  if (!a || !b || a.width === 0 || b.width === 0) return false;
  return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
}

function homeFixture() {
  let html = fs.readFileSync(homePath, 'utf8');
  html = html.replace(' class="home-auth-pending"', '');
  html = html.replace(' data-permission-pending', '');
  html = html.replace(/<script\b[\s\S]*?<\/script>/g, '');
  html = html.replace('<div id="flight-account" class="flight-account"></div>', `<div id="flight-account" class="flight-account"><button class="workspace-bell" type="button" aria-label="Notifications"><img class="workspace-bell-art" alt="" src="/assets/notification-bell-blue-v1.webp"></button><button class="login-button" type="button" aria-label="Account"><span class="flight-user-avatar">A</span></button></div>`);
  html = html.replace('</header>', '</header><button class="workspace-permission-button" type="button">Page permissions</button>');
  return html;
}

test('home mobile logo moves to the upper left without changing the asset or desktop header', async () => {
  const css = fs.readFileSync(cssPath, 'utf8');
  const html = fs.readFileSync(homePath, 'utf8');
  assert.match(html, /href="\/home\.css\?v=20261109-mobile-logo-left"/);
  assert.match(html, /src="\/assets\/has-station-logo-transparent-v2\.png"/);
  assert.match(css, /body\[data-workspace-page="home"\] \.home-topbar \.home-brand\{grid-column:1;grid-row:1;justify-self:start/);
  assert.match(css, /object-fit:contain;object-position:left center/);
  assert.match(css, /\.home-brand img\{width:178px;height:76px;object-fit:contain\}/);
  assert.match(html, /href="https:\/\/has-station\.com\/has-pbb\.html" data-pbb-nav/);
  assert.match(css, /\.home-sidebar \[data-checklist-access\],\.home-page \.home-emergency-panel\{display:none!important\}/);
  assert.doesNotMatch(css, /body\[data-workspace-page="home"\] \.home-emergency-panel\{display:\s*none/);
  const file = path.join(os.tmpdir(), 'has-home-logo-fixture.html');
  fs.writeFileSync(file, homeFixture());
  const preview = await previewServer(new Map([['home.html', file]]));
  const chrome = await launchChrome();
  try {
    const mobile = await chrome.open(`${preview.origin}/__fixture/home.html`, 390, 844);
    const logo = await mobile.measure(box('a.home-brand'));
    const image = await mobile.measure(box('a.home-brand img'));
    const header = await mobile.measure(box('.home-topbar'));
    const nav = await mobile.measure(box('.top-nav'));
    const menu = await mobile.measure(box('.menu-toggle'));
    const account = await mobile.measure(box('#flight-account'));
    const bell = await mobile.measure(box('.workspace-bell'));
    const avatar = await mobile.measure(box('.flight-user-avatar'));
    const permissions = await mobile.measure(box('.workspace-permission-button'));
    const emergency = await mobile.measure(box('.home-emergency-panel'));
    const pbb = await mobile.measure(box('[data-pbb-nav]'));
    assert.ok(Math.abs(image.width - image.height) < 1, `mobile logo box ${image.width}x${image.height}`);
    assert.equal(await mobile.measure(`getComputedStyle(document.querySelector('a.home-brand img')).objectFit`), 'contain');
    assert.ok(Math.abs(logo.left - header.left - 14) <= 2, `logo left ${logo.left} header ${header.left}`);
    assert.ok(logo.top < nav.top && menu.top > logo.bottom - 4);
    assert.equal(emergency.display, 'none');
    assert.equal(pbb.display, 'flex');
    assert.equal(await mobile.measure(`document.querySelector('[data-pbb-nav]').getAttribute('href')`), 'https://has-station.com/has-pbb.html');
    for (const control of [account, bell, avatar, permissions]) assert.equal(overlaps(logo, control), false);
    await mobile.screenshot('/opt/cursor/artifacts/home-mobile-390.png');
    await mobile.close();

    for (const width of [320, 375, 430]) {
      const page = await chrome.open(`${preview.origin}/__fixture/home.html`, width, 800);
      const narrowLogo = await page.measure(box('a.home-brand'));
      const narrowHeader = await page.measure(box('.home-topbar'));
      const controls = await Promise.all(['#flight-account', '.workspace-bell', '.flight-user-avatar', '.workspace-permission-button'].map(selector => page.measure(box(selector))));
      assert.ok(Math.abs(narrowLogo.left - narrowHeader.left - 14) <= 2);
      for (const control of controls) assert.equal(overlaps(narrowLogo, control), false);
      if (width === 320) await page.screenshot('/opt/cursor/artifacts/home-mobile-320.png');
      await page.close();
    }

    const desktop = await chrome.open(`${preview.origin}/__fixture/home.html`, 1280, 800);
    const wideLogo = await desktop.measure(box('a.home-brand'));
    const wideImage = await desktop.measure(box('a.home-brand img'));
    const wideNav = await desktop.measure(box('.top-nav'));
    const wideMenu = await desktop.measure(box('.menu-toggle'));
    assert.equal(wideMenu.display, 'none');
    assert.ok(wideImage.width > 100 && wideImage.height > 60);
    assert.equal(await desktop.measure(`document.querySelector('a.home-brand img').naturalWidth`), await desktop.measure(`document.querySelector('a.home-brand img').naturalHeight`));
    assert.equal(await desktop.measure(`getComputedStyle(document.querySelector('a.home-brand img')).objectFit`), 'contain');
    assert.ok(Math.abs((wideLogo.top + wideLogo.bottom) / 2 - (wideNav.top + wideNav.bottom) / 2) < 20);
    await desktop.screenshot('/opt/cursor/artifacts/home-desktop-1280.png');
    await desktop.close();
  } finally {
    await chrome.close();
    preview.server.close();
  }
});

test('pages that share home.css keep the centered mobile logo', async () => {
  const file = path.join(os.tmpdir(), 'has-shared-header-fixture.html');
  fs.writeFileSync(file, homeFixture().replace('data-workspace-page="home"', 'data-workspace-page="qa"'));
  const preview = await previewServer(new Map([['shared.html', file]]));
  const chrome = await launchChrome();
  try {
    const page = await chrome.open(`${preview.origin}/__fixture/shared.html`, 390, 844);
    const logo = await page.measure(box('a.home-brand'));
    const header = await page.measure(box('.home-topbar'));
    const center = (logo.left + logo.right) / 2;
    const headerCenter = (header.left + header.right) / 2;
    assert.ok(Math.abs(center - headerCenter) < 30, `shared header logo center ${center} vs ${headerCenter}`);
    await page.close();
  } finally {
    await chrome.close();
    preview.server.close();
  }
});

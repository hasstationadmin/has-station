const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
(async () => {
  const pub = path.resolve('migration-runtime/has/public');
  const source = path.join(pub, 'assets/has-station-app-fullbleed-v3.png');
  const dir = path.join(pub, 'assets/station-icons');
  fs.mkdirSync(dir, { recursive: true });
  for (const size of [32, 180, 192, 512]) await sharp(source).resize(size, size).removeAlpha().png().toFile(path.join(dir, `has-station-fullbleed-v3-${size}.png`));
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
  for (const file of walk(pub).filter(file => file.endsWith('.html'))) {
    let html = fs.readFileSync(file, 'utf8');
    html = html.replace(/<link\b[^>]*\brel="(?:icon|apple-touch-icon)"[^>]*>/g, '');
    html = html.replace(/<meta\b[^>]*\bname="apple-mobile-web-app-title"[^>]*>/g, '');
    html = html.replace('</head>', '<meta name="apple-mobile-web-app-title" content="HAS-Station"><link rel="icon" type="image/png" sizes="32x32" href="/assets/station-icons/has-station-fullbleed-v3-32.png"><link rel="apple-touch-icon" sizes="180x180" href="/assets/station-icons/has-station-fullbleed-v3-180.png"></head>');
    fs.writeFileSync(file, html);
  }
  const file = path.join(pub, 'push-manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  manifest.name = manifest.short_name = 'HAS-Station';
  manifest.icons = [192, 512].map(size => ({ src: `/assets/station-icons/has-station-fullbleed-v3-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any maskable' }));
  fs.writeFileSync(file, JSON.stringify(manifest));
  console.log('Supplied artwork packaged as browser and application icons');
})().catch(error => { console.error(error.message); process.exitCode = 1; });

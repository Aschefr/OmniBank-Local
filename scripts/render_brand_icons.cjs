// Rend les icônes Sesterix depuis les sources vectorielles resources/logo-sesterix*.svg (Chromium via Playwright).
// Ensuite : python scripts/generate_mobile_assets.py (icônes Android/iOS restantes et écrans de démarrage).
// Usage : node scripts/render_brand_icons.cjs
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const RES = path.join(ROOT, 'resources');
const ANDROID = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const svg = name => path.join(RES, `logo-sesterix${name}.svg`);

async function render(page, src, size, { opaque = false } = {}) {
  const html = `<html><body style="margin:0;background:transparent"><img src="${pathToFileURL(src)}" width="${size}" height="${size}" style="display:block"></body></html>`;
  await page.setViewportSize({ width: size, height: size });
  const tmp = path.join(RES, '.render.html');
  fs.writeFileSync(tmp, html);
  await page.goto(pathToFileURL(tmp).href);
  await page.waitForFunction(() => document.images[0].complete);
  const png = await page.screenshot({ omitBackground: !opaque, clip: { x: 0, y: 0, width: size, height: size } });
  fs.unlinkSync(tmp);
  return png;
}

// ICO à entrées PNG, la 256 en premier (Windows prend la première pour l'Explorateur).
function ico(entries) {
  const head = Buffer.alloc(6 + 16 * entries.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(entries.length, 4);
  let offset = head.length;
  entries.forEach(([size, png], i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, o); head.writeUInt8(size >= 256 ? 0 : size, o + 1);
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(png.length, o + 8); head.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...entries.map(([, png]) => png)]);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const out = (file, buf) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, buf); console.log('  ' + path.relative(ROOT, file)); };

  // Maîtres pour generate_mobile_assets.py, logo web et stores (carré plein, opaque)
  out(path.join(RES, 'icon-1024.png'), await render(page, svg(''), 1024, { opaque: true }));
  out(path.join(RES, 'icon-round-1024.png'), await render(page, svg('-round'), 1024));
  out(path.join(ROOT, 'static', 'img', 'logo.png'), await render(page, svg(''), 256, { opaque: true }));

  // Windows / Tauri : carré arrondi, version simplifiée jusqu'à 32 px
  const sq = {}, sm = {};
  for (const s of [512, 256, 128, 64, 48]) sq[s] = await render(page, svg('-squircle'), s);
  for (const s of [32, 24, 16]) sm[s] = await render(page, svg('-small'), s);
  const T = path.join(ROOT, 'src-tauri', 'icons');
  out(path.join(T, 'icon.png'), sq[512]);
  out(path.join(T, '128x128.png'), sq[128]);
  out(path.join(T, '128x128@2x.png'), sq[256]);
  out(path.join(T, '32x32.png'), sm[32]);
  const icoBuf = ico([[256, sq[256]], [128, sq[128]], [64, sq[64]], [48, sq[48]], [32, sm[32]], [24, sm[24]], [16, sm[16]]]);
  out(path.join(T, 'icon.ico'), icoBuf);
  out(path.join(ROOT, 'static', 'favicon.ico'), icoBuf);

  // Android : calque avant et icône thématique (maîtres xxxhdpi), icônes de notification
  out(path.join(ANDROID, 'mipmap-xxxhdpi', 'ic_launcher_foreground.png'), await render(page, svg('-foreground'), 432));
  out(path.join(ANDROID, 'mipmap-xxxhdpi', 'ic_launcher_monochrome.png'), await render(page, svg('-monochrome'), 432));
  const notify = { 'drawable-mdpi': 24, 'drawable-hdpi': 36, 'drawable-xhdpi': 48, 'drawable-xxhdpi': 72, 'drawable-xxxhdpi': 96, drawable: 48 };
  for (const [dir, s] of Object.entries(notify)) {
    const png = await render(page, svg('-notify'), s);
    for (const name of ['ic_stat_notify.png', 'ic_stat_omnibank.png']) out(path.join(ANDROID, dir, name), png);
  }
  await browser.close();
})();

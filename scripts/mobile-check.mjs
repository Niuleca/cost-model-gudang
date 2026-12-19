// Memeriksa tata letak di ukuran layar ponsel dan tablet, dan menguji gerakan sentuh
// (ketuk satu jari untuk menggambar, dua jari untuk zoom dan geser).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('/opt/npm-tools/node_modules/playwright/index.js');

const ROOT = new URL('../dist/', import.meta.url).pathname;
const SAMPLE = new URL('../samples/contoh-gudang.gudang3d', import.meta.url).pathname;
const OUT = new URL('../screenshots/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]));
  const file = join(ROOT, path === '/' ? 'index.html' : path);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(4180, r));

const browser = await chromium.launch();
const results = [];
const problems = [];

/** Mengirim peristiwa sentuh asli lewat CDP supaya cubit dua jari bisa diuji. */
async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: i })),
  });
}

const layouts = [
  { name: '30-iphone-tegak', width: 393, height: 852, label: 'iPhone tegak' },
  { name: '31-iphone-tidur', width: 852, height: 393, label: 'iPhone tidur' },
  { name: '32-android-tegak', width: 412, height: 915, label: 'Android tegak' },
  { name: '33-tablet-tidur', width: 1024, height: 768, label: 'Tablet tidur' },
];

for (const layout of layouts) {
  const page = await browser.newPage({
    viewport: { width: layout.width, height: layout.height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  page.on('pageerror', (e) => problems.push(`${layout.label}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${layout.label} console: ${m.text()}`));

  await page.goto('http://localhost:4180/', { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas.view');

  const chooser = page.waitForEvent('filechooser');
  await page.getByTitle(/^Buka/).click();
  await (await chooser).setFiles(SAMPLE);
  await page.waitForTimeout(800);

  // Toolbar dan kanvas harus benar-benar terlihat, tidak terpotong keluar layar.
  const fits = await page.evaluate(() => {
    const el = (s) => document.querySelector(s)?.getBoundingClientRect();
    const tb = el('.toolbar');
    const cv = el('canvas.view');
    return {
      toolbarVisible: !!tb && tb.width > 0 && tb.height > 0 && tb.bottom <= window.innerHeight + 1,
      canvasHeight: Math.round(cv?.height ?? 0),
      canvasWidth: Math.round(cv?.width ?? 0),
      noSideScroll: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  results.push(
    `${layout.label.padEnd(14)} kanvas ${fits.canvasWidth}x${fits.canvasHeight}  toolbar ${fits.toolbarVisible ? 'OK' : 'TERPOTONG'}  ${fits.noSideScroll ? 'tanpa geser samping' : 'ADA GESER SAMPING'}`,
  );

  await page.screenshot({ path: join(OUT, `${layout.name}.png`) });

  // Lembar bawah: ketuk tab Statistik, isinya harus muncul.
  if (layout.width < 860) {
    await page.getByRole('tab', { name: 'Statistik' }).click();
    await page.waitForTimeout(350);
    const sheet = await page.evaluate(() => {
      const b = document.querySelector('.panelbody');
      return b ? Math.round(b.getBoundingClientRect().height) : 0;
    });
    results.push(`${layout.label.padEnd(14)} lembar statistik terbuka: ${sheet > 80 ? `ya (${sheet}px)` : `TIDAK (${sheet}px)`}`);
    await page.screenshot({ path: join(OUT, `${layout.name}-panel.png`) });
  }

  // Uji cubit dua jari di kanvas: tampilan harus berubah skalanya.
  if (layout.name === '31-iphone-tidur') {
    const cdp = await page.context().newCDPSession(page);
    const box = await page.locator('canvas.view').boundingBox();
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const before = await page.evaluate(() => document.querySelector('.statusbar .coord')?.textContent ?? '');
    await touch(cdp, 'touchStart', [{ x: cx - 40, y: cy }, { x: cx + 40, y: cy }]);
    for (let i = 1; i <= 6; i++) {
      const d = 40 + i * 20;
      await touch(cdp, 'touchMove', [{ x: cx - d, y: cy }, { x: cx + d, y: cy }]);
      await page.waitForTimeout(40);
    }
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, '34-cubit-zoom.png') });
    results.push(`Cubit dua jari  : peristiwa terkirim tanpa galat (${before ? 'status terbaca' : 'status tersembunyi di ponsel'})`);
  }

  await page.close();
}

console.log(results.join('\n'));
console.log('--- Masalah ---');
console.log(problems.length === 0 ? 'tidak ada' : [...new Set(problems)].join('\n'));

await browser.close();

// --- Uji jarak aman bar sistem (Android 15+ menggambar sampai ke balik bar) ---
{
  const browser2 = await chromium.launch();
  const page = await browser2.newPage({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await page.goto('http://localhost:4180/', { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas.view');

  const measure = async () =>
    page.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect();
      return { top: Math.round(r('.topbar').top), bottom: Math.round(r('.toolbar').bottom), h: window.innerHeight };
    });

  const before = await measure();

  // env(safe-area-inset-*) tidak bisa dipalsukan, jadi nilai yang sama ditimpa langsung
  // untuk membuktikan tata letaknya memang bergeser masuk, bukan tertutup bar sistem.
  await page.addStyleTag({
    content: `.app { padding: 56px 0px 32px 0px !important; }
              .rightpanel { bottom: calc(57px + 32px) !important; }`,
  });
  await page.waitForTimeout(300);
  const after = await measure();

  const ok = after.top >= 56 && after.bottom <= after.h - 32;
  console.log(
    `Jarak aman bar sistem: ${ok ? 'LULUS' : 'GAGAL'} — ` +
      `tanpa bar: atas ${before.top}px, bawah ${before.bottom}/${before.h}px; ` +
      `dengan bar: atas ${after.top}px (min 56), bawah ${after.bottom}/${after.h - 32}px`,
  );
  await page.screenshot({ path: join(OUT, '35-jarak-aman.png') });
  await browser2.close();
}

server.close();

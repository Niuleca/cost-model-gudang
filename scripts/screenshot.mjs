// Memeriksa tampilan aplikasi: membuka build produksi di browser, memuat berkas contoh
// lewat jalur "Buka" yang asli, lalu menyimpan tangkapan layar 2D dan 3D.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

// Playwright terpasang di luar proyek ini (hanya dipakai untuk pemeriksaan tampilan).
const { chromium } = createRequire(import.meta.url)('/opt/npm-tools/node_modules/playwright/index.js');

const ROOT = new URL('../dist/', import.meta.url).pathname;
const SAMPLE = new URL('../samples/contoh-gudang.gudang3d', import.meta.url).pathname;
const OUT = new URL('../screenshots/', import.meta.url).pathname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]));
  const file = join(ROOT, path === '/' ? 'index.html' : path);
  if (!file.startsWith(ROOT)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});

await new Promise((r) => server.listen(4178, r));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

await page.goto('http://localhost:4178/', { waitUntil: 'networkidle' });
await page.waitForSelector('canvas.view');

// Buka berkas contoh lewat tombol Buka (memakai jalur kode yang sama dengan pengguna).
const chooser = page.waitForEvent('filechooser');
await page.getByTitle(/^Buka/).click();
await (await chooser).setFiles(SAMPLE);
await page.waitForTimeout(900);

const title = await page.getByLabel('Nama proyek').inputValue();
console.log('Nama proyek terbaca:', title);

await page.screenshot({ path: join(OUT, '01-layout-2d.png') });

// Tab statistik.
await page.getByRole('tab', { name: 'Statistik' }).click();
await page.waitForTimeout(250);
const stats = await page.locator('.panelbody').innerText();
await page.screenshot({ path: join(OUT, '02-statistik.png') });

// Tampak 3D.
await page.getByRole('group', { name: 'Tampilan' }).getByText('3D').click();
await page.waitForTimeout(900);
await page.screenshot({ path: join(OUT, '03-tampak-3d.png') });

// Pilih satu rack dari daftar lalu lihat panel properti.
await page.getByRole('tab', { name: 'Properti' }).click();
await page.getByRole('tab', { name: 'Layer' }).click();
await page.getByRole('button', { name: /Rack blok A/ }).click();
await page.getByRole('tab', { name: 'Properti' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: join(OUT, '04-properti-rack.png') });

// Mode modeling.
await page.getByRole('group', { name: 'Mode' }).getByText('Modeling').click();
await page.getByRole('group', { name: 'Tampilan' }).getByText('2D').click();
await page.waitForTimeout(400);
await page.screenshot({ path: join(OUT, '05-mode-modeling.png') });

console.log('--- Statistik ---');
console.log(stats);
console.log('--- Masalah di halaman ---');
console.log(problems.length === 0 ? 'tidak ada' : problems.join('\n'));

await browser.close();
server.close();

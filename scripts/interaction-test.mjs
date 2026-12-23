// Uji alur pakai sungguhan: menggambar dinding, menaruh rack, menggambar bidang,
// menariknya jadi 3D, lalu memeriksa angka yang keluar di panel. Semua lewat klik nyata.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('/opt/npm-tools/node_modules/playwright/index.js');

const ROOT = new URL('../dist/', import.meta.url).pathname;
const OUT = new URL('../screenshots/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]));
  const file = join(ROOT, path === '/' ? 'index.html' : path);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { 'content-type': `${MIME[extname(file)] ?? 'application/octet-stream'}; charset=utf-8` });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(4179, r));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

await page.goto('http://localhost:4179/', { waitUntil: 'networkidle' });
await page.waitForSelector('canvas.view');

const canvas = page.locator('canvas.view');
const box = await canvas.boundingBox();
/** Klik pada titik relatif di dalam kanvas. */
const click = async (fx, fy) => {
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  await page.waitForTimeout(90);
};

const results = [];
const check = (name, actual, expected) => {
  const ok = String(actual) === String(expected);
  results.push(`${ok ? 'LULUS' : 'GAGAL'}  ${name}: ${actual}${ok ? '' : ` (harusnya ${expected})`}`);
};

const objectNames = async () => {
  await page.getByRole('tab', { name: 'Layer' }).click();
  const rows = await page.locator('.objrow b').allInnerTexts();
  return rows;
};

// ---- 1. Dinding tertutup ----
await page.keyboard.press('w');
await click(0.25, 0.25);
await click(0.72, 0.25);
await click(0.72, 0.76);
await click(0.25, 0.76);
await page.keyboard.press('Enter');
await page.waitForTimeout(200);
check('objek setelah menggambar dinding', (await objectNames()).length, 1);

// ---- 2. Rack di dalam gudang ----
await page.keyboard.press('r');
await click(0.45, 0.4);
await click(0.45, 0.55);
await page.waitForTimeout(200);
const names = await objectNames();
check('objek setelah menaruh 2 rack', names.length, 3);
check('nama rack kedua', names[2], 'Rack 2');

// ---- 3. Statistik terisi ----
await page.getByRole('tab', { name: 'Statistik' }).click();
await page.waitForTimeout(200);
const statText = await page.locator('.panelbody').innerText();
// 2 rack bawaan: 10 bay x 5 level x 2 pallet x 2 baris = 200 per rack.
check('posisi pallet dua rack bawaan', /Posisi pallet\s+([\d.]+)/.exec(statText)?.[1], '400');
await page.screenshot({ path: join(OUT, '10-gambar-sendiri.png') });

// ---- 4. Urungkan mengembalikan jumlah objek ----
await page.keyboard.press('Control+z');
await page.waitForTimeout(200);
check('objek setelah urungkan', (await objectNames()).length, 2);
await page.keyboard.press('Control+y');
await page.waitForTimeout(200);
check('objek setelah ulangi', (await objectNames()).length, 3);

// ---- 5. Mode modeling: gambar persegi lalu tarik jadi 3D ----
await page.getByRole('group', { name: 'Mode' }).getByText('Modeling').click();
await page.keyboard.press('b');
await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.62);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.72, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(250);
check('objek setelah menggambar persegi', (await objectNames()).length, 4);

// Tarik: klik di dalam bidang lalu geser ke atas layar.
await page.keyboard.press('p');
await page.mouse.move(box.x + box.width * 0.36, box.y + box.height * 0.67);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.36, box.y + box.height * 0.5, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(250);
await page.getByRole('tab', { name: 'Properti' }).click();
await page.waitForTimeout(200);
const shapeText = await page.locator('.panelbody').innerText();
const tinggi = /Tinggi \(tarik\)\s*\n?\s*([\d,.]+\s*m?m?)/.exec(shapeText)?.[1]?.trim();
results.push(`INFO   tinggi hasil tarik: ${tinggi ?? 'tidak terbaca'}`);
check('bentuk punya volume setelah ditarik', /Volume/.test(shapeText) && !/Volume\s*\n?\s*—/.test(shapeText), 'true');

await page.getByRole('group', { name: 'Tampilan' }).getByText('3D').click();
await page.waitForTimeout(700);
await page.screenshot({ path: join(OUT, '11-tarik-3d.png') });

// ---- 6. Sorot seleksi benar-benar tergambar ----
await page.getByRole('group', { name: 'Tampilan' }).getByText('2D').click();
await page.waitForTimeout(500);
// Dibaca dari tangkapan layar: isi kanvas WebGL tidak disimpan setelah digambar.
const viewPng = (await page.locator('canvas.view').screenshot()).toString('base64');
const hasHighlight = await page.evaluate(async (d) => {
  const i = new Image();
  i.src = 'data:image/png;base64,' + d;
  await i.decode();
  const c = document.createElement('canvas');
  c.width = i.width;
  c.height = i.height;
  const g = c.getContext('2d');
  g.drawImage(i, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  // Warna sorot seleksi #ff3b1f: merah kuat, hijau dan biru rendah.
  let n = 0;
  for (let k = 0; k < px.length; k += 4) {
    if (px[k] > 200 && px[k + 1] < 130 && px[k + 2] < 110) n++;
  }
  return n;
}, viewPng);
check('piksel garis sorot seleksi terlihat', hasHighlight > 50, 'true');

console.log(results.join('\n'));
console.log('--- Masalah di halaman ---');
console.log(problems.length === 0 ? 'tidak ada' : problems.join('\n'));

await browser.close();
server.close();
process.exit(results.some((r) => r.startsWith('GAGAL')) ? 1 : 0);

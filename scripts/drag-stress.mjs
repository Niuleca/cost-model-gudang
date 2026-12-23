// Uji beban: pilih semua lalu geser berkali-kali; memantau kebocoran memori GPU dan galat.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('/opt/npm-tools/node_modules/playwright/index.js');
const ROOT = new URL('../dist/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = createServer(async (q, r) => {
  const p = normalize(q.url.split('?')[0]); const f = join(ROOT, p === '/' ? 'index.html' : p);
  try { const b = await readFile(f); r.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404).end(); }
});
await new Promise((r) => server.listen(4190, r));
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 846, height: 390 }, isMobile: true, hasTouch: true });
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.addInitScript(() => {
  const c = (window.__gl = { vao: 0, buf: 0, bufferData: 0 });
  const P = WebGL2RenderingContext.prototype;
  const w = (n, f) => { const o = P[n]; P[n] = function (...a) { f(a); return o.apply(this, a); }; };
  w('createVertexArray', () => c.vao++); w('deleteVertexArray', () => c.vao--);
  w('linkProgram', () => (c.link = (c.link ?? 0) + 1)); w('createBuffer', () => c.buf++); w('deleteBuffer', () => c.buf--); w('bufferData', () => c.bufferData++);
});
await page.goto('http://localhost:4190/'); await page.waitForSelector('canvas.view');
await page.getByRole('button', { name: /Buka contoh/ }).click(); await page.waitForTimeout(800);
const stat = () => page.evaluate(() => ({ ...window.__gl, app: !!document.querySelector('.app'), lost: document.querySelector('canvas.view')?.getContext('webgl2')?.isContextLost() }));
let fail = false;
const check = (ok, label) => { console.log(ok ? 'LULUS' : 'GAGAL', label); if (!ok) fail = true; };
const canvas = () => page.locator('canvas.view');
const shot = async () => {
  await page.waitForTimeout(400);
  const b = await canvas().boundingBox();
  // Lewati label di pojok; yang dibandingkan hanya gambar scene.
  return (await page.screenshot({ clip: { x: b.x, y: b.y + 40, width: b.width, height: b.height - 45 } })).toString('base64');
};
const dark = async () => {
  const png = await shot();
  return page.evaluate(async (d) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const p = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let k = 0; k < p.length; k += 4) if (p[k] + p[k + 1] + p[k + 2] < 120) n++;
    return n / (p.length / 4);
  }, png);
};
/** Beda rata-rata dua gambar (0-255). Sedikit beda di garis tepi itu wajar; objek yang bergeser tidak. */
const diff = (x, y) => page.evaluate(async ([p, q]) => {
  const px = async (d) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    return g.getImageData(0, 0, c.width, c.height).data;
  };
  const [m, n] = [await px(p), await px(q)]; let t = 0;
  for (let k = 0; k < m.length; k++) t += Math.abs(m[k] - n[k]);
  return t / m.length;
}, [x, y]);
const same = async (x, y, label, max = SAME) => { const d = await diff(x, y); check(d < max, `${label} (beda ${d.toFixed(2)})`); };
const SAME = 2;
await page.waitForTimeout(3200); // tunggu notifikasi "contoh dibuka" hilang
const setView = (v) => page.getByRole('group', { name: 'Tampilan' }).getByText(v).click();
for (const view of ['2D', '3D']) {
  await setView(view);
  await page.keyboard.press('Control+a');
  const before = await shot();
  const a = await stat();
  const box = await canvas().boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height * 0.5;
  await page.mouse.move(cx, cy); await page.mouse.down();
  for (let i = 0; i < 150; i++) await page.mouse.move(cx + 80 * Math.sin(i / 9), cy + 40 * Math.cos(i / 7));
  await page.mouse.move(cx + 60, cy + 30);
  const mid = await shot();
  await page.mouse.up();
  const dropped = await shot();
  const z = await stat();
  console.log(view, 'shader', (z.link ?? 0) - (a.link ?? 0), '| unggahan', z.bufferData - a.bufferData);
  check(z.link - a.link <= 5, `${view}: shader tidak dikompilasi ulang saat menggeser`);
  check(z.bufferData - a.bufferData < 300, `${view}: data tidak diunggah ulang tiap gerakan`);
  const moved = await diff(mid, before);
  check(moved > SAME, `${view}: objek ikut bergerak saat digeser (beda ${moved.toFixed(2)})`);
  await same(mid, dropped, `${view}: posisi saat digeser sama dengan setelah dilepas`);
  await page.keyboard.press('Control+z');
  await same(await shot(), before, `${view}: urungkan mengembalikan posisi awal`);
  if (view === '3D') {
    await page.mouse.move(cx, cy); await page.mouse.down();
    await page.mouse.move(cx, box.y + 4, { steps: 30 });
    await page.mouse.up(); await page.waitForTimeout(200);
    const t = await page.locator('.coord').textContent();
    console.log('  digeser ke langit:', t);
    await page.screenshot({ path: new URL('../screenshots/51-geser-cakrawala.png', import.meta.url).pathname });
    check((await dark()) < 0.2, '3D: digeser ke langit tidak membuat layar gelap');
    await page.keyboard.press('Control+z');
  }
}
// GPU menyerah di tengah geseran, lalu pulih sendiri.
const lose = () => page.evaluate(() => {
  window.__ext = document.querySelector('canvas.view').getContext('webgl2').getExtension('WEBGL_lose_context');
  window.__ext.loseContext();
});
const good = await shot();
await lose(); await page.waitForTimeout(300);
check(await page.locator('.gllost').isVisible(), 'GPU gagal: ada keterangan, bukan layar hitam');
await page.evaluate(() => window.__ext.restoreContext()); await page.waitForTimeout(500);
// Setelah pulih, gambar bisa bergeser sekitar satu piksel; isinya tetap sama.
await same(await shot(), good, 'GPU pulih: gambar kembali', 4);
// GPU tidak pernah pulih: kanvas harus dibuat ulang.
await lose(); await page.waitForTimeout(4000);
check(!(await page.locator('.gllost').isVisible()) && (await dark()) < 0.2, 'GPU tidak pulih: kanvas dibuat ulang');
await page.screenshot({ path: new URL('../screenshots/53-kanvas-baru.png', import.meta.url).pathname });
const real = errs.filter((e) => !/context (was )?lost|Context Lost/i.test(e));
check(real.length === 0, 'tidak ada galat ' + real.slice(0, 3).join(' | '));
await b.close(); server.close(); process.exit(fail ? 1 : 0);

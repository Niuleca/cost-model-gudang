import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { Model } from '../src/model.js';
import { buildRack, buildBlockLane, hitungLevel, daftarAngka, daftarBulat } from '../src/rack.js';
import { tataRak, tataBlok, matriksKotak, arahDalam, susunBaris } from '../src/tata.js';
import { rackReport, buildRackWorkbook } from '../src/excel.js';

const dekat = (a, b, t = 1e-6) => Math.abs(a - b) < t;

test('tinggi level dari tinggi barang (otomatis = palet + barang + clearance + balok)', () => {
  const lv = hitungLevel({ level: 3, tebalPalet: 0.15, tinggiBarang: 1.5, clearance: 0.1, tinggiBalok: 0.12, lantaiDasar: true });
  assert.deepEqual(lv.elevasi, [1.87, 3.74, 5.61]);
  assert.deepEqual(lv.b2b, [1.87, 1.87]);
});

test('beam to beam manual: satu angka dan per level', () => {
  assert.deepEqual(hitungLevel({ level: 3, beamToBeam: '1,8', level1: 2 }).elevasi, [2, 3.8, 5.6]);
  assert.deepEqual(hitungLevel({ level: 4, beamToBeam: '1,7;1,6;1,5', level1: 1.8 }).elevasi, [1.8, 3.5, 5.1, 6.6]);
  assert.deepEqual(daftarAngka('1,7; 1,6 1.5'), [1.7, 1.6, 1.5]);
  assert.deepEqual(daftarBulat('3,8'), [3, 8]);
});

test('jumlah level 0 = sebanyak muat di bawah tinggi maksimum', () => {
  const lv = hitungLevel({ level: 0, tinggiMaks: 10, tebalPalet: 0.15, tinggiBarang: 1.25, clearance: 0.1, tinggiBalok: 0.12 });
  // level di 1,62 · 3,24 · 4,86 · 6,48 · 8,10 (puncak 9,50 ≤ 10); 9,72 + 1,4 > 10
  assert.equal(lv.elevasi.length, 5);
  const top = lv.elevasi[lv.elevasi.length - 1];
  assert.ok(top + 1.4 <= 10);
});

test('rak dengan underpass: level bawah hilang, posisi palet berkurang', () => {
  const p = { bay: 5, level: 4, paletPerBay: 2, lantaiDasar: true, underpass: '3', tinggiUnderpass: 4.2 };
  const r = buildRack(p);
  // level 1,62 dan 3,24 (bawah balok < 4,2) + lantai hilang di bay 3 => 3 tingkat × 2 palet
  assert.equal(r.meta.posisiHilang, 6);
  assert.equal(r.meta.posisiPalet, 5 * 2 * 5 - 6);
  assert.deepEqual(r.meta.bayUnderpass, [3]);
  // tidak ada palet di bay 3 di bawah 4,2 m
  const pitch = 2.79;
  const x0 = 2 * pitch + 0.09;
  for (const f of r.model.faces.values()) {
    if (f.mat !== 'palet-kayu') continue;
    const ps = f.loop.map((i) => r.model.pos(i));
    const cx = ps.reduce((s, q) => s + q.x, 0) / ps.length;
    const z = Math.min(...ps.map((q) => q.z));
    if (cx > x0 && cx < x0 + 2.7) assert.ok(z > 4.2, 'palet di terowongan pada z ' + z);
  }
});

test('rak massal tanpa kolom: baris back-to-back dengan baris tunggal di dinding', () => {
  const area = { x0: 0, y0: 0, x1: 30, y1: 20 };
  const spek = { pitch: 2.79, kedalaman: 1.1, posBay: 10, posBayUp: 4 };
  const h = tataRak(area, spek, { lorong: 3, celah: 0.3, jarakTepi: 0.2, jarakUjung: 1 });
  // tunggal 0,2–1,3 | lorong | b2b 4,3–6,8 | lorong | b2b 9,8–12,3 | lorong | tunggal di dinding 18,7–19,8
  // (b2b di 15,3–17,8 muat, tetapi baris luarnya hanya berjarak 2 m dari dinding sehingga tak terjangkau)
  const vs = [...new Set(h.rak.map((r) => +r.y0.toFixed(2)))];
  assert.deepEqual(vs, [0.2, 4.3, 5.7, 9.8, 11.2, 18.7]);
  const nb = Math.floor((28 - 0.09) / 2.79);
  assert.ok(h.rak.every((r) => r.bay === nb));
  assert.equal(h.total, 6 * nb * 10);
  assert.deepEqual(h.spacer, [0.3, 0.3]);
  assert.ok(h.gangway.every((g) => g >= 3 - 1e-6), 'gangway ' + h.gangway);
  // area 22,5 m: b2b ketiga muat beserta gangway dan baris tunggal di dinding seberang
  const h2 = tataRak({ x0: 0, y0: 0, x1: 30, y1: 22.5 }, spek, { lorong: 3, celah: 0.3, jarakTepi: 0.2, jarakUjung: 1 });
  assert.deepEqual([...new Set(h2.rak.map((r) => +r.y0.toFixed(2)))], [0.2, 4.3, 5.7, 9.8, 11.2, 15.3, 16.7, 21.2]);
  // lorong antar baris tidak pernah kurang dari 3 m
  const rows = [...new Set(h.rak.map((r) => r.y0))].sort((a, b) => a - b);
  for (let i = 1; i < rows.length; i++) {
    const gap = rows[i] - (rows[i - 1] + 1.1);
    assert.ok(gap > 0.29, 'celah ' + gap);
  }
});

test('rak massal: baris tepi menempel dinding, row spacer mengikuti pilar, gangway sesuai standar', () => {
  // pilar 0,575 x 0,45 m tiap 18 m, 9 m dari dinding kiri
  const pilar = [];
  for (let x = 9; x <= 99; x += 18) for (const y of [12.5, 42.5]) pilar.push({ x0: x - 0.2875, x1: x + 0.2875, y0: y - 0.225, y1: y + 0.225, kecil: true });
  const area = { x0: 0.28, x1: 113.64, y0: 0, y1: 64.64 };
  const spek = { pitch: 2.39, kedalaman: 1.1, posBay: 14, posBayUp: 8 };
  const o = { arah: 'Y', lorong: 3.3, celah: 0.3, jarakTepi: 0, jarakUjung: 0, underpassTiap: 13, jarakKolom: 0.1125 };
  const h = tataRak(area, spek, o, pilar);
  assert.equal(h.rows, 36);
  assert.equal(h.diLorong, 0);
  assert.equal(h.total, 36 * (26 * 14 + 8));
  const xs = [...new Set(h.rak.map((r) => +r.x0.toFixed(2)))].sort((a, b) => a - b);
  assert.equal(xs[0], 0.28);
  assert.ok(dekat(xs[xs.length - 1] + 1.1, 113.64, 0.011));
  assert.ok(h.gangway.every((g) => g >= 3.3 - 1e-6));
  assert.deepEqual([...new Set(h.spacer)].sort(), [0.3, 0.8]);
  for (const r of h.rak) for (const k of pilar) assert.ok(r.x1 <= k.x0 - 0.11 || r.x0 >= k.x1 + 0.11 || r.y1 <= k.y0 || r.y0 >= k.y1);
  // terowongan lurus: bay underpass semua baris di posisi yang sama, juga bila baris terpotong pilar
  for (const lorong of [3.3, 3.5]) {
    const t = tataRak(area, spek, { ...o, lorong }, pilar);
    const pos = new Set(t.rak.flatMap((r) => r.underpass.map((b) => (r.y0 + (b - 1) * 2.39).toFixed(2))));
    assert.equal(pos.size, 1, [...pos].join(' '));
  }
});

test('rak massal: tiang dinding membuat baris tepi maju sedikit, bukan bergeser jauh', () => {
  const area = { x0: 0, x1: 40, y0: 0, y1: 48 };
  const tiang = [];
  for (let y = 6; y < 48; y += 6) for (const x of [0, 40]) tiang.push({ x0: x - 0.25, x1: x + 0.25, y0: y - 0.2, y1: y + 0.2, kecil: true });
  const spek = { pitch: 2.39, kedalaman: 1.1, posBay: 14, posBayUp: 8 };
  const o = { arah: 'Y', lorong: 3.3, celah: 0.3, jarakTepi: 0, jarakUjung: 0 };
  const h = tataRak(area, spek, o, tiang);
  const xs = [...new Set(h.rak.map((r) => +r.x0.toFixed(2)))].sort((a, b) => a - b);
  assert.ok(xs[0] >= 0.35 - 1e-6 && xs[0] <= 0.45, 'baris tepi di ' + xs[0]);
  assert.equal(h.total, h.rows * 20 * 14); // tidak ada baris yang terpotong tiang
  assert.ok(h.gangway.every((g) => g >= 3.3 - 1e-6));
  // satu benda kecil di dinding (panel): tetap satu susunan, baris tepi tidak pindah ke tengah
  const p = tataRak(area, spek, o, [{ x0: 0.2, x1: 0.45, y0: 13, y1: 14.2, kecil: true }]);
  assert.ok(Math.min(...p.rak.map((r) => r.x0)) <= 0.81);
});

test('rak massal menyesuaikan kolom: tidak ada rak menabrak kolom (+kelonggaran)', () => {
  const area = { x0: 0, y0: 0, x1: 48, y1: 36 };
  const kolom = [];
  for (let x = 0; x <= 48; x += 12) for (let y = 0; y <= 36; y += 12) kolom.push({ x0: x - 0.3, x1: x + 0.3, y0: y - 0.3, y1: y + 0.3, kecil: true });
  const spek = { pitch: 2.79, kedalaman: 1.1, posBay: 10, posBayUp: 4 };
  for (const modeKolom of ['otomatis', 'celah', 'potong']) {
    for (const arah of ['X', 'Y']) {
      const h = tataRak(area, spek, { modeKolom, arah, jarakKolom: 0.1 }, kolom);
      assert.ok(h.rak.length > 10, `${modeKolom}/${arah}: ada rak`);
      for (const r of h.rak) for (const k of kolom) {
        const kena = r.x0 < k.x1 + 0.1 - 1e-6 && r.x1 > k.x0 - 0.1 + 1e-6 && r.y0 < k.y1 + 0.1 - 1e-6 && r.y1 > k.y0 - 0.1 + 1e-6;
        assert.ok(!kena, `${modeKolom}/${arah}: rak ${JSON.stringify(r)} menabrak kolom`);
      }
      for (const r of h.rak) assert.ok(r.x0 >= -1e-6 && r.x1 <= 48 + 1e-6 && r.y0 >= -1e-6 && r.y1 <= 36 + 1e-6, 'di dalam area');
    }
  }
  const tanpa = tataRak(area, spek, {}, []).total;
  const dengan = tataRak(area, spek, {}, kolom).total;
  assert.ok(dengan < tanpa && dengan > tanpa * 0.85, `kolom mengurangi sedikit: ${dengan} dari ${tanpa}`);
});

test('mode kolom di celah back-to-back meletakkan kolom di antara dua baris', () => {
  const area = { x0: 0, y0: 0, x1: 30, y1: 20 };
  const kolom = [{ x0: 14.7, x1: 15.3, y0: 9.7, y1: 10.3, kecil: true }];
  const h = tataRak(area, { pitch: 2.79, kedalaman: 1.1, posBay: 10, posBayUp: 4 }, { modeKolom: 'celah', tepiTunggal: false }, kolom);
  const sekitar = h.rak.filter((r) => r.x0 < 15 && r.x1 > 15);
  const atas = sekitar.find((r) => r.y0 >= 10.3 && r.y0 < 10.6);
  const bawah = sekitar.find((r) => r.y1 <= 9.7 && r.y1 > 9.4);
  assert.ok(atas && bawah, 'baris di kedua sisi kolom, tidak terpotong: ' + JSON.stringify(sekitar.map((r) => [r.y0, r.y1])));
});

test('gang potong dan underpass tiap N bay', () => {
  const area = { x0: 0, y0: 0, x1: 40, y1: 10 };
  const spek = { pitch: 2.79, kedalaman: 1.1, posBay: 10, posBayUp: 4 };
  const h = tataRak(area, spek, { gangTiap: 5, lebarGang: 3, jarakUjung: 0 });
  const satuBaris = h.rak.filter((r) => Math.abs(r.y0 - h.rak[0].y0) < 1e-6).sort((a, b) => a.x0 - b.x0);
  assert.ok(satuBaris.length >= 2);
  assert.equal(satuBaris[0].bay, 5);
  assert.ok(dekat(satuBaris[1].x0 - satuBaris[0].x1, 3, 1e-6), 'gang 3 m');
  const u = tataRak(area, spek, { underpassTiap: 4, jarakUjung: 0 });
  const r0 = u.rak[0];
  assert.deepEqual(r0.underpass, [5, 10]);
  assert.equal(r0.posisi, r0.bay * 10 - 2 * 6);
});

test('blok tumpuk: lajur terhalang kolom dipendekkan dari sisi lorong', () => {
  const area = { x0: 0, y0: 0, x1: 20, y1: 15 };
  const spek = { paletL: 1, paletP: 1.2, celahSamping: 0.1, celahDepan: 0.05, dalam: 5, tingkat: 3 };
  const h0 = tataBlok(area, spek, { lorong: 3.5 });
  assert.ok(h0.lajur.every((l) => l.dalam === 5));
  const kolom = [{ x0: 9.7, x1: 10.3, y0: 2.7, y1: 3.3, kecil: true }];
  // area sempit: kolom tidak bisa dihindari dengan menggeser baris
  const h = tataBlok({ x0: 0, y0: 0, x1: 20, y1: 7 }, spek, { lorong: 3.5, jarakKolom: 0.1 }, kolom);
  assert.ok(h.lajur.some((l) => l.dalam < 5 && l.dalam > 0), 'ada lajur dipendekkan');
  for (const l of h.lajur) {
    const k = kolom[0];
    assert.ok(!(l.x0 < k.x1 + 0.1 && l.x1 > k.x0 - 0.1 && l.y0 < k.y1 + 0.1 && l.y1 > k.y0 - 0.1), 'lajur tidak menabrak kolom');
  }
  assert.equal(h.total, h.lajur.reduce((s, l) => s + l.dalam * 3, 0));
});

test('matriks penempatan: rotasi murni, mengisi persegi yang dituju', () => {
  const cek = (r, ey, lx, ly) => {
    const M = new Matrix4().fromArray(matriksKotak(r, ey));
    assert.ok(dekat(M.determinant(), 1), 'tanpa cermin');
    const ps = [[0, 0], [lx, 0], [0, ly], [lx, ly]].map(([x, y]) => new Vector3(x, y, 0).applyMatrix4(M));
    const xs = ps.map((p) => p.x);
    const ys = ps.map((p) => p.y);
    assert.ok(dekat(Math.min(...xs), r.x0) && dekat(Math.max(...xs), r.x1) && dekat(Math.min(...ys), r.y0) && dekat(Math.max(...ys), r.y1), JSON.stringify(ps));
  };
  cek({ x0: 2, x1: 10, y0: 1, y1: 2.1 }, { x: 0, y: 1 }, 8, 1.1);
  cek({ x0: 2, x1: 3.1, y0: 1, y1: 9 }, { x: 1, y: 0 }, 8, 1.1);
  for (const hadap of [1, -1]) for (const arah of ['X', 'Y']) {
    const r = arah === 'X' ? { x0: 0, x1: 1, y0: 0, y1: 6 } : { x0: 0, x1: 6, y0: 0, y1: 1 };
    cek(r, arahDalam(arah, hadap), 1, 6);
  }
});

test('Excel: underpass & blok tumpuk ikut terhitung', async () => {
  const ExcelJS = (await import('exceljs')).default;
  const root = new Model();
  const a = buildRack({ bay: 5, level: 4, paletPerBay: 2, underpass: '3' });
  root.addInstance(root.addDefinition(a.nama, 'component', a.model, a.meta), new Matrix4());
  const b = buildBlockLane({ dalam: 4, tingkat: 3 });
  const db = root.addDefinition(b.nama, 'component', b.model, b.meta);
  for (let i = 0; i < 6; i++) root.addInstance(db, new Matrix4().makeTranslation(20 + i * 1.1, 0, 0));
  const rep = rackReport(root);
  assert.equal(rep.totals.posisiPalet, 44);
  assert.equal(rep.totals.lajur, 6);
  assert.equal(rep.totals.posisiBlok, 72);
  const { data } = await buildRackWorkbook(root, { judul: 'uji' });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  assert.ok(wb.getWorksheet('Blok Tumpuk'));
  const vals = [];
  wb.getWorksheet('Ringkasan').eachRow((row) => vals.push([row.getCell(2).value, row.getCell(3).value]));
  assert.equal(vals.find(([l]) => l === 'Total posisi palet (rak + blok)')[1].result, 116);
  const d = wb.getWorksheet('Daftar Rak');
  assert.equal(d.getRow(4).getCell(16).value, 6); // posisi hilang
});

test('susunBaris: tidak melewati batas area', () => {
  const rows = susunBaris({ v0: 0, v1: 7, d: 1.1, celah: 0.3, lorong: 3, konfig: 'b2b', tepiTunggal: true });
  for (const r of rows) assert.ok(r.v >= 0 && r.v + r.d <= 7 + 1e-9);
});

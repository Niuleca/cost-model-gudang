import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import ExcelJS from 'exceljs';
import { Model } from '../src/model.js';
import { buildRack } from '../src/rack.js';
import { tataRak, matriksKotak } from '../src/tata.js';
import { garisUnderpass } from '../src/gambarpeta.js';
import { dataMapping, buildMappingWorkbook, daftarRencana, isiBulan, huruf } from '../src/mapping.js';

const PALET = { panjangBay: 2.3, kedalaman: 1.1, paletPerBay: 2, tebalPalet: 0.165, tinggiBarang: 1.085, level: 6, jenisMuatan: 'polos' };
const lantai = (R, x0, y0, x1, y1) => R.addFace([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => R.addVertex(new Vector3(x, y, 0))));

function isiArea(R, area, opsi, kel) {
  const h = tataRak(area, { pitch: 2.39, kedalaman: 1.1, posBay: 14, posBayUp: 8 }, { lorong: 3.3, celah: 0.3, jarakTepi: 0.2, jarakUjung: 0, ...opsi }, opsi.halangan || []);
  const defs = new Map();
  for (const x of h.rak) {
    const k = x.bay + '|' + x.underpass;
    if (!defs.has(k)) {
      const b = buildRack({ ...PALET, bay: x.bay, underpass: x.underpass.join(';') });
      defs.set(k, R.addDefinition(b.nama, 'component', b.model, b.meta));
    }
    const id = R.addInstance(defs.get(k), new Matrix4().fromArray(matriksKotak(x, opsi.arah === 'Y' ? { x: 1, y: 0 } : { x: 0, y: 1 })));
    R.instances.get(id).kel = kel;
  }
  return h;
}

test('rencana per bulan: berbagai cara menulis angka', () => {
  assert.deepEqual(daftarRencana('3000;3000;2000'), [3000, 3000, 2000]);
  assert.deepEqual(daftarRencana('3.000; 3.000; 2.500'), [3000, 3000, 2500]);
  assert.deepEqual(daftarRencana('3000,3000,2000'), [3000, 3000, 2000]);
  assert.deepEqual(daftarRencana('12.500'), [12500]);
  assert.deepEqual(daftarRencana('3,000;3,000'), [3000, 3000]);
  assert.deepEqual(daftarRencana('1250,5;900'), [1250.5, 900]);
  assert.deepEqual(daftarRencana(''), []);
});

test('ruang dibagi ke bulan dari kiri; yang tidak terpakai = Sisa', () => {
  const b = ['Mar', 'Apr', 'Mei'];
  // kapasitas 5 × 100, rencana 150 + 100: dua baris paling kiri kosong, sisanya dipakai berurutan
  assert.deepEqual(isiBulan([100, 100, 100, 100, 100], [150, 100, 0], b), ['Sisa', 'Sisa', 'Mar', 'Mar', 'Apr']);
  assert.deepEqual(isiBulan([100, 100], [0, 0, 0], b), ['Sisa', 'Sisa']);
  // rencana melebihi kapasitas: tidak ada sisa
  assert.deepEqual(isiBulan([100, 100], [500, 100, 100], b), ['Mar', 'Mar']);
});

test('peta: dua grup rak menjadi dua area, baris, gangway, spacer, dan underpass terbaca', () => {
  const R = new Model();
  lantai(R, 0, 0, 40, 50);
  lantai(R, 40, 0, 90, 50);
  const a = isiArea(R, { x0: 0, x1: 40, y0: 5, y1: 45 }, { arah: 'Y', underpassTiap: 7 }, 101);
  const b = isiArea(R, { x0: 40, x1: 90, y0: 5, y1: 45 }, { arah: 'Y', gangTiap: 7, lebarGang: 3.5 }, 102);
  const d = dataMapping(R);
  assert.equal(d.cara, 'grup');
  assert.equal(d.area.length, 2);
  assert.equal(d.area[0].pp, a.total);
  assert.equal(d.area[1].pp, b.total);
  assert.equal(d.area[0].baris, a.rows);
  assert.deepEqual([d.area[0].p, d.area[0].l], [50, 40]);
  assert.deepEqual([d.area[1].p, d.area[1].l], [50, 50]);
  assert.ok(d.area[0].gangway.every((g, i) => Math.abs(g - a.gangway[i]) < 0.002), d.area[0].gangway + ' vs ' + a.gangway);
  assert.equal(d.area[0].kolom.filter((k) => k.bay).length, a.rows);
  // bay di atas lorong = tipe tersendiri: 2 palet × 4 level, segaris di semua baris
  const up = d.area[0].tipe.find((t) => t.up);
  assert.deepEqual([up.palet, up.level], [2, 4]);
  const grs = new Set(d.area[0].kolom.filter((k) => k.bay).map((k) => k.bay.indexOf(up.key)));
  assert.equal(grs.size, 1);
  // gang potong = satu garis kosong di semua baris
  const kosong = [...Array(d.area[1].garis).keys()].filter((i) => d.area[1].kolom.every((k) => !k.bay || !k.bay[i]));
  assert.equal(kosong.length, 1);
  const satu = dataMapping(R, 'satu');
  assert.equal(satu.area.length, 1);
  assert.equal(satu.area[0].pp, a.total + b.total);
  // jumlah sel peta = jumlah bay
  assert.equal(satu.area[0].kolom.flatMap((k) => k.bay || []).filter(Boolean).length, satu.area[0].jumlahBay);
});

test('peta baris sejajar X diputar 90 derajat, bukan dicermin', () => {
  const R = new Model();
  lantai(R, 0, 0, 40, 20);
  isiArea(R, { x0: 0, x1: 40, y0: 0, y1: 20 }, { arah: 'X' }, 7);
  // satu rak pendek tambahan di pojok kanan atas denah
  const s = buildRack({ ...PALET, bay: 1, level: 2 });
  R.addInstance(R.addDefinition('pendek', 'component', s.model, s.meta), new Matrix4().makeTranslation(41, 25, 0));
  const a = dataMapping(R, 'satu').area[0];
  assert.equal(a.arah, 'X');
  // y paling besar = kolom paling kiri, x paling besar = garis paling atas
  const pendek = a.kolom[0].bay;
  assert.equal(pendek[0].split('|')[1], '3');
  assert.equal(pendek.filter(Boolean).length, 1);
});

test('Excel mapping: rumus, hasil tersimpan, warna, pilihan bulan, dan ringkasan', async () => {
  const R = new Model();
  lantai(R, 0, 0, 40, 50);
  lantai(R, 40, 0, 90, 50);
  isiArea(R, { x0: 0, x1: 40, y0: 5, y1: 45 }, { arah: 'Y', underpassTiap: 7 }, 101);
  isiArea(R, { x0: 40, x1: 90, y0: 5, y1: 45 }, { arah: 'Y', gangTiap: 7 }, 102);
  const d = dataMapping(R);
  const { data, lembar } = await buildMappingWorkbook(d, { judul: 'Uji', cbm: 1.3, bulanAwal: 2, dock: 5, tinggiTepi: 12, tinggiTengah: 15, kop: { customer: 'Contoh' }, area: [{ nama: 'A/B: utara', rencana: [500, 700], target: 1500 }, { nama: 'Selatan', rencana: [], target: 0 }] });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['Ringkasan', 'Mapping A B utara', 'Mapping Selatan']);
  const w = wb.getWorksheet('Mapping A B utara');
  assert.equal(w.getCell('C7').value.result, d.area[0].pp);
  assert.ok(Math.abs(w.getCell('C8').value.result - d.area[0].pp * 1.3) < 1e-6);
  assert.equal(w.getCell('C6').value.result, 40 * 55);
  assert.equal(w.getCell('E12').value, 'Mar');
  assert.equal(lembar[0].rencana, 1200);
  // sel peta memakai rumus ke tabel tipe bay
  assert.match(w.getCell(huruf(12) + '3').value.formula, /^\$J\$\d+$/);
  const kode = [...Array(d.area[0].kolom.length).keys()].map((i) => w.getCell(huruf(12 + i) + (3 + d.area[0].garis - 1 + 5)).value?.result).filter(Boolean);
  assert.equal(kode.length, d.area[0].baris);
  assert.ok(kode.includes('Mar') && kode.includes('Apr') && kode.includes('Sisa'));
  assert.ok(w.conditionalFormattings.length >= 3);
});

test('Excel mapping: satu rak saja, 12 bulan, dan rak tanpa lantai tetap bisa', async () => {
  const R = new Model();
  const s = buildRack({ ...PALET, bay: 3, underpass: '2' });
  R.addInstance(R.addDefinition('satu', 'component', s.model, s.meta), new Matrix4());
  const d = dataMapping(R);
  assert.equal(d.area.length, 1);
  assert.equal(d.area[0].adaLantai, false);
  const { data, lembar } = await buildMappingWorkbook(d, { judul: 'Satu', cbm: 0, bulanAwal: 11, kop: {}, area: [{ nama: '', rencana: Array(12).fill(5), target: 0 }] });
  assert.equal(lembar[0].pp, s.meta.posisiPalet);
  assert.ok(Math.abs(lembar[0].cbmPP - 1.3) < 1e-9);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['Mapping Area 1']);
  assert.equal(wb.worksheets[0].getCell('E12').value, 'Des');
  assert.equal(wb.worksheets[0].getCell('P12').value, 'Nov');
  assert.equal(dataMapping(new Model()).area.length, 0);
});

test('gambar denah dan peta angka memakai data yang sama: letak, warna, nomor bay, underpass', async () => {
  const R = new Model();
  lantai(R, 0, 0, 40, 50);
  isiArea(R, { x0: 0, x1: 40, y0: 5, y1: 45 }, { arah: 'Y', underpassTiap: 7, celah: 0.8 }, 101);
  const a = dataMapping(R).area[0];
  const kol = a.kolom.filter((k) => k.bay);
  assert.equal(a.posisi.length, kol.length);
  // tiap bay di gambar jatuh di sel peta yang sama (baris ke-i, garis dengan letak c)
  a.posisi.forEach((p, i) => {
    assert.equal(p.bay.length, kol[i].bay.filter(Boolean).length);
    for (const b of p.bay) {
      const j = a.garisC.findIndex((c) => c !== null && Math.abs(c - b.c) < a.pitch * 0.4);
      assert.equal(kol[i].bay[j], b.key);
    }
  });
  // makin tinggi makin gelap; underpass berwarna lain
  assert.equal(new Set(a.tipe.map((t) => t.warna)).size, a.tipe.length);
  const up = garisUnderpass(a);
  assert.equal(up.length, 1);
  const j = a.garisC.findIndex((c) => c !== null && Math.abs(c - up[0].c) < 0.1);
  // row spacer 0,8 m = celah tipis, bukan gangway
  assert.ok(a.kolom.some((k) => k.celah === 0.8));
  assert.ok(a.kolom.filter((k) => k.lorong).every((k) => k.lorong > 1.5));
  const { data } = await buildMappingWorkbook({ area: [a], blok: 0 }, { judul: 'Uji', cbm: 1.3, kop: {}, area: [{ nama: 'A', rencana: [], target: 0 }] });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const w = wb.worksheets[0];
  const n = a.garisC.filter((c) => c !== null).length;
  assert.equal(w.getCell('K3').value, n); // paling belakang
  assert.equal(w.getCell('K' + (2 + a.garis)).value, 1); // paling depan
  assert.match(w.getCell('L1').value, /BELAKANG/);
  assert.match(w.getCell('L' + (3 + a.garis)).value, /DEPAN/);
  const kanan = huruf(12 + Math.max(a.kolom.length, 21));
  assert.match(w.getCell(kanan + (3 + j)).value, /UNDERPASS/);
  assert.equal(w.getCell('L3').fill.fgColor.argb, a.tipe.find((t) => t.key === a.kolom[0].bay[0]).warna);
});

test('bay underpass lebih lebar (3,5 m, 3 palet): nomor bay tetap urut, tanpa garis kosong, letak sesuai denah', () => {
  const R = new Model();
  lantai(R, 0, 0, 30, 60);
  const T = 0.09;
  const def = (o) => { const b = buildRack({ ...PALET, ...o }); return [R.addDefinition(b.nama, 'component', b.model, b.meta), b.meta]; };
  const biasa = def({ bay: 5 });
  const lebar = def({ bay: 1, panjangBay: 3.5, paletPerBay: 3, underpass: '1', tinggiUnderpass: 4.2 });
  const penuh = def({ bay: 1, panjangBay: 3.5, paletPerBay: 3 });
  let pp = 0;
  [2, 6.5, 11].forEach((x, i) => {
    let y = 3;
    for (const [d, meta] of [biasa, i ? lebar : penuh, biasa]) {
      R.addInstance(d, new Matrix4().makeTranslation(x + 1.1, y, 0).multiply(new Matrix4().makeRotationZ(Math.PI / 2)));
      y += meta.panjangTotal - T; // tiang di sambungan dipakai bersama
      pp += meta.posisiPalet;
    }
  });
  const a = dataMapping(R).area[0];
  assert.equal(a.baris, 3);
  assert.equal(a.garis, 11);
  assert.ok(a.garisC.every((c) => c !== null));
  assert.equal(a.pp, pp);
  const kol = a.kolom.filter((k) => k.bay);
  assert.ok(kol.every((k) => k.bay.every(Boolean)));
  assert.deepEqual(kol.map((k) => k.bay[5].split('|')[0]), ['3', '3', '3']);
  a.posisi.forEach((p, i) => p.bay.forEach((b) => assert.equal(kol[i].bay[a.garisC.findIndex((c) => Math.abs(c - b.c) < 0.01)], b.key)));
  const up = garisUnderpass(a);
  assert.equal(up.length, 1);
  assert.ok(Math.abs(up[0].pitch - 3.59) < 1e-9);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { Model } from '../src/model.js';
import { KATALOG, KATEGORI, buildBarang } from '../src/katalog.js';
import { buildRack } from '../src/rack.js';
import { daftarBarang, totalRab, kebutuhan } from '../src/rab.js';

const ukuran = (m) => {
  const b = m.bounds();
  return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
};

test('semua barang pustaka bisa dibuat dan berkategori', () => {
  assert.equal(new Set(KATALOG.map((i) => i.id)).size, KATALOG.length);
  for (const it of KATALOG) {
    assert.ok(KATEGORI.includes(it.kat), it.id);
    if (it.rak) continue;
    const r = buildBarang(it.id);
    assert.ok(r.model.faces.size > 0, it.id);
  }
});

test('ukuran skala 1:1', () => {
  for (const [id, p] of [['forklift-cb', 3.6], ['kontainer-20', 6.058], ['kontainer-40', 12.192], ['cdd', 6.9], ['meja-kerja', 1.2]]) {
    assert.ok(Math.abs(ukuran(buildBarang(id).model)[0] - p) < 0.03, id);
  }
  assert.ok(Math.abs(ukuran(buildBarang('meja-kerja', { ukuran: [1.6, 0.8, 0.75] }).model)[0] - 1.6) < 1e-6);
  assert.ok(Math.abs(buildBarang('cctv', { pasang: 6 }).model.bounds().min.z - 6) < 0.02);
});

test('tinggi tiap level rak berbeda dan ukuran barang sendiri', () => {
  const r = buildRack({ bay: 1, level: 4, level1: 1.6, beamToBeam: '1.8;2;1.5' });
  assert.deepEqual(r.meta.elevasi, [1.6, 3.4, 5.4, 6.9]);
  const tanpa = buildRack({ bay: 1, level: 3, tampilkanPalet: false });
  const dengan = buildRack({ bay: 1, level: 3, barangL: 0.8, barangP: 0.9 });
  assert.ok(dengan.model.faces.size > tanpa.model.faces.size);
  assert.equal(dengan.meta.posisiPalet, tanpa.meta.posisiPalet);
});

test('RAB per kategori, listrik, dan kebutuhan', () => {
  const m = new Model();
  const tambah = (id, n, harga) => {
    const b = buildBarang(id);
    const def = m.addDefinition(b.nama, 'component', b.model, { ...b.meta, harga });
    for (let i = 0; i < n; i++) m.addInstance(def, new Matrix4().makeTranslation(i, 0, 0));
  };
  tambah('cctv', 2, 500000);
  tambah('hand-pallet', 3, 3000000);
  tambah('cdd', 1, 9);
  const rows = daftarBarang(m);
  assert.deepEqual(rows.map((r) => r.kategori), ['Material Handling', 'Kendaraan & Kontainer', 'IT & Keamanan']);
  assert.equal(totalRab(rows), 10000000); // kendaraan bawaan tidak masuk RAB
  const k = kebutuhan(m, 1000);
  assert.equal(k.item[0].perlu, 3);
  assert.equal(k.item[1].ada, 2);
  assert.ok(Math.abs(k.listrik.kwTerpasang - 0.024) < 1e-9);
});

test('bentuk muatan tidak mengubah hitungan palet; polos paling ringan; muatan tetap di dalam rak', () => {
  const dasar = { bay: 2, level: 3 };
  const polos = buildRack({ ...dasar, jenisMuatan: 'polos' });
  for (const jenisMuatan of ['campur', 'kardus', 'strap', 'wrap']) {
    const r = buildRack({ ...dasar, jenisMuatan });
    assert.equal(r.meta.posisiPalet, polos.meta.posisiPalet);
    assert.ok(r.model.faces.size > polos.model.faces.size);
    const b = r.model.bounds();
    assert.ok(b.min.x >= -1e-6 && b.max.x <= r.meta.panjangTotal + 1e-6 && b.min.z >= -1e-6);
  }
  for (const id of ['palet', 'muatan-kardus', 'muatan-strap', 'muatan-wrap']) {
    const b = buildBarang(id).model.bounds();
    assert.ok(Math.abs(b.max.x - b.min.x - 1.2) < 0.03, id);
    assert.ok(Math.abs(b.min.z) < 1e-6, id);
  }
});

test('pilar H-beam & kotak mengikuti ukuran yang diatur', () => {
  for (const id of ['pilar-hbeam', 'pilar-kotak']) {
    const b = buildBarang(id, { ukuran: [0.5, 0.25, 9] }).model.bounds();
    assert.ok(Math.abs(b.max.x - b.min.x - 0.5) < 1e-6 && Math.abs(b.max.y - b.min.y - 0.25) < 1e-6 && Math.abs(b.max.z - b.min.z - 9) < 1e-6, id);
  }
});

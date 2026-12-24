import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTulisan, ukuranTulisan, hurufTidakAda } from '../src/tulisan.js';
import { Matrix4 } from 'three';
import { Model } from '../src/model.js';
import { daftarBarang } from '../src/rab.js';

test('tinggi huruf besar sama dengan yang diisi, lebar sesuai perkiraan dialog', () => {
  for (const tinggi of [0.1, 1, 4.5]) {
    const { model } = buildTulisan({ teks: 'HEH', tinggi }), b = model.bounds(), u = ukuranTulisan({ teks: 'HEH', tinggi });
    assert.ok(Math.abs(b.max.y - b.min.y - tinggi) < tinggi * 0.002, `${b.max.y - b.min.y}`);
    assert.ok(b.max.x - b.min.x <= u.lebar && b.max.x - b.min.x > u.lebar * 0.85);
    assert.ok(b.max.z - b.min.z < 1e-9 && b.min.z > 0 && b.min.z < 0.02);
  }
});

test('lubang huruf (O, 8, A) benar-benar berlubang dan muka menghadap ke atas', () => {
  const { model } = buildTulisan({ teks: 'O8A', tinggi: 1 }), f = [...model.faces.values()];
  assert.deepEqual(f.map((x) => x.holes.length), [1, 2, 1]);
  for (const x of f) assert.ok(model.faceNormal(x).z > 0.99);
  const luas = f.reduce((s, x) => s + model.faceArea(x.id), 0);
  assert.ok(luas > 0.3 && luas < 1.6, String(luas));
});

test('huruf bertebal tertutup rapat dan berdiri menghadap depan', () => {
  const { model, meta } = buildTulisan({ teks: 'PP', tinggi: 2, tebal: 0.3, posisi: 'berdiri' }), b = model.bounds();
  assert.ok(Math.abs(b.max.z - 2) < 0.01 && Math.abs(b.min.z) < 0.01);
  assert.ok(Math.abs(b.max.y - b.min.y - 0.3) < 1e-9);
  assert.equal(meta.posisi, 'berdiri');
  const pakai = new Map();
  for (const f of model.faces.values()) for (const l of [f.loop, ...f.holes]) l.forEach((v, i) => { const w = l[(i + 1) % l.length], k = Math.min(v, w) + '-' + Math.max(v, w); pakai.set(k, (pakai.get(k) || 0) + (v < w ? 1 : -1)); });
  assert.ok([...pakai.values()].every((n) => n === 0), 'setiap garis dipakai dua bidang berlawanan arah');
  assert.ok([...model.faces.values()].filter((f) => model.faceNormal(f).y < -0.99).length === 2);
});

test('beberapa baris, rata, simbol, huruf asing, kosong', () => {
  const t = 'AREA 8.160 m²\n12.670 PP × 1,3 = 16.471 CBM';
  assert.deepEqual(hurufTidakAda(t), []);
  assert.deepEqual(hurufTidakAda('A😀'), ['😀']);
  const kiri = buildTulisan({ teks: 'I\nIIII', rata: 'kiri' }).model.bounds(), u = ukuranTulisan({ teks: t, tinggi: 3 });
  assert.equal(u.baris, 2);
  assert.ok(Math.abs(kiri.min.y + kiri.max.y) < 0.01);
  assert.ok(buildTulisan({ teks: 'A😀' }).model.faces.size >= 2);
  assert.throws(() => buildTulisan({ teks: ' \n ' }), /kosong/);
});

test('tulisan tidak masuk RAB dan utuh setelah disimpan', () => {
  const r = new Model(), t = buildTulisan({ teks: 'GATE 1' });
  r.addInstance(r.addDefinition(t.nama, 'component', t.model, t.meta), new Matrix4());
  assert.equal(daftarBarang(r).length, 0);
  assert.equal([...r.defs.values()][0].model.faces.size, t.model.faces.size);
});

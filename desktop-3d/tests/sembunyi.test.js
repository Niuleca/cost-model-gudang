import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { Model } from '../src/model.js';
import { namaBersama, daftarTersembunyi } from '../src/sembunyi.js';
import { buildRack, buildBlockLane, isiPalet } from '../src/rack.js';
import { buildBarang } from '../src/katalog.js';
import { kebutuhanPalet } from '../src/rab.js';

const kotakMat = (model, cocok) => {
  const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
  for (const f of model.faces.values()) if (cocok(f.mat)) for (const v of f.loop) { const p = model.pos(v); ['x', 'y', 'z'].forEach((k, i) => { a[i] = Math.min(a[i], p[k]); b[i] = Math.max(b[i], p[k]); }); }
  return b.map((v, i) => v - a[i]);
};
const dekat = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);

test('nama bersama tidak memotong kata', () => {
  assert.equal(namaBersama(['Rangka atap: rafter', 'Rangka atap: gording']), 'Rangka atap');
  assert.equal(namaBersama(['Rak 28', 'Rak 28']), 'Rak 28');
  assert.equal(namaBersama(['Meja kerja', 'Meja kantor']), 'Meja');
  assert.equal(namaBersama(['Forklift', 'Meja']), 'Forklift dan lainnya');
});

test('daftar tersembunyi: satu baris per grup dan per jenis', () => {
  const R = new Model();
  const def = (n) => R.addDefinition(n, 'component', new Model(), {});
  const [a, b, c] = [def('Rangka atap: rafter'), def('Rangka atap: gording'), def('Truk')];
  const id = [a, a, b, c, c, c].map((d) => R.addInstance(d, new Matrix4()));
  for (const i of id.slice(0, 3)) R.instances.get(i).kel = 99;
  for (const i of id.slice(0, 5)) R.instances.get(i).hidden = true;
  assert.deepEqual(daftarTersembunyi(R).map((x) => [x.nama, x.ids.length]), [['Rangka atap', 3], ['Truk', 2]]);
});

test('barang di rak seluas palet: 1,0 x 1,2 x 1,085 m = 1,30 CBM', () => {
  const p = { bay: 1, paletPerBay: 1, panjangBay: 2.3, level: 1, lantaiDasar: false, paletL: 1, paletP: 1.2, tebalPalet: 0.165, tinggiBarang: 1.085, jenisMuatan: 'polos', jenisPalet: 'plastik' };
  const { model, meta } = buildRack(p);
  const [l, d, t] = kotakMat(model, (m) => m === 'muatan');
  dekat(l, 1); dekat(d, 1.2); dekat(t, 1.085);
  dekat(l * d * t, 1.302, 1e-6);
  const palet = kotakMat(model, (m) => m === 'palet-plastik');
  dekat(palet[2], 0.165);
  assert.ok(![...model.faces.values()].some((f) => f.mat === 'palet-kayu'));
  dekat(isiPalet(meta).cbm, 1.302); dekat(isiPalet(meta).total, 1.25);
});

test('blok tumpuk: barang seluas palet dan jenis palet terbawa', () => {
  const { model, meta } = buildBlockLane({ dalam: 1, tingkat: 1, paletL: 1, paletP: 1.2, tebalPalet: 0.165, tinggiBarang: 1.085, jenisMuatan: 'polos', jenisPalet: 'plastik' });
  const [l, d, t] = kotakMat(model, (m) => m === 'muatan');
  dekat(l, 1); dekat(d, 1.2); dekat(t, 1.085, 0.005);
  assert.equal(meta.jenisPalet, 'plastik');
});

test('palet + muatan pustaka: tinggi total tepat, palet plastik 16,5 cm', () => {
  for (const id of ['muatan-kardus', 'muatan-strap', 'muatan-wrap']) {
    const { model, meta } = buildBarang(id, { ukuran: [1.2, 1, 1.25], jenisPalet: 'plastik' });
    const semua = kotakMat(model, () => true), palet = kotakMat(model, (m) => m === 'palet-plastik');
    dekat(semua[2], 1.25, 0.006); // strap menonjol beberapa mm
    dekat(palet[0], 1.2, 1e-6); dekat(palet[2], 0.165, 1e-6);
    assert.equal(meta.jenisPalet, 'plastik');
  }
  assert.equal(buildBarang('muatan-wrap').meta.jenisPalet, 'kayu');
});

test('RAB palet dipisah menurut jenis dan ukuran', () => {
  const R = new Model();
  const pasang = (jenisPalet, tebalPalet) => { const r = buildRack({ bay: 2, level: 1, jenisPalet, tebalPalet, tampilkanPalet: false }); return R.addInstance(R.addDefinition(r.nama, 'component', r.model, r.meta), new Matrix4()); };
  pasang('plastik', 0.165); pasang('plastik', 0.165); pasang('kayu', 0.15);
  assert.deepEqual(kebutuhanPalet(R).map((x) => [x.jenis, x.ukuran, x.qty]), [['plastik', '1.200×1.000×165 mm', 16], ['kayu', '1.200×1.000×150 mm', 8]]);
});

test('truk & kontainer: kepala putih, boks #AA2D2A', () => {
  for (const id of ['l300', 'cde', 'cdd', 'fuso', 'tronton', 'wingbox', 'trailer-20', 'trailer-40', 'kontainer-20', 'kontainer-40']) {
    const { model } = buildBarang(id);
    const luas = new Map();
    for (const [fid, f] of model.faces) luas.set(f.mat, (luas.get(f.mat) || 0) + model.faceArea(fid));
    const urut = [...luas].sort((a, b) => b[1] - a[1]);
    assert.equal(urut[0][0], '#AA2D2A', id);
    if (!id.startsWith('kontainer')) assert.ok(luas.get('#f1f2ee') > 2, id + ' kepala putih');
    for (const m of ['#1f5fa8', '#c8362e', '#f2b51d', '#e5641c', '#2f9e6e']) assert.ok(!luas.has(m), id + ' ' + m);
  }
});

test('kepala trailer sama persis dengan kepala truk wingbox', () => {
  const muka = (id, u) => {
    const { model } = buildBarang(id, { ukuran: u });
    const b = model.bounds();
    const out = [];
    for (const f of model.faces.values()) {
      const pts = f.loop.map((v) => model.pos(v));
      if (!['#9fc6dc', '#f1f2ee', '#cfe4f5', '#24262a'].includes(f.mat) || pts.some((p) => p.x < b.max.x - 2.4 || p.z < 1.1)) continue; // kabin tanpa roda
      out.push(f.mat + ' ' + pts.map((p) => [b.max.x - p.x, p.y, p.z].map((v) => (Math.round(v * 200) / 200 + 0).toFixed(3)).join(',')).sort().join(' '));
    }
    return out.sort();
  };
  const w = muka('wingbox', [12, 2.5, 4]);
  assert.ok(w.length > 60);
  assert.deepEqual(muka('trailer-40', [15, 2.5, 3.95]), w);
  assert.deepEqual(muka('trailer-20', [11, 2.5, 3.95]), w);
});

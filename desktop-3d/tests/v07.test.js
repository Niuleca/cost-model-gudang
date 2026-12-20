import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Box3 } from 'three';
import { Model } from '../src/model.js';
import { buildPerson, buildLamp, PERAN } from '../src/people.js';
import { parseAsset, assetToModel, inspectAsset } from '../src/importer.js';

function bbox(m) {
  const b = new Box3();
  for (const v of m.verts.values()) b.expandByPoint(v.p);
  return b;
}

test('addPolysFast: titik dilas, garis halus antar bidang hampir sejajar, tersimpan', () => {
  const m = new Model();
  const P = (x, y, z) => new Vector3(x, y, z);
  // dua bidang dengan sudut kecil (≈ 6°) dan satu tegak lurus
  m.addPolysFast([
    { pts: [P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)] },
    { pts: [P(1, 0, 0), P(2, 0, 0.1), P(2, 1, 0.1), P(1, 1, 0)] },
    { pts: [P(0, 0, 0), P(0, 1, 0), P(0, 1, 1), P(0, 0, 1)] },
  ], 25);
  assert.equal(m.verts.size, 8);
  assert.equal(m.faces.size, 3);
  const soft = [...m.edges.values()].filter((e) => e.soft);
  assert.equal(soft.length, 1);
  const m2 = new Model();
  m2.fromJSON(JSON.parse(JSON.stringify(m.toJSON())));
  assert.equal([...m2.edges.values()].filter((e) => e.soft).length, 1);
  // tegaskan lagi, lalu balik bidang
  m2.setSoft([...m2.edges.keys()], false);
  assert.equal([...m2.edges.values()].filter((e) => e.soft).length, 0);
  const f = [...m2.faces.values()][0];
  const n0 = m2.faceNormal(f.id).clone();
  m2.reverseFaces([f.id]);
  assert.ok(m2.faceNormal(f.id).dot(n0) < -0.99);
});

test('orang: tinggi benar, kaki di lantai, semua peran & pose terbentuk', () => {
  for (const peran of PERAN) {
    for (const gender of ['pria', 'wanita']) {
      for (const pose of peran.pose) {
        const { model, meta } = buildPerson({ peran: peran.id, gender, pose, seed: 3 });
        const b = bbox(model);
        assert.ok(model.faces.size > 50, `${peran.id}/${pose} punya bidang`);
        assert.ok(Math.abs(b.min.z) < 0.02, `${peran.id}/${pose} berdiri di lantai (${b.min.z})`);
        assert.equal(meta.jenis, 'orang');
        if (pose !== 'duduk' && pose !== 'mengetik' && pose !== 'inspeksi') {
          const H = gender === 'wanita' ? 1.6 : 1.7;
          assert.ok(b.max.z > H - 0.08 && b.max.z < H + 0.12, `${peran.id}/${gender}/${pose} tinggi ${b.max.z.toFixed(2)}`);
        }
      }
    }
  }
});

test('orang siluet & lampu', () => {
  const s = buildPerson({ peran: 'staf', gaya: 'siluet', seed: 2 });
  assert.ok(s.meta.faceMe);
  assert.ok([...s.model.edges.values()].every((e) => e.soft));
  const l = buildLamp({ tipe: 'highbay', tinggi: 8 });
  assert.equal(l.meta.jenis, 'lampu');
  assert.ok(Math.abs(l.meta.titik[2] - 8) < 0.1 && bbox(l.model).max.z < 9);
});

test('impor OBJ: satuan cm → m, Y-up → Z-up, alas di nol', async () => {
  // kubus 100 cm, Y ke atas, digeser
  const v = [];
  for (const x of [0, 100]) for (const y of [50, 150]) for (const z of [0, 100]) v.push(`v ${x + 20} ${y} ${z}`);
  const f = ['f 1 3 4 2', 'f 5 6 8 7', 'f 1 2 6 5', 'f 3 7 8 4', 'f 1 5 7 3', 'f 2 4 8 6'];
  const obj = await parseAsset('kotak.obj', new TextEncoder().encode(v.concat(f).join('\n')));
  const info = inspectAsset(obj);
  assert.equal(info.tris, 12);
  const { model } = assetToModel(obj, { satuan: 'cm', yUp: true });
  const b = bbox(model);
  assert.equal(model.faces.size, 12);
  assert.ok(Math.abs(b.min.z) < 1e-6 && Math.abs(b.max.z - 1) < 1e-6, 'tinggi 1 m');
  assert.ok(Math.abs(b.max.x - b.min.x - 1) < 1e-6);
  assert.ok(Math.abs((b.max.x + b.min.x) / 2) < 1e-6, 'pusat alas di nol');
});

test('kelompok (grup berisi komponen): tersimpan, salinan membentuk kelompok baru', () => {
  const m = new Model();
  const d = m.addDefinition('Rak', 'component', new Model(), { jenis: 'rak' });
  const a = m.addInstance(d, new Array(16).fill(0).map((_, i) => (i % 5 === 0 ? 1 : 0)));
  const b = m.addInstance(d, new Array(16).fill(0).map((_, i) => (i % 5 === 0 ? 1 : 0)));
  m.instances.get(a).kel = 99;
  m.instances.get(b).kel = 99;
  assert.deepEqual(m.kelompok(99).sort(), [a, b].sort());
  const m2 = new Model();
  m2.fromJSON(JSON.parse(JSON.stringify(m.toJSON())));
  assert.equal(m2.kelompok(99).length, 2);
  const c = m.addInstance(d, m.instances.get(a).m);
  const e = m.addInstance(d, m.instances.get(b).m);
  m.copyKelompok([[a, c], [b, e]]);
  const k = m.instances.get(c).kel;
  assert.ok(k && k !== 99 && m.instances.get(e).kel === k);
});

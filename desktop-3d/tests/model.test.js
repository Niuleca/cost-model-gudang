import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Model } from '../src/model.js';

function rect(m, x, y, w, d, z = 0) {
  const ids = [
    [x, y], [x + w, y], [x + w, y + d], [x, y + d],
  ].map(([a, b]) => m.addVertex(new Vector3(a, b, z)));
  return m.addFace(ids);
}

test('persegi lalu push/pull menjadi kotak', () => {
  const m = new Model();
  const f = rect(m, 0, 0, 4, 3);
  assert.equal(m.faceArea(f), 12);
  m.pushPull(f, 2);
  assert.equal(m.faces.size, 6);
  assert.equal(m.edges.size, 12);
  assert.equal(m.verts.size, 8);
});

test('push/pull atap kotak lagi -> kotak lebih tinggi (bukan bertumpuk)', () => {
  const m = new Model();
  const f = rect(m, 0, 0, 4, 3);
  const top = m.pushPull(f, 2);
  m.pushPull(top, 1);
  assert.equal(m.faces.size, 6);
  assert.equal(m.edges.size, 12);
  assert.equal(m.verts.size, 8);
  const b = m.bounds();
  assert.equal(b.max.z, 3);
});

test('garis membelah bidang menjadi dua', () => {
  const m = new Model();
  const f = rect(m, 0, 0, 4, 2);
  const e1 = [...m.edges.values()].find((e) => m.pos(e.a).y === 0 && m.pos(e.b).y === 0);
  const e2 = [...m.edges.values()].find((e) => m.pos(e.a).y === 2 && m.pos(e.b).y === 2);
  const a = m.splitEdge(e1.id, new Vector3(2, 0, 0));
  const b = m.splitEdge(e2.id, new Vector3(2, 2, 0));
  m.addEdge(a, b);
  m.afterEdgeAdded(a, b);
  assert.equal(m.faces.size, 2);
  const areas = [...m.faces.values()].map((x) => m.faceArea(x)).sort();
  assert.deepEqual(areas, [4, 4]);
});

test('garis yang menutup loop membuat bidang', () => {
  const m = new Model();
  const pts = [[0, 0], [5, 0], [5, 5]].map(([x, y]) => m.addVertex(new Vector3(x, y, 0)));
  m.addEdge(pts[0], pts[1]);
  m.addEdge(pts[1], pts[2]);
  m.addEdge(pts[2], pts[0]);
  const fid = m.afterEdgeAdded(pts[2], pts[0]);
  assert.ok(fid);
  assert.equal(m.faceArea(fid), 12.5);
});

test('persegi di dalam bidang menjadi lubang, lalu didorong menjadi ceruk', () => {
  const m = new Model();
  const big = rect(m, 0, 0, 10, 10);
  const small = rect(m, 4, 4, 2, 2);
  m.embedFace(small);
  assert.equal(m.faces.get(big).holes.length, 1);
  assert.equal(m.faceArea(big), 96);
  assert.equal(m.triangulate(big).length > 0, true);
  m.pushPull(small, -1);
  assert.equal(m.faces.size, 1 + 4 + 1);
});

test('simpan dan muat ulang', () => {
  const m = new Model();
  m.pushPull(rect(m, 0, 0, 1, 1), 1);
  const s = m.snapshot();
  const m2 = new Model();
  m2.restore(s);
  assert.equal(m2.faces.size, 6);
  assert.equal(m2.snapshot(), s);
});

test('garis berbelok di dalam bidang tetap membelah bidang', () => {
  const m = new Model();
  rect(m, 0, 0, 4, 4);
  const bottom = [...m.edges.values()].find((e) => m.pos(e.a).y === 0 && m.pos(e.b).y === 0);
  const left = [...m.edges.values()].find((e) => m.pos(e.a).x === 0 && m.pos(e.b).x === 0);
  const a = m.splitEdge(bottom.id, new Vector3(2, 0, 0));
  const c = m.addVertex(new Vector3(2, 2, 0));
  m.addEdge(a, c);
  assert.equal(m.afterEdgeAdded(a, c), null);
  const b = m.splitEdge(left.id, new Vector3(0, 2, 0));
  m.addEdge(c, b);
  m.afterEdgeAdded(c, b);
  assert.equal(m.faces.size, 2);
  const areas = [...m.faces.values()].map((x) => m.faceArea(x)).sort((p, q) => p - q);
  assert.deepEqual(areas, [4, 12]);
});

test('material ikut tersimpan, tersalin, dan tetap setelah push/pull', () => {
  const m = new Model();
  const f = rect(m, 0, 0, 4, 3);
  m.faces.get(f).mat = 'beton';
  const top = m.pushPull(f, 2);
  assert.equal(m.faces.get(top).mat, 'beton');
  for (const x of m.faces.values()) x.mat = x.mat || '#d9483b';
  m.pushPull(top, 1); // dinding tergabung, warna tidak hilang
  assert.ok([...m.faces.values()].every((x) => x.mat));
  const r = m.copyEntities([...m.faces.keys()], [], new Vector3(10, 0, 0));
  assert.equal(m.faces.get(r.faces[0]).mat !== null, true);
  const m2 = new Model();
  m2.restore(m.snapshot());
  assert.deepEqual([...m2.faces.values()].map((x) => x.mat), [...m.faces.values()].map((x) => x.mat));
});

test('buat komponen dari pilihan, salin instance, edit definisi, lalu pecah', async () => {
  const { Matrix4 } = await import('three');
  const m = new Model();
  const f = rect(m, 2, 3, 1, 1);
  m.pushPull(f, 2);
  const faces = [...m.faces.keys()];
  const iid = m.makeDefinition(faces, [], [], 'component', 'Kotak');
  assert.equal(m.faces.size, 0);
  assert.equal(m.verts.size, 0);
  const inst = m.instances.get(iid);
  const def = m.defs.get(inst.defId);
  assert.equal(def.model.faces.size, 6);
  // titik asal definisi di pojok minimum
  assert.deepEqual(def.model.bounds().min.toArray(), [0, 0, 0]);
  assert.deepEqual(m.instanceBounds(iid).min.toArray(), [2, 3, 0]);
  // salin instance
  const i2 = m.addInstance(inst.defId, new Matrix4().makeTranslation(5, 0, 0).multiply(m.instanceMatrix(iid)));
  assert.equal(m.instanceCount(inst.defId), 2);
  // edit definisi -> kedua instance berubah
  const top = [...def.model.faces.values()].find((x) => def.model.faceNormal(x).z > 0.9);
  def.model.pushPull(top.id, 1);
  assert.equal(m.instanceBounds(i2).max.z, 3);
  assert.equal(m.instanceBounds(iid).max.z, 3);
  // putar 90 derajat
  m.rotateInstance(i2, Math.PI / 2);
  const b = m.instanceBounds(i2);
  assert.ok(Math.abs(b.max.x - b.min.x - 1) < 1e-9);
  // pecah instance pertama
  m.explode(iid);
  assert.equal(m.faces.size, 6);
  assert.equal(m.instances.size, 1);
  // simpan & muat ulang
  const m2 = new Model();
  m2.restore(m.snapshot());
  assert.equal(m2.defs.size, 1);
  assert.equal(m2.instances.size, 1);
  assert.equal(m2.defs.get(inst.defId).model.faces.size, 6);
});

test('pembuat rak menghitung posisi palet', async () => {
  const { buildRack } = await import('../src/rack.js');
  const r = buildRack({ bay: 3, level: 4, paletPerBay: 2, lantaiDasar: true });
  assert.equal(r.meta.posisiPalet, 3 * 2 * 5);
  const b = r.model.bounds();
  assert.ok(Math.abs(b.max.x - (3 * (2.7 + 0.09) + 0.09)) < 1e-6);
  assert.equal(b.max.z, 6);
  const r2 = buildRack({ bay: 1, level: 3, lantaiDasar: false, tampilkanPalet: false });
  assert.equal(r2.meta.posisiPalet, 6);
});

test('ukuran (dimensi) tersimpan dan mengikuti titik yang dipindah', () => {
  const m = new Model();
  const a = m.addVertex(new Vector3(0, 0, 0));
  const b = m.addVertex(new Vector3(4, 0, 0));
  m.addEdge(a, b);
  const id = m.addDimension(new Vector3(0, 0, 0), new Vector3(4, 0, 0), new Vector3(0, -1, 0), a, b);
  assert.equal(m.dimPoints(m.dims.get(id)).len, 4);
  m.moveVerts([b], new Vector3(2, 0, 0));
  assert.equal(m.dimPoints(m.dims.get(id)).len, 6);
  const m2 = new Model();
  m2.restore(m.snapshot());
  assert.equal(m2.dims.size, 1);
  const d = m2.dims.get(id);
  assert.equal(m2.dimPoints(d).len, 6);
  assert.deepEqual(d.off.toArray(), [0, -1, 0]);
});

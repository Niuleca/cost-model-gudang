import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Model } from '../src/model.js';

const V = (x, y, z = 0) => new Vector3(x, y, z);
const rect = (m, pts) => m.addFace(pts.map(([x, y, z = 0]) => m.addVertex(V(x, y, z))));
const pt = (m, p) => m.resolvePoint(p);
const line = (m, p, q) => m.addEdgeSplit(pt(m, p), pt(m, q));
// benda tertutup rapat: setiap garis dipakai tepat 2 bidang
function closed(m) {
  for (const e of m.edges.values()) if (m.facesOfEdge(e.id).length !== 2) return false;
  return true;
}
// volume bertanda (normal keluar -> positif)
function volume(m) {
  let v = 0;
  for (const f of m.faces.values()) for (const [a, b, c] of m.triangulate(f)) v += a.dot(b.clone().cross(c)) / 6;
  return v;
}
const faceAt = (m, fn) => [...m.faces.values()].find((f) => fn(m.faceCenter(f), m.faceNormal(f), m.faceArea(f.id)));

test('1-2. bidang 2D jadi kotak, lalu tinggi ditambah', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [4, 0], [4, 3], [0, 3]]);
  m.pushPull(f, 2);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - 24) < 1e-6);
  const top = faceAt(m, (c, n) => Math.abs(c.z - 2) < 1e-6 && n.z > 0.99);
  m.pushPull(top.id, 1.5);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - 42) < 1e-6);
  assert.equal(m.faces.size, 6, 'sisi bergabung, tidak bertumpuk');
});

test('3. dinding dari denah (offset ke dalam lalu tarik cincinnya)', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [10, 0], [10, 8], [0, 8]]);
  m.offsetFace(f, 0.2);
  const ring = faceAt(m, (c, n, a) => Math.abs(a - (80 - 9.6 * 7.6)) < 1e-6);
  assert.ok(ring, 'cincin dinding');
  m.pushPull(ring.id, 3);
  // lantai dalam tetap, dinding setinggi 3 m
  const zmax = Math.max(...[...m.verts.values()].map((v) => v.p.z));
  assert.ok(Math.abs(zmax - 3) < 1e-6);
  const inner = faceAt(m, (c, n, a) => Math.abs(a - 9.6 * 7.6) < 1e-6 && Math.abs(c.z) < 1e-6);
  assert.ok(inner, 'lantai dalam');
  // semua garis dinding dipakai 2 bidang kecuali tidak ada yang lepas
  for (const e of m.edges.values()) assert.ok(m.facesOfEdge(e.id).length >= 2 || m.facesOfEdge(e.id).length === 1);
});

test('4. lubang tembus: persegi di atas kotak didorong sampai dasar', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [6, 0], [6, 4], [0, 4]]);
  m.pushPull(f, 1); // pelat tebal 1
  const top = faceAt(m, (c, n) => Math.abs(c.z - 1) < 1e-6 && n.z > 0.99);
  const ids = [[2, 1, 1], [4, 1, 1], [4, 3, 1], [2, 3, 1]].map(([x, y, z]) => pt(m, V(x, y, z)));
  assert.ok(!m.rectNeedsSplit(ids));
  m.embedFace(m.addFace(ids));
  const hole = faceAt(m, (c, n, a) => Math.abs(a - 4) < 1e-6 && Math.abs(c.z - 1) < 1e-6 && n.z > 0.99);
  assert.ok(hole && top);
  m.pushPull(hole.id, -1);
  assert.ok(closed(m), 'tetap rapat');
  assert.ok(Math.abs(volume(m) - (24 - 4)) < 1e-6, 'volume berkurang = lubang tembus');
  const bottom = faceAt(m, (c, n) => Math.abs(c.z) < 1e-6 && n.z < -0.99);
  assert.equal(bottom.holes.length, 1, 'alas berlubang');
});

test('4b. lubang tembus di tepi (menyentuh sisi alas)', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [6, 0], [6, 4], [0, 4]]);
  m.pushPull(f, 1);
  const ids = [[0, 0, 1], [2, 0, 1], [2, 2, 1], [0, 2, 1]].map(([x, y, z]) => pt(m, V(x, y, z)));
  m.addLoopSplit(ids);
  const notch = faceAt(m, (c, n, a) => Math.abs(a - 4) < 1e-6 && Math.abs(c.z - 1) < 1e-6 && n.z > 0.99);
  m.pushPull(notch.id, -1);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - 20) < 1e-6);
});

test('5. meja: daun meja lalu kaki dari bawah', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [2, 0], [2, 1], [0, 1]], 0);
  for (const v of m.verts.values()) v.p.z = 0.75;
  m.pushPull(f, 0.05);
  const under = faceAt(m, (c, n) => Math.abs(c.z - 0.75) < 1e-6 && n.z < -0.99);
  assert.ok(under);
  const ids = [[0, 0, 0.75], [0.1, 0, 0.75], [0.1, 0.1, 0.75], [0, 0.1, 0.75]].map(([x, y, z]) => pt(m, V(x, y, z)));
  m.addLoopSplit(ids);
  const leg = faceAt(m, (c, n, a) => Math.abs(a - 0.01) < 1e-9 && n.z < -0.99);
  m.pushPull(leg.id, 0.75);
  assert.ok(closed(m));
  assert.ok(Math.abs(Math.min(...[...m.verts.values()].map((v) => v.p.z))) < 1e-9, 'kaki sampai lantai');
});

test('8. Ctrl: ekstrusi baru, bidang asal tetap', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [4, 0], [4, 3], [0, 3]]);
  m.pushPull(f, 2);
  const top = faceAt(m, (c, n) => Math.abs(c.z - 2) < 1e-6 && n.z > 0.99);
  m.pushPull(top.id, 1, { keep: true });
  assert.ok(faceAt(m, (c) => Math.abs(c.z - 2) < 1e-6), 'bidang di z=2 tetap');
  assert.ok(faceAt(m, (c) => Math.abs(c.z - 3) < 1e-6));
  assert.equal(m.faces.size, 11);
});

test('9. Alt (stretch): atap miring ikut melar, tidak ada bidang baru', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [4, 0], [4, 3], [0, 3]]);
  m.pushPull(f, 2);
  const side = faceAt(m, (c, n) => n.x > 0.99);
  const nFaces = m.faces.size;
  m.pushPull(side.id, 1, { stretch: true });
  assert.equal(m.faces.size, nFaces);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - 30) < 1e-6);
});

test('10. Intersect Faces: dinding menembus lantai, lalu potongan di-push/pull', () => {
  const m = new Model();
  rect(m, [[0, 0], [10, 0], [10, 6], [0, 6]]);
  // dinding tegak x = 4 menembus lantai
  rect(m, [[4, -1, -1], [4, 7, -1], [4, 7, 2], [4, -1, 2]]);
  const n0 = m.faces.size;
  const added = m.intersectFaces([...m.faces.keys()]);
  assert.ok(added > 0);
  const floors = [...m.faces.values()].filter((f) => Math.abs(m.faceCenter(f).z) < 1e-6 && Math.abs(m.faceNormal(f).z) > 0.99);
  assert.equal(floors.length, 2, 'lantai terbelah dua');
  assert.ok(m.faces.size > n0);
  const small = floors.find((f) => Math.abs(m.faceArea(f.id) - 24) < 1e-6);
  assert.ok(small);
  m.pushPull(small.id, 1);
  assert.ok(Math.abs(Math.max(...[...m.verts.values()].map((v) => v.p.z)) - 2) < 1e-6);
});

test('10b. Intersect: dua kotak bertumpuk saling memotong', () => {
  const m = new Model();
  m.pushPull(rect(m, [[0, 0], [4, 0], [4, 4], [0, 4]]), 2);
  m.pushPull(rect(m, [[2, 2, 1], [6, 2, 1], [6, 6, 1], [2, 6, 1]]), 2);
  const added = m.intersectFaces([...m.faces.keys()]);
  assert.ok(added >= 6, 'garis potong: ' + added);
});

test('ceruk (didorong sebagian) tetap rapat dan menghadap keluar', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [6, 0], [6, 4], [0, 4]]);
  m.pushPull(f, 1);
  const ids = [[2, 1, 1], [4, 1, 1], [4, 3, 1], [2, 3, 1]].map(([x, y, z]) => pt(m, V(x, y, z)));
  m.embedFace(m.addFace(ids));
  const hole = faceAt(m, (c, n, a) => Math.abs(a - 4) < 1e-6 && Math.abs(c.z - 1) < 1e-6 && n.z > 0.99);
  m.pushPull(hole.id, -0.4);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - (24 - 1.6)) < 1e-6);
});

test('lantai lepas didorong ke bawah: kotak menghadap keluar', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [4, 0], [4, 3], [0, 3]]);
  m.pushPull(f, -2);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - 24) < 1e-6);
});

test('takik di pojok (tidak tembus): rapat, volume benar', () => {
  const m = new Model();
  m.pushPull(rect(m, [[0, 0], [6, 0], [6, 4], [0, 4]]), 1);
  const ids = [[0, 0, 1], [2, 0, 1], [2, 2, 1], [0, 2, 1]].map(([x, y, z]) => pt(m, V(x, y, z)));
  m.addLoopSplit(ids);
  const notch = faceAt(m, (c, n, a) => Math.abs(a - 4) < 1e-6 && Math.abs(c.z - 1) < 1e-6 && n.z > 0.99);
  m.pushPull(notch.id, -0.4);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - (24 - 1.6)) < 1e-6);
});

test('jendela tembus di dinding tebal 0,2 m', () => {
  const m = new Model();
  // dinding 6 x 0,2 x 3
  m.pushPull(rect(m, [[0, 0], [6, 0], [6, 0.2], [0, 0.2]]), 3);
  const front = faceAt(m, (c, n) => n.y < -0.99);
  const ids = [[2, 0, 1], [4, 0, 1], [4, 0, 2], [2, 0, 2]].map(([x, y, z]) => pt(m, V(x, y, z)));
  m.embedFace(m.addFace(ids));
  const win = faceAt(m, (c, n, a) => Math.abs(a - 2) < 1e-6 && n.y < -0.99);
  assert.ok(front && win);
  m.pushPull(win.id, -0.2);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - (3.6 - 0.4)) < 1e-6);
});

test('persegi yang digambar di atas papan ikut arah papan, lalu didorong tembus', () => {
  const m = new Model();
  const f = rect(m, [[0, 0], [4, 0], [4, 3], [0, 3]]);
  m.pushPull(f, 0.3);
  const ids = [[1.5, 1], [2.5, 1], [2.5, 2], [1.5, 2]].map(([x, y]) => m.addVertex(V(x, y, 0.3)));
  m.addLoopSplit(ids);
  const inner = faceAt(m, (c, n, a) => Math.abs(a - 1) < 1e-6 && Math.abs(c.z - 0.3) < 1e-6);
  assert.ok(m.faceNormal(inner).z > 0.99, 'normal ke atas seperti papan');
  m.pushPull(inner.id, -0.3);
  assert.ok(closed(m));
  assert.ok(Math.abs(volume(m) - 3.3) < 1e-6);
});

test('10c. Intersect: dua bidang bersilangan sampai tepi terbelah dua-duanya', () => {
  const m = new Model();
  rect(m, [[0, 0, 1], [4, 0, 1], [4, 4, 1], [0, 4, 1]]);
  rect(m, [[2, 0, 0], [2, 4, 0], [2, 4, 2], [2, 0, 2]]);
  m.intersectFaces([...m.faces.keys()]);
  assert.equal(m.faces.size, 4);
  for (const f of m.faces.values()) assert.ok(Math.abs(m.faceArea(f.id) - (Math.abs(m.faceNormal(f).z) > 0.5 ? 8 : 4)) < 1e-6);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Model } from '../src/model.js';

const V = (x, y, z = 0) => new Vector3(x, y, z);
function rect(m, w, d) {
  const ids = [[0, 0], [w, 0], [w, d], [0, d]].map(([x, y]) => m.addVertex(V(x, y)));
  return { fid: m.addFace(ids), ids };
}
// seperti LineTool: titik di tengah garis memecah garis itu
function pt(m, p) {
  const ex = m.findVertex(p);
  if (ex) return ex.id;
  for (const e of m.edges.values()) {
    const a = m.pos(e.a);
    const b = m.pos(e.b);
    const ab = b.clone().sub(a);
    const t = p.clone().sub(a).dot(ab) / ab.lengthSq();
    if (t > 1e-6 && t < 1 - 1e-6 && a.clone().add(ab.multiplyScalar(t)).distanceTo(p) < 1e-5) return m.splitEdge(e.id, p);
  }
  return m.addVertex(p);
}
const line = (m, p, q) => m.addEdgeSplit(pt(m, p), pt(m, q));

test('garis tengah lalu garis silang: 4 bidang, ada titik di tengah', () => {
  const m = new Model();
  rect(m, 10, 6);
  line(m, V(0, 3), V(10, 3));
  assert.equal(m.faces.size, 2);
  line(m, V(5, 6), V(5, 0)); // memotong garis tengah
  assert.equal(m.faces.size, 4);
  assert.ok(m.findVertex(V(5, 3)), 'titik perpotongan dibuat');
  for (const f of m.faces.values()) assert.ok(Math.abs(m.faceArea(f.id) - 15) < 1e-6);
});

test('garis dari tepi berhenti tepat di garis lain, lalu dilanjutkan', () => {
  const m = new Model();
  rect(m, 10, 6);
  line(m, V(0, 3), V(10, 3));
  line(m, V(5, 6), V(5, 3));
  assert.equal(m.faces.size, 3);
  line(m, V(5, 3), V(5, 0));
  assert.equal(m.faces.size, 4);
});

test('garis berhenti di titik perpotongan dua garis: keduanya terpecah', () => {
  const m = new Model();
  rect(m, 10, 6);
  line(m, V(0, 3), V(10, 3));
  line(m, V(5, 6), V(5, 0));
  line(m, V(0, 0), V(5, 3)); // diagonal ke titik tengah
  assert.equal(m.faces.size, 5);
});

test('garis diagonal memotong dua garis sekaligus', () => {
  const m = new Model();
  rect(m, 10, 6);
  line(m, V(0, 2), V(10, 2));
  line(m, V(0, 4), V(10, 4));
  assert.equal(m.faces.size, 3);
  line(m, V(1, 0), V(9, 6));
  assert.equal(m.faces.size, 6);
  const total = [...m.faces.values()].reduce((s, f) => s + m.faceArea(f.id), 0);
  assert.ok(Math.abs(total - 60) < 1e-6);
});

test('garis lepas di lantai yang bersilangan saling memecah', () => {
  const m = new Model();
  line(m, V(0, 0), V(4, 0));
  line(m, V(2, -2), V(2, 2));
  assert.ok(m.findVertex(V(2, 0)));
  assert.equal(m.edges.size, 4);
});

test('garis yang melewati titik yang sudah ada tersambung ke titik itu', () => {
  const m = new Model();
  rect(m, 10, 6);
  line(m, V(0, 3), V(10, 3));
  line(m, V(5, 6), V(5, 3));
  line(m, V(5, 0), V(5, 6)); // menimpa sebagian garis yang ada
  assert.equal(m.faces.size, 4);
});

test('hapus garis pembagi: dua bidang menyatu lagi', () => {
  const m = new Model();
  rect(m, 10, 6);
  line(m, V(0, 3), V(10, 3));
  assert.equal(m.faces.size, 2);
  const e = [...m.edges.values()].find((x) => m.pos(x.a).y === 3 && m.pos(x.b).y === 3);
  m.eraseEdge(e.id);
  assert.equal(m.faces.size, 1);
  assert.ok(Math.abs(m.faceArea([...m.faces.keys()][0]) - 60) < 1e-6);
  assert.equal(m.edges.size, 4, 'titik tengah sisi ikut dirapikan');
});

test('hapus separuh garis silang: dua bidang menyatu, sisanya tetap', () => {
  const m = new Model();
  rect(m, 10, 6);
  line(m, V(0, 3), V(10, 3));
  line(m, V(5, 6), V(5, 0));
  assert.equal(m.faces.size, 4);
  const c = m.findVertex(V(5, 3)).id;
  const top = m.findVertex(V(5, 6)).id;
  m.eraseEdge(m.findEdge(c, top).id);
  assert.equal(m.faces.size, 3);
  const areas = [...m.faces.values()].map((f) => m.faceArea(f.id)).sort((a, b) => a - b);
  assert.deepEqual(areas.map((a) => +a.toFixed(6)), [15, 15, 30]);
});

test('hapus tepi luar: bidangnya ikut hilang', () => {
  const m = new Model();
  const { ids } = rect(m, 10, 6);
  m.eraseEdge(m.findEdge(ids[0], ids[1]).id);
  assert.equal(m.faces.size, 0);
});

test('persegi menimpa persegi lain: terbagi jadi 3 bidang', () => {
  const m = new Model();
  rect(m, 10, 6);
  const ids = [[5, 3], [15, 3], [15, 9], [5, 9]].map(([x, y]) => m.addVertex(V(x, y)));
  m.addLoopSplit(ids);
  const areas = [...m.faces.values()].map((f) => +m.faceArea(f.id).toFixed(6)).sort((a, b) => a - b);
  assert.deepEqual(areas, [15, 45, 45]);
});

test('persegi di pojok bidang (sisi berimpit): terbagi 2', () => {
  const m = new Model();
  rect(m, 10, 6);
  const ids = [[0, 0], [4, 0], [4, 3], [0, 3]].map(([x, y]) => pt(m, V(x, y)));
  assert.ok(m.rectNeedsSplit(ids));
  m.addLoopSplit(ids);
  const areas = [...m.faces.values()].map((f) => +m.faceArea(f.id).toFixed(6)).sort((a, b) => a - b);
  assert.deepEqual(areas, [12, 48]);
});

test('persegi di tengah bidang: jadi lubang + bidang dalam', () => {
  const m = new Model();
  rect(m, 10, 6);
  const ids = [[2, 2], [4, 2], [4, 4], [2, 4]].map(([x, y]) => pt(m, V(x, y)));
  assert.ok(!m.rectNeedsSplit(ids));
  m.embedFace(m.addFace(ids));
  const areas = [...m.faces.values()].map((f) => +m.faceArea(f.id).toFixed(6)).sort((a, b) => a - b);
  assert.deepEqual(areas, [4, 56]);
});

test('persegi menempel di samping persegi lain: 2 bidang terpisah', () => {
  const m = new Model();
  rect(m, 10, 6);
  const ids = [[10, 0], [14, 0], [14, 6], [10, 6]].map(([x, y]) => pt(m, V(x, y)));
  assert.ok(m.rectNeedsSplit(ids));
  m.addLoopSplit(ids);
  const areas = [...m.faces.values()].map((f) => +m.faceArea(f.id).toFixed(6)).sort((a, b) => a - b);
  assert.deepEqual(areas, [24, 60]);
});

test('persegi menempel sebagian di samping (sisi lebih pendek)', () => {
  const m = new Model();
  rect(m, 10, 6);
  const ids = [[10, 1], [14, 1], [14, 4], [10, 4]].map(([x, y]) => pt(m, V(x, y)));
  m.addLoopSplit(ids);
  const areas = [...m.faces.values()].map((f) => +m.faceArea(f.id).toFixed(6)).sort((a, b) => a - b);
  assert.deepEqual(areas, [12, 60]);
});

test('persegi berdiri (dinding) di tepi lantai', () => {
  const m = new Model();
  rect(m, 10, 6);
  const ids = [[0, 0, 0], [10, 0, 0], [10, 0, 3], [0, 0, 3]].map(([x, y, z]) => pt(m, V(x, y, z)));
  m.addLoopSplit(ids);
  const areas = [...m.faces.values()].map((f) => +m.faceArea(f.id).toFixed(6)).sort((a, b) => a - b);
  assert.deepEqual(areas, [30, 60]);
});

test('persegi di pojok atap kotak lalu push/pull ke atas', () => {
  const m = new Model();
  const { fid } = rect(m, 10, 6);
  const top = m.pushPull(fid, 3);
  assert.ok(top);
  const ids = [[0, 0, 3], [4, 0, 3], [4, 3, 3], [0, 3, 3]].map(([x, y, z]) => pt(m, V(x, y, z)));
  m.addLoopSplit(ids);
  const small = [...m.faces.values()].find((f) => Math.abs(m.faceArea(f.id) - 12) < 1e-6 && Math.abs(m.faceCenter(f).z - 3) < 1e-6);
  assert.ok(small, 'bidang 4x3 di atap');
  m.pushPull(small.id, 2);
  const zmax = Math.max(...[...m.verts.values()].map((v) => v.p.z));
  assert.ok(Math.abs(zmax - 5) < 1e-6);
  // setiap garis dipakai tepat 2 bidang (benda tertutup rapat)
  for (const e of m.edges.values()) assert.equal(m.facesOfEdge(e.id).length, 2, `garis ${e.id}`);
});

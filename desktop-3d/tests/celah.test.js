import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { jarakBebas } from '../src/celah.js';
import { buildRack, hitungLevel, butuhLevel, sesuaikanLevel, ruangBebas } from '../src/rack.js';

const MAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const kotak = (x0, y0, z0, x1, y1, z1) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), MAT);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  m.updateMatrixWorld(true);
  return m;
};
const sinar = (dari, ke) => new THREE.Ray(new THREE.Vector3(...dari), new THREE.Vector3(...ke).sub(new THREE.Vector3(...dari)).normalize());
const dekat = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);

test('atas barang -> bawah beam: beam di tepi barang ketemu walau kursor di tengah barang', () => {
  const M = [
    kotak(0, 0, 0, 1, 1.2, 1.1), // barang
    kotak(-0.1, 0.1, 1.25, 2.2, 0.15, 1.35), // beam depan
    kotak(-0.1, 1.05, 1.25, 2.2, 1.1, 1.35), // beam belakang
    kotak(0, 0, 1.351, 1, 1.2, 1.516), // palet di atas beam
    kotak(-0.1, 0.1, 0, -0.01, 0.2, 5), // tiang di samping, tidak di atas barang
  ];
  const r = jarakBebas(M, sinar([3, -2, 1.2], [0.6, 0.55, 1.1]));
  dekat(r.jarak, 0.15);
  dekat(r.normal.z, 1);
  dekat(r.b.z - r.a.z, 0.15);
  assert.ok((r.a.y > 0.099 && r.a.y < 0.151) || (r.a.y > 1.049 && r.a.y < 1.101), 'garis ukur berada di bawah beam: y ' + r.a.y);
  assert.equal(r.tepi.length, 4); // garis luar permukaan yang diukur
});

test('sisi barang -> rak di seberang gangway, dan bawah beam -> lantai', () => {
  const lantai = kotak(-50, -50, -0.2, 50, 50, 0);
  const M = [lantai, kotak(0, 0, 0, 1.2, 1, 1.1), kotak(4.5, -5, 0, 5.7, 5, 9), kotak(20, 0, 6.65, 20.05, 3.5, 6.75)];
  dekat(jarakBebas(M, sinar([3, 0.5, 2], [1.2, 0.5, 0.5])).jarak, 3.3);
  dekat(jarakBebas(M, sinar([22, 1, 2], [20.02, 1.5, 6.65])).jarak, 6.65);
  // lantai luas: lurus dari titik kursor, bukan benda yang berdiri di tempat lain di lantai itu
  dekat(jarakBebas(M, sinar([22, 1, 2], [20.02, 1.5, 0])).jarak, 6.65);
  assert.equal(jarakBebas(M, sinar([12, 0, 5], [11, 0, 0])).jarak, null);
  assert.equal(jarakBebas(M, sinar([12, 0, 5], [12, 0, 9])), null);
});

test('alas palet yang menempel di beam: diukur ke barang di bawahnya, bukan ke sisi bawah beam', () => {
  const M = [
    kotak(0, 0, 0, 1, 1.2, 1.1),
    kotak(-0.1, 0.1, 1.25, 2.2, 0.15, 1.35),
    kotak(-0.1, 1.05, 1.25, 2.2, 1.1, 1.35),
    kotak(0, 0, 1.35, 1, 1.2, 1.515),
  ];
  dekat(jarakBebas(M, sinar([-3, 0.6, 1], [0.05, 0.6, 1.35])).jarak, 0.25);
  dekat(jarakBebas(M, sinar([0.5, -3, 0.9], [0.5, 0.12, 1.25])).jarak, 0.15); // bawah beam -> barang
});

test('salinan (instancing) dan benda miring', () => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const inst = new THREE.InstancedMesh(g, MAT, 3);
  [0, 3.5, 7].forEach((x, i) => inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 0.5)));
  inst.computeBoundingSphere();
  inst.updateMatrixWorld(true);
  dekat(jarakBebas([inst], sinar([2, -3, 3], [0.5, 0, 0.6])).jarak, 2.5);
  // atap miring: dihitung ke titik terendah di atas permukaan
  const atap = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), MAT);
  atap.rotation.y = Math.atan(0.1);
  atap.position.z = 5;
  atap.updateMatrixWorld(true);
  dekat(jarakBebas([inst, atap], sinar([2, -3, 3], [0, 0, 1])).jarak, 5 - 0.05 - 1, 2e-3);
});

test('clearance 0,15 mengubah tinggi level yang tersimpan', () => {
  const lama = { tebalPalet: 0.165, tinggiBarang: 0.935, clearance: 0.1, tinggiBalok: 0.12 };
  const baru = { ...lama, clearance: 0.15 };
  assert.equal(butuhLevel(lama), 1.32);
  assert.equal(butuhLevel(baru), 1.37);
  // level yang pas ikut berubah, yang kurang dinaikkan, yang longgar dibiarkan
  assert.deepEqual(sesuaikanLevel([1.32, 1.32, 1.2, 1.8], true, 1.32, 1.37), [1.37, 1.37, 1.37, 1.8]);
  assert.deepEqual(sesuaikanLevel([1.37, 1.8], true, 1.37, 1.32), [1.32, 1.8]);
  assert.deepEqual(sesuaikanLevel([0.3, 1.32], false, 1.32, 1.37), [0.3, 1.37]);
  assert.deepEqual(ruangBebas([1.32, 1.37], { ...baru, lantaiDasar: true }), [0.1, 0.15]);
  assert.deepEqual(ruangBebas([0.3, 1.37], { ...baru, lantaiDasar: false }), [null, 0.15]);
});

test('jarak barang ke beam di model persis sama dengan clearance', () => {
  const p = { bay: 1, level: 3, panjangBay: 2.3, kedalaman: 1, paletL: 1, paletP: 1.2, tebalPalet: 0.165, tinggiBarang: 0.935, clearance: 0.15, tinggiBalok: 0.1, lantaiDasar: true, jenisMuatan: 'polos' };
  const { model } = buildRack(p);
  const z = (mat) => [...new Set([...model.faces.values()].filter((f) => f.mat === mat).map((f) => f.loop.map((id) => +model.pos(id).z.toFixed(4))).filter((q) => new Set(q).size === 1).map((q) => q[0]))].sort((a, b) => a - b);
  const atasBarang = z('muatan').filter((x) => [1.1, 2.45, 3.8, 5.15].includes(x));
  assert.deepEqual(atasBarang, [1.1, 2.45, 3.8, 5.15]);
  assert.deepEqual(z('rak-oranye'), [1.25, 1.35, 2.6, 2.7, 3.95, 4.05]);
  assert.deepEqual(hitungLevel(p).elevasi, [1.35, 2.7, 4.05]);
});

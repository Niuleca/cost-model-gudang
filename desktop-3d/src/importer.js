// Impor model 3D luar (.obj, .fbx, .glb/.gltf) menjadi komponen Esa. Warna material ikut, tekstur tidak.
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Model } from './model.js';

export const IMPORT_EXT = ['obj', 'fbx', 'glb', 'gltf'];
export const MAX_TRIANGLES = 200000;

// bytes: Uint8Array; hasil: THREE.Object3D
export async function parseAsset(name, bytes) {
  const ext = name.split('.').pop().toLowerCase();
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  // gambar tekstur luar tidak dimuat (hanya warna); cegah permintaan berkas ke luar
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(() => 'data:,');
  if (ext === 'obj') return new OBJLoader(manager).parse(new TextDecoder().decode(bytes));
  if (ext === 'fbx') return new FBXLoader(manager).parse(buf, '');
  if (ext === 'glb' || ext === 'gltf') {
    const g = await new GLTFLoader(manager).parseAsync(ext === 'gltf' ? new TextDecoder().decode(bytes) : buf, '');
    return g.scene;
  }
  throw new Error('Format tidak didukung: .' + ext);
}

// ringkasan untuk dialog: jumlah segitiga & ukuran asli
export function inspectAsset(obj) {
  obj.updateMatrixWorld(true);
  let tris = 0;
  const box = new THREE.Box3();
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    const b = new THREE.Box3().setFromBufferAttribute(g.attributes.position).applyMatrix4(o.matrixWorld);
    box.union(b);
  });
  const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
  return { tris: Math.round(tris), size };
}

// tebakan satuan dari ukuran terbesar (orang 170 = cm, gedung 40000 = mm)
export function guessUnit(size, yUp = true) {
  const tall = yUp ? size.y : size.z;
  const m = Math.max(size.x, size.y, size.z);
  if (tall > 120 && tall < 260) return 'cm';
  if (m > 2000) return 'mm';
  if (m > 150) return 'cm';
  return 'm';
}

const UNIT_SCALE = { m: 1, cm: 0.01, mm: 0.001, inci: 0.0254 };

function colorOf(mat) {
  if (!mat) return null;
  const c = mat.color ? mat.color.clone() : null;
  if (!c) return null;
  // tekstur tidak dibawa: bila warna putih + tekstur, pakai abu hangat agar tidak silau
  if (mat.map && c.r > 0.98 && c.g > 0.98 && c.b > 0.98) return '#b8b0a4';
  return '#' + c.getHexString();
}

// obj → {model, tris}; titik asal = tengah alas; satuan meter; sumbu atas dibuat Z
export function assetToModel(obj, { satuan = 'm', yUp = true, softAngle = 25 } = {}) {
  obj.updateMatrixWorld(true);
  const s = UNIT_SCALE[satuan] || 1;
  const fix = new THREE.Matrix4().makeScale(s, s, s);
  if (yUp) fix.premultiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  const polys = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const g = o.geometry;
    const pos = g.attributes.position;
    const M = new THREE.Matrix4().multiplyMatrices(fix, o.matrixWorld);
    const flip = M.determinant() < 0;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : pos.count, materialIndex: 0 }];
    for (const gr of groups) {
      const mat = colorOf(mats[gr.materialIndex] || mats[0]);
      for (let i = gr.start; i + 2 < gr.start + gr.count; i += 3) {
        const ia = g.index ? g.index.getX(i) : i;
        const ib = g.index ? g.index.getX(i + 1) : i + 1;
        const ic = g.index ? g.index.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, ia).applyMatrix4(M);
        b.fromBufferAttribute(pos, ib).applyMatrix4(M);
        c.fromBufferAttribute(pos, ic).applyMatrix4(M);
        polys.push({ pts: flip ? [a.clone(), c.clone(), b.clone()] : [a.clone(), b.clone(), c.clone()], mat });
      }
    }
  });
  if (!polys.length) throw new Error('Tidak ada bidang/mesh di berkas ini.');
  // titik asal = tengah alas
  const box = new THREE.Box3();
  for (const p of polys) for (const q of p.pts) box.expandByPoint(q);
  const off = new THREE.Vector3(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -box.min.z);
  for (const p of polys) for (const q of p.pts) q.add(off);
  const model = new Model();
  model.addPolysFast(polys, softAngle);
  return { model, tris: polys.length, size: box.getSize(new THREE.Vector3()) };
}

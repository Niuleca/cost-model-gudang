// Membangun isi scene Three.js dari parameter proyek. Mesh TIDAK disimpan di file proyek:
// setiap kali proyek berubah, bentuk 3D dibuat ulang dari angka di model.
// Konvensi sumbu: X-Y bidang lantai, Z tinggi (Z-up), satuan milimeter.
import * as THREE from 'three';
import type { Vec2 } from '../core/geometry';
import {
  type AreaObject,
  type ColumnObject,
  type PalletSpec,
  type Project,
  type RackObject,
  type SceneObject,
  type ShapeObject,
  type WallObject,
  allObjects,
  objectHeight,
  objectOutline,
  rackGeometry,
} from '../core/model';
import { AREA_COLOR, COLOR, hex } from './palette';

export interface BuildOptions {
  /** Tampilkan pallet di dalam rack. */
  showPallets: boolean;
  /** Objek terpilih, digambar dengan garis sorot. */
  selection: ReadonlySet<string>;
  /** 2D memakai tampilan datar tanpa bayangan; 3D memakai material bervolume. */
  flat: boolean;
}

/** Hasil build: grup siap pakai plus daftar resource yang harus dibuang saat ganti. */
export interface SceneBuild {
  group: THREE.Group;
  dispose(): void;
}

interface BoxInstance {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  rot: number;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/**
 * Material dipakai ulang dan sengaja tidak pernah dibuang. Membuang material terakhir
 * membuat Three.js membuang shader-nya juga, lalu mengompilasinya lagi di gambar
 * berikutnya. Saat menggeser objek itu terjadi ratusan kali dan bisa menjatuhkan GPU ponsel.
 */
const MATERIALS = new Map<string, THREE.Material>();

function shared<T extends THREE.Material>(key: string, make: () => T): T {
  let m = MATERIALS.get(key);
  if (!m) {
    m = make();
    MATERIALS.set(key, m);
  }
  return m as T;
}

function materialFor(color: string, flat: boolean, opacity = 1): THREE.Material {
  return shared(`box|${color}|${flat}|${opacity}`, () => {
    const common = { color: hex(color), transparent: opacity < 1, opacity };
    return flat
      ? new THREE.MeshBasicMaterial(common)
      : new THREE.MeshLambertMaterial({ ...common, emissive: hex(color), emissiveIntensity: 0.08 });
  });
}

function lineMaterial(color: string, onTop = false): THREE.LineBasicMaterial {
  return shared(
    `line|${color}|${onTop}`,
    () => new THREE.LineBasicMaterial({ color: hex(color), depthTest: !onTop }),
  );
}

/** Satu InstancedMesh untuk banyak balok sejenis: ribuan pallet tetap ringan. */
function instancedBoxes(items: BoxInstance[], material: THREE.Material): THREE.InstancedMesh | null {
  if (items.length === 0) return null;
  const mesh = new THREE.InstancedMesh(UNIT_BOX, material, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const axisZ = new THREE.Vector3(0, 0, 1);
  items.forEach((it, i) => {
    q.setFromAxisAngle(axisZ, (it.rot * Math.PI) / 180);
    pos.set(it.cx, it.cy, it.cz);
    scl.set(it.sx, it.sy, it.sz);
    m.compose(pos, q, scl);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

function outlineLoop(points: readonly Vec2[], z: number, material: THREE.LineBasicMaterial): THREE.LineLoop {
  const g = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(p.x, p.y, z)));
  return new THREE.LineLoop(g, material);
}

// ---- Dinding ----

function wallBoxes(w: WallObject): BoxInstance[] {
  const out: BoxInstance[] = [];
  const n = w.points.length;
  if (n < 2) return out;
  const last = w.closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = w.points[i]!;
    const b = w.points[(i + 1) % n]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) continue;
    // Ujung diperpanjang setengah tebal supaya sudut tidak berlubang.
    out.push({
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
      cz: w.height / 2,
      sx: length + w.thickness,
      sy: w.thickness,
      sz: w.height,
      rot: (Math.atan2(dy, dx) * 180) / Math.PI,
    });
  }
  return out;
}

// ---- Rack ----

/**
 * Balok penyusun satu rack: upright (tiang), beam (balok melintang), dan pallet.
 * Dipakai juga oleh tes untuk memastikan jumlah pallet yang digambar sama dengan hitungan kapasitas.
 */
export function rackBoxes(
  r: RackObject,
  pallet: PalletSpec,
  showPallets: boolean,
): { uprights: BoxInstance[]; beams: BoxInstance[]; pallets: BoxInstance[] } {
  const p = r.params;
  const g = rackGeometry(p);
  const uprights: BoxInstance[] = [];
  const beams: BoxInstance[] = [];
  const pallets: BoxInstance[] = [];

  const rad = (r.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  /** Koordinat lokal (sepanjang rack, melintang rack) -> koordinat dunia. */
  const toWorld = (lx: number, ly: number): Vec2 => ({
    x: r.position.x + lx * cos - ly * sin,
    y: r.position.y + lx * sin + ly * cos,
  });

  const halfLen = g.length / 2;
  const beamHeight = 120;
  const beamDepth = 60;

  for (const rowY of g.rowCenters) {
    // Tiang di setiap batas bay.
    for (let i = 0; i <= p.bays; i++) {
      const lx = -halfLen + p.uprightWidth / 2 + i * p.beamLength;
      const w = toWorld(lx, rowY);
      uprights.push({
        cx: w.x,
        cy: w.y,
        cz: g.height / 2,
        sx: p.uprightWidth,
        sy: p.depth,
        sz: g.height,
        rot: r.rotation,
      });
    }
    // Balok depan dan belakang pada tiap level di atas lantai.
    for (let lv = 1; lv < p.levels; lv++) {
      const z = lv * p.levelHeight;
      for (const side of [-1, 1]) {
        for (let b = 0; b < p.bays; b++) {
          const lx = -halfLen + p.uprightWidth / 2 + (b + 0.5) * p.beamLength;
          const w = toWorld(lx, rowY + (side * (p.depth - beamDepth)) / 2);
          beams.push({
            cx: w.x,
            cy: w.y,
            cz: z + beamHeight / 2,
            sx: p.beamLength,
            sy: beamDepth,
            sz: beamHeight,
            rot: r.rotation,
          });
        }
      }
    }
    if (!showPallets) continue;
    // Pallet: dibagi rata sepanjang bay, satu baris per level (termasuk level lantai).
    const slot = p.beamLength / p.palletsPerBayLevel;
    for (let lv = 0; lv < p.levels; lv++) {
      const z = lv === 0 ? 0 : lv * p.levelHeight + beamHeight;
      for (let b = 0; b < p.bays; b++) {
        for (let k = 0; k < p.palletsPerBayLevel; k++) {
          const lx = -halfLen + p.uprightWidth / 2 + b * p.beamLength + (k + 0.5) * slot;
          const w = toWorld(lx, rowY);
          const total = pallet.baseHeight + pallet.loadHeight;
          pallets.push({
            cx: w.x,
            cy: w.y,
            cz: z + total / 2,
            sx: Math.min(pallet.length, slot - 60),
            sy: Math.min(pallet.width, p.depth - 40),
            sz: total,
            rot: r.rotation,
          });
        }
      }
    }
  }
  return { uprights, beams, pallets };
}

function columnBox(c: ColumnObject): BoxInstance {
  return {
    cx: c.position.x,
    cy: c.position.y,
    cz: c.height / 2,
    sx: c.size,
    sy: c.size,
    sz: c.height,
    rot: 0,
  };
}

/**
 * Bentuk Mode Modeling. height 0 digambar sebagai bidang datar; lebih dari 0 ditarik jadi volume.
 * Titik sudah dalam koordinat dunia, jadi geometri dibuat apa adanya dan hanya digeser pada sumbu Z.
 */
function shapeMesh(s: ShapeObject, flat: boolean): THREE.Mesh | null {
  if (s.points.length < 3) return null;
  const path = new THREE.Shape(s.points.map((p) => new THREE.Vector2(p.x, p.y)));
  const geometry =
    s.height > 0
      ? new THREE.ExtrudeGeometry(path, { depth: s.height, bevelEnabled: false, curveSegments: 1 })
      : new THREE.ShapeGeometry(path);
  const material = shared<THREE.Material>(`shape|${s.color}|${flat}`, () =>
    flat
      ? new THREE.MeshBasicMaterial({ color: hex(s.color), transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      : new THREE.MeshLambertMaterial({ color: hex(s.color), side: THREE.DoubleSide }),
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.z = s.baseZ + (s.height > 0 ? 0 : 3);
  return mesh;
}

function areaPlane(a: AreaObject, material: THREE.Material): THREE.Mesh {
  const g = new THREE.PlaneGeometry(a.width, a.depth);
  const mesh = new THREE.Mesh(g, material);
  mesh.position.set(a.position.x, a.position.y, 2);
  mesh.rotation.z = (a.rotation * Math.PI) / 180;
  return mesh;
}

// ---- Build utama ----

export function buildScene(project: Project, opts: BuildOptions): SceneBuild {
  const group = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  const visible = (o: SceneObject): boolean => project.layers[o.layer].visible;
  const objects = allObjects(project).filter(visible);

  // Lantai: hanya di dalam dinding tertutup, supaya denah terbaca sebagai ruangan.
  const walls = objects.filter((o): o is WallObject => o.type === 'wall');
  for (const w of walls) {
    if (!w.closed || w.points.length < 3) continue;
    const path = new THREE.Shape(w.points.map((p) => new THREE.Vector2(p.x, p.y)));
    const mesh = new THREE.Mesh(
      new THREE.ShapeGeometry(path),
      shared('floor', () => new THREE.MeshBasicMaterial({ color: hex(COLOR.floor), side: THREE.DoubleSide })),
    );
    mesh.position.z = -10; // sedikit di bawah lantai supaya tidak beradu dengan objek
    disposables.push(mesh.geometry);
    group.add(mesh);
  }

  // Dinding. Di tampak atas digambar gelap supaya terbaca di atas tanah terang;
  // di tampak 3D dibuat tembus pandang supaya isi gudang tetap terlihat.
  const wallInstances = walls.flatMap(wallBoxes);
  const wallMat = opts.flat ? materialFor(COLOR.wall2d, true, 0.95) : materialFor(COLOR.wall, false, 0.2);
  const wallMesh = instancedBoxes(wallInstances, wallMat);
  if (wallMesh) group.add(track(wallMesh));

  // Kolom
  const columns = objects.filter((o): o is ColumnObject => o.type === 'column');
  const colMat = materialFor(COLOR.column, opts.flat);
  const colMesh = instancedBoxes(columns.map(columnBox), colMat);
  if (colMesh) group.add(track(colMesh));

  // Area (bidang tipis di lantai)
  for (const a of objects.filter((o): o is AreaObject => o.type === 'area')) {
    const mat = shared(
      `area|${a.kind}`,
      () =>
        new THREE.MeshBasicMaterial({
          color: hex(AREA_COLOR[a.kind]),
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
    );
    const plane = areaPlane(a, mat);
    disposables.push(plane.geometry);
    group.add(plane);
  }

  // Rack: semua bagian sejenis digabung jadi satu InstancedMesh supaya tetap ringan.
  const racks = objects.filter((o): o is RackObject => o.type === 'rack');
  const allUprights: BoxInstance[] = [];
  const allBeams: BoxInstance[] = [];
  const allPallets: BoxInstance[] = [];
  for (const r of racks) {
    const parts = rackBoxes(r, project.settings.pallet, opts.showPallets);
    allUprights.push(...parts.uprights);
    allBeams.push(...parts.beams);
    allPallets.push(...parts.pallets);
  }
  const frameMesh = instancedBoxes(allUprights, materialFor(COLOR.rackFrame, opts.flat));
  if (frameMesh) group.add(track(frameMesh));
  const beamMesh = instancedBoxes(allBeams, materialFor(COLOR.rackBeam, opts.flat));
  if (beamMesh) group.add(track(beamMesh));
  const palletMesh = instancedBoxes(allPallets, materialFor(COLOR.pallet, opts.flat));
  if (palletMesh) group.add(track(palletMesh));

  // Bentuk Mode Modeling (masing-masing punya warna sendiri, jadi tidak bisa di-instance).
  for (const s of objects.filter((o): o is ShapeObject => o.type === 'shape')) {
    const mesh = shapeMesh(s, opts.flat);
    if (!mesh) continue;
    disposables.push(mesh.geometry);
    group.add(mesh);
    // Garis tepi supaya bidang datar tetap terbaca di tampak atas.
    const edgeMat = lineMaterial(s.color);
    const loop = outlineLoop(s.points, s.baseZ + s.height + 2, edgeMat);
    disposables.push(loop.geometry);
    group.add(loop);
  }

  // Garis sorot objek terpilih, digambar di atas yang lain.
  if (opts.selection.size > 0) {
    const selMat = lineMaterial(COLOR.selection, true);
    for (const o of objects) {
      if (!opts.selection.has(o.id)) continue;
      const pts = objectOutline(o);
      if (pts.length < 2) continue;
      const z = Math.max(objectHeight(o), 60);
      const top = outlineLoop(pts, z, selMat);
      const bottom = outlineLoop(pts, 20, selMat);
      top.renderOrder = 10;
      bottom.renderOrder = 10;
      disposables.push(top.geometry, bottom.geometry);
      group.add(top, bottom);
    }
  }

  return {
    group,
    dispose() {
      for (const d of disposables) d.dispose();
      group.clear();
    },
  };
}

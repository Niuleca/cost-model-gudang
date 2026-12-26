// Tampilan 3D: kamera, render model, dan pengambilan (picking) objek di layar.
import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import { threeMaterial } from './materials.js';
import { jarakBebas } from './celah.js';

// Raycast dipercepat dengan BVH: tanpa ini, setiap gerakan mouse memeriksa semua segitiga
// (rak massal = ratusan ribu segitiga) sehingga alat terasa berat.
const BLOK_SNAP = 64;
// uji sinar vs kotak (metode slab), tanpa membuat objek baru
function sinarKenaKotak(r, x0, y0, z0, x1, y1, z1) {
  const o = r.origin;
  const d = r.direction;
  let tmin = -Infinity;
  let tmax = Infinity;
  const ax = [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]];
  for (const [oo, dd, lo, hi] of ax) {
    if (Math.abs(dd) < 1e-12) {
      if (oo < lo || oo > hi) return false;
      continue;
    }
    let t1 = (lo - oo) / dd;
    let t2 = (hi - oo) / dd;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return false;
  }
  return tmax >= 0;
}
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = function (raycaster, intersects) {
  const g = this.geometry;
  if (g && !g.boundsTree && g.attributes.position && g.attributes.position.count > 600) g.computeBoundsTree({ indirect: true });
  return acceleratedRaycast.call(this, raycaster, intersects);
};

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

const ORTHO_BACK = 3000;

export const THEME = {
  background: 0xeee8da, // kertas hangat
  face: 0xfbf7ee,
  faceSelected: 0xffc596,
  faceHover: 0xffd2a8,
  edge: 0x34363c, // garis tipis abu gelap
  edgeSelected: 0xff6a00,
  gridMinor: 0xdcd4c2,
  gridMajor: 0xc9bfa8,
  axisX: 0xd9483b,
  axisY: 0x2f9e6e,
  axisZ: 0x3566c8,
  preview: 0x1f2a44,
};

// cahaya dihaluskan antar-segitiga yang hampir sejajar (tubuh orang) tanpa menambah segitiga
function haluskanNormal(geo) {
  const p = geo.attributes.position.array;
  const n = geo.attributes.normal.array;
  const asli = Float32Array.from(n);
  const sama = new Map();
  for (let i = 0; i < p.length; i += 3) {
    const k = `${Math.round(p[i] * 2000)},${Math.round(p[i + 1] * 2000)},${Math.round(p[i + 2] * 2000)}`;
    const list = sama.get(k);
    if (list) list.push(i);
    else sama.set(k, [i]);
  }
  for (const list of sama.values()) {
    for (const i of list) {
      let x = 0, y = 0, z = 0;
      for (const j of list) {
        if (asli[i] * asli[j] + asli[i + 1] * asli[j + 1] + asli[i + 2] * asli[j + 2] < 0.45) continue;
        x += asli[j];
        y += asli[j + 1];
        z += asli[j + 2];
      }
      const l = Math.hypot(x, y, z) || 1;
      n[i] = x / l;
      n[i + 1] = y / l;
      n[i + 2] = z / l;
    }
  }
}

export class Viewer {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.rasioDasar());
    this.renderer.setClearColor(THEME.background);
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    this.scene = new THREE.Scene();
    this.buildBackdrop();
    // persp = kamera utama (posisi & arah). ortho mengikuti persp untuk proyeksi paralel.
    this.persp = new THREE.PerspectiveCamera(35, 1, 0.05, 5000);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2 * ORTHO_BACK);
    this.parallel = false;
    this.target = new THREE.Vector3(0, 0, 0);
    this.persp.position.set(14, -18, 12);
    this.persp.lookAt(this.target);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9ad94, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.6, -0.9, 1.4);
    this.scene.add(sun);
    this.sun = sun;
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-1, 0.7, 0.4);
    this.scene.add(fill);

    // worldGroup: grid + instance + model induk. Saat mengedit komponen, grup ini diberi matriks invers
    // instance sehingga geometri yang diedit berada di koordinat lokalnya sendiri.
    this.worldGroup = new THREE.Group();
    this.worldGroup.matrixAutoUpdate = false;
    this.scene.add(this.worldGroup);
    this.instGroup = new THREE.Group();
    this.worldGroup.add(this.instGroup);
    this.frameInv = new THREE.Matrix4();
    // penanda jenis titik snap instance (dihitung saat dibutuhkan dari instEntries)
    this.instPoints = { jenis: 'titik' };
    this.instMids = { jenis: 'tengah' };
    this.instEntries = [];
    this.instMeshes = [];
    this.faceMeGroups = [];
    this.defCache = new WeakMap();
    this.defById = new Map(); // id definisi -> geometri di kartu grafis (harus dibuang sendiri)
    this.showSoft = false; // tampilkan garis halus (putus-putus)

    this.buildGrid();

    this.modelGroup = new THREE.Group();
    this.scene.add(this.modelGroup);
    this.overlay = new THREE.Group(); // pratinjau alat
    this.scene.add(this.overlay);
    this.guideGroup = new THREE.Group(); // garis & titik bantu
    this.scene.add(this.guideGroup);
    this.guidesVisible = true;
    this.faceStyle = 'tekstur'; // tekstur | warna | garis | monokrom | rangka
    this.matGuide = new THREE.LineDashedMaterial({ color: 0x5b6b8c, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.8 });
    this.matGuideSel = new THREE.LineDashedMaterial({ color: 0xe8743b, dashSize: 0.25, gapSize: 0.18 });
    this.matGuidePt = new THREE.PointsMaterial({ color: 0x5b6b8c, size: 7, sizeAttenuation: false });
    this.matGuidePtSel = new THREE.PointsMaterial({ color: 0xe8743b, size: 9, sizeAttenuation: false });

    this.matFace = new THREE.MeshLambertMaterial({
      color: THEME.face,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    // lapisan transparan di atas bidang terpilih/disorot, warna aslinya tetap terlihat
    const tint = (color, opacity) =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
    this.matFaceSel = tint(0xff7a1a, 0.38);
    this.matFaceHover = tint(0xff9a4d, 0.22);
    this.matEdge = new THREE.LineBasicMaterial({ color: THEME.edge, transparent: true, opacity: 0.78 });
    this.matEdgeSoft = new THREE.LineDashedMaterial({ color: 0x8c93a3, dashSize: 0.05, gapSize: 0.05 });
    this.matEdgeSel = new THREE.LineBasicMaterial({ color: THEME.edgeSelected, depthTest: false });
    this.matFaded = new THREE.MeshLambertMaterial({ color: 0xd8d2c4, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    this.matEdgeFaded = new THREE.LineBasicMaterial({ color: 0x8c93a3, transparent: true, opacity: 0.35 });
    this.matBox = new THREE.LineBasicMaterial({ color: 0x2f6fc0, depthTest: false });
    this.matBoxSel = new THREE.LineBasicMaterial({ color: THEME.edgeSelected, depthTest: false });
    this.matBoxLocked = new THREE.LineBasicMaterial({ color: 0xc0392b, depthTest: false });
    this.matBoxEdit = new THREE.LineDashedMaterial({ color: 0x5d636b, dashSize: 0.2, gapSize: 0.12, depthTest: false });

    this.faceMeshes = new Map();
    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = true;

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
  }

  // latar: kubah langit di atas cakrawala, lantai putih/hitam di bawahnya (mengikuti arah pandang kamera)
  buildBackdrop() {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        zenith: { value: new THREE.Color(0x6fa3d8) },
        horizon: { value: new THREE.Color(0xdbe8f3) },
        ground: { value: new THREE.Color(0xf4f4f2) },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 zenith; uniform vec3 horizon; uniform vec3 ground; varying vec3 vDir;
        void main() {
          float h = normalize(vDir).z;
          vec3 sky = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55));
          vec3 c = h >= 0.0 ? sky : mix(ground, horizon, clamp(1.0 + h * 60.0, 0.0, 1.0) * 0.35);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
    });
    this.bgDome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    this.bgDome.renderOrder = -1000;
    this.bgDome.frustumCulled = false;
    this.bgDome.onBeforeRender = (_r, _s, cam) => {
      this.bgDome.position.copy(cam.position);
      this.bgDome.scale.setScalar(cam.isOrthographicCamera ? ORTHO_BACK * 1.5 : 1000);
      this.bgDome.updateMatrixWorld();
    };
    this.scene.add(this.bgDome);
    this.latar = 'langit-putih';
  }

  // jenis latar: 'langit-putih' | 'langit-hitam' | 'putih' | 'hitam' | 'krem'
  setBackdrop(jenis) {
    const L = {
      'langit-putih': { langit: true, lantai: 0xf4f4f2, minor: 0xe1e1de, major: 0xc8c8c4, edge: 0x1f2a44 },
      'langit-hitam': { langit: true, lantai: 0x16181c, minor: 0x2b2f36, major: 0x424852, edge: 0xc9d1db },
      putih: { langit: false, lantai: 0xffffff, minor: 0xe6e6e6, major: 0xcccccc, edge: 0x1f2a44 },
      hitam: { langit: false, lantai: 0x16181c, minor: 0x2b2f36, major: 0x424852, edge: 0xc9d1db },
      krem: { langit: false, lantai: 0xeee8da, minor: 0xdcd4c2, major: 0xc9bfa8, edge: 0x1f2a44 },
      abu: { langit: false, lantai: 0xd4d3ca, minor: 0xc6c5bc, major: 0xb4b3a9, edge: 0x2b3036 },
    };
    const t = L[jenis] || L['langit-putih'];
    this.latar = L[jenis] ? jenis : 'langit-putih';
    this.langit = t.langit;
    this.bgDome.visible = t.langit;
    this.bgDome.material.uniforms.ground.value.setHex(t.lantai);
    this.renderer.setClearColor(t.lantai);
    if (this.grid) {
      this.grid.children[0].material.color.setHex(t.minor);
      this.grid.children[1].material.color.setHex(t.major);
    }
    THEME.edge = t.edge;
    THEME.preview = t.edge;
    this.matEdge?.color.setHex(t.edge);
    this.gelap = t.lantai < 0x808080;
    this.render();
  }

  buildGrid() {
    const g = new THREE.Group();
    const size = 100;
    const minor = [];
    const major = [];
    for (let i = -size; i <= size; i++) {
      if (i === 0) continue;
      const arr = i % 5 === 0 ? major : minor;
      // dipecah per 5 m agar tidak hilang saat terpotong kamera di sebagian GPU
      for (let s = -size; s < size; s += 5) arr.push(s, i, 0, s + 5, i, 0, i, s, 0, i, s + 5, 0);
    }
    const mk = (arr, color) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
    };
    g.add(mk(minor, THEME.gridMinor));
    g.add(mk(major, THEME.gridMajor));
    // sedikit di bawah lantai agar tidak berkedip/menembus garis tepi bawah benda
    g.children[0].position.z = g.children[1].position.z = -0.004;
    const axis = (dir, from, to, color, putus = false) => {
      const arr = [];
      for (let k = from; k < to; k += 5) arr.push(...dir.map((d) => d * k), ...dir.map((d) => d * (k + 5)));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const l = new THREE.LineSegments(geo, putus ? new THREE.LineDashedMaterial({ color, dashSize: 0.5, gapSize: 0.4 }) : new THREE.LineBasicMaterial({ color }));
      if (putus) l.computeLineDistances();
      return l;
    };
    const sumbu = new THREE.Group();
    sumbu.add(axis([1, 0, 0], 0, size, THEME.axisX), axis([0, 1, 0], 0, size, THEME.axisY), axis([0, 0, 1], 0, size, THEME.axisZ));
    sumbu.add(axis([1, 0, 0], -size, 0, THEME.axisX, true), axis([0, 1, 0], -size, 0, THEME.axisY, true));
    g.add(sumbu);
    g.renderOrder = -1;
    this.grid = g;
    this.worldGroup.add(g);
  }

  resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
    this.render();
  }

  // kamera yang sedang dipakai untuk menggambar & memilih
  get camera() {
    return this.parallel ? this.ortho : this.persp;
  }

  setParallel(on) {
    this.parallel = !!on;
    this.render();
  }

  // ukuran pandangan paralel = ukuran pandangan perspektif pada jarak titik pusat, jadi skala tidak melompat
  syncOrtho() {
    const p = this.persp;
    p.updateMatrixWorld();
    const dist = p.position.distanceTo(this.target);
    const h = dist * Math.tan(THREE.MathUtils.degToRad(p.fov / 2));
    const a = (this.width || 1) / (this.height || 1);
    const o = this.ortho;
    o.left = -h * a;
    o.right = h * a;
    o.top = h;
    o.bottom = -h;
    const dir = p.position.clone().sub(this.target).normalize();
    o.position.copy(this.target).addScaledVector(dir, ORTHO_BACK);
    o.quaternion.copy(p.quaternion);
    o.updateProjectionMatrix();
    o.updateMatrixWorld();
  }

  // skala layar: meter per piksel di sekitar titik pusat
  pixelSize() {
    const dist = this.persp.position.distanceTo(this.target);
    return (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2))) / (this.height || 1);
  }

  get width() {
    return this.container.clientWidth;
  }

  get height() {
    return this.container.clientHeight;
  }

  // ---------- render model ----------
  rebuild(model, sel = { faces: new Set(), edges: new Set() }, hoverFace = null) {
    // semua bidang digabung per material (sedikit draw call = tetap lancar pada model besar);
    // userData.triFace memetakan nomor segitiga -> id bidang untuk memilih
    this.modelGroup.traverse((o) => o.geometry?.dispose());
    this.modelGroup.clear();
    this.faceMeshes.clear();
    const groups = new Map(); // material -> {pos, uv, tri}
    const selPos = [];
    const hovPos = [];
    const lepas = !this.sembunyiLepas;
    for (const f of lepas ? model.faces.values() : []) {
      const tris = model.triangulate(f);
      if (!tris.length) continue;
      const mat = threeMaterial(f.mat, this.matFace);
      const b = model.faceBasis(f);
      // koordinat tekstur sejajar sumbu dunia bila bidang tegak/datar, dalam meter
      const n = b.n;
      let u = Math.abs(n.z) > 0.999 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-n.y, n.x, 0).normalize();
      if (u.lengthSq() < 1e-9) u = b.u;
      const v = new THREE.Vector3().crossVectors(n, u).normalize();
      const k = 1 / (mat.userData.ukuran || 1);
      if (!groups.has(mat)) groups.set(mat, { pos: [], uv: [], tri: [] });
      const g = groups.get(mat);
      const over = sel.faces.has(f.id) ? selPos : f.id === hoverFace ? hovPos : null;
      for (const t of tris) {
        g.tri.push(f.id);
        for (const p of t) {
          g.pos.push(p.x, p.y, p.z);
          g.uv.push(p.dot(u) * k, p.dot(v) * k);
          if (over) over.push(p.x, p.y, p.z);
        }
      }
    }
    for (const [mat, g] of groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, this.look(mat));
      mesh.userData.triFace = g.tri;
      this.modelGroup.add(mesh);
      this.faceMeshes.set(mat, mesh);
    }
    for (const [arr, m] of [[selPos, this.matFaceSel], [hovPos, this.matFaceHover]]) {
      if (!arr.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const o = new THREE.Mesh(geo, m);
      o.renderOrder = 3;
      this.modelGroup.add(o);
    }
    const normal = [];
    const selected = [];
    const soft = [];
    for (const e of lepas ? model.edges.values() : []) {
      const a = model.pos(e.a);
      const b = model.pos(e.b);
      const arr = sel.edges.has(e.id) ? selected : e.soft ? soft : normal;
      arr.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const mk = (arr, mat, order) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const l = new THREE.LineSegments(geo, mat);
      l.renderOrder = order;
      return l;
    };
    if (normal.length) this.modelGroup.add(mk(normal, this.matEdge, 1));
    if (soft.length && this.showSoft) {
      const l = mk(soft, this.matEdgeSoft, 1);
      l.computeLineDistances();
      this.modelGroup.add(l);
    }
    if (selected.length) this.modelGroup.add(mk(selected, this.matEdgeSel, 2));
    if (this.bayangan?.aktif) this.terapkanBayangan();
    this.render();
  }

  // render dijadwalkan sekali per frame; matriks kamera langsung diperbarui agar picking akurat
  // ---------- sumbu gambar, bidang potong, bayangan, kabut ----------
  setSumbu(asal, sudut) {
    const s = this.grid.children[2];
    s.position.copy(asal);
    s.rotation.set(0, 0, sudut);
    s.updateMatrixWorld(true);
    this.render();
  }

  setPotongan(plane) {
    this.potongan = plane || null;
    this.renderer.clippingPlanes = plane ? [plane] : [];
    this.render();
  }

  // titik ini sudah dibuang oleh bidang potong
  terpotong(p) {
    return !!this.potongan && this.potongan.distanceToPoint(p) < -1e-4;
  }

  kena(objek) {
    const hits = this.raycaster.intersectObjects(objek, false);
    if (!this.potongan) return hits;
    const keep = this.raycaster.firstHitOnly;
    this.raycaster.firstHitOnly = false;
    const semua = this.raycaster.intersectObjects(objek, false).filter((h) => !this.terpotong(h.point));
    this.raycaster.firstHitOnly = keep;
    return semua;
  }

  // jam 6-18: matahari terbit di timur (+X), siang di selatan (-Y), terbenam di barat
  setBayangan({ aktif, jam = 10 }) {
    const berubah = !!this.bayangan?.aktif !== !!aktif;
    this.bayangan = { aktif: !!aktif, jam };
    this.renderer.shadowMap.enabled = !!aktif;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = !!aktif;
    if (berubah) {
      this.scene.traverse((o) => {
        for (const m of [].concat(o.material || [])) m.needsUpdate = true;
      });
    }
    this.terapkanBayangan();
    this.render();
  }

  terapkanBayangan() {
    const on = !!this.bayangan?.aktif;
    if (!on) {
      this.sun.position.set(0.6, -0.9, 1.4);
      this.sun.target.position.set(0, 0, 0);
      this.sun.target.updateMatrixWorld();
      if (this.alas) this.alas.visible = false;
      return;
    }
    const box = new THREE.Box3();
    for (const g of [this.modelGroup, this.instGroup]) {
      g.traverse((o) => {
        if (!o.isMesh) return;
        const tembus = [].concat(o.material).every((m) => m.transparent);
        o.castShadow = !tembus;
        o.receiveShadow = true;
      });
    }
    for (const e of this.instEntries || []) box.expandByPoint(e.c.clone().addScalar(e.r)).expandByPoint(e.c.clone().addScalar(-e.r));
    for (const m of this.faceMeshes.values()) box.expandByObject(m);
    if (box.isEmpty()) box.set(new THREE.Vector3(-20, -20, 0), new THREE.Vector3(20, 20, 5));
    const c = box.getCenter(new THREE.Vector3());
    const R = Math.max(10, box.getSize(new THREE.Vector3()).length() / 2);
    const t = Math.min(1, Math.max(0, (this.bayangan.jam - 6) / 12));
    const el = THREE.MathUtils.degToRad(6 + 64 * Math.sin(Math.PI * t));
    const az = Math.PI * t;
    const dir = new THREE.Vector3(Math.cos(el) * Math.cos(az), -Math.cos(el) * Math.sin(az), Math.sin(el));
    this.sun.position.copy(c).addScaledVector(dir, R * 2);
    this.sun.target.position.copy(c);
    this.sun.target.updateMatrixWorld();
    const cam = this.sun.shadow.camera;
    Object.assign(cam, { left: -R, right: R, top: R, bottom: -R, near: 0.5, far: R * 4 });
    cam.updateProjectionMatrix();
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    if (!this.alas) {
      this.alas = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.2 }));
      this.alas.receiveShadow = true;
      this.scene.add(this.alas);
    }
    this.alas.visible = true;
    this.alas.position.set(c.x, c.y, -0.006);
    this.alas.scale.set(R * 4, R * 4, 1);
  }

  setKabut({ aktif, jauh = 150 }) {
    this.kabut = { aktif: !!aktif, jauh };
    this.scene.fog = aktif ? new THREE.Fog(this.renderer.getClearColor(new THREE.Color()).getHex(), jauh * 0.2, jauh) : null;
    this.render();
  }

  // ---------- grup/komponen ----------
  setFrame(matrixInv) {
    this.frameInv.copy(matrixInv || new THREE.Matrix4());
    this.worldGroup.matrix.copy(this.frameInv);
    this.worldGroup.matrixWorldNeedsUpdate = true;
  }

  // geometri definisi (disimpan sementara per objek model)
  defGeometry(def, force = false) {
    let cached = this.defCache.get(def.model);
    const key = force || !cached ? JSON.stringify(def.model.toJSON()) : null;
    if (cached && (!key || cached.key === key)) return cached;
    // model dimuat ulang (mis. saat menggeser) tetapi isinya sama: pakai geometri yang sudah ada
    const lama = this.defById.get(def.id);
    if (lama && lama.key === key) {
      this.defCache.set(def.model, lama);
      return lama;
    }
    this.buangGeometri(lama);
    this.buangGeometri(cached);
    const m = def.model;
    const groups = new Map(); // mat -> {pos, uv}
    for (const f of m.faces.values()) {
      const tris = m.triangulate(f);
      if (!tris.length) continue;
      const k = f.mat || '';
      if (!groups.has(k)) groups.set(k, { pos: [], uv: [] });
      const g = groups.get(k);
      const n = m.faceNormal(f);
      let u = Math.abs(n.z) > 0.999 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-n.y, n.x, 0).normalize();
      if (u.lengthSq() < 1e-9) u = new THREE.Vector3(1, 0, 0);
      const v = new THREE.Vector3().crossVectors(n, u).normalize();
      const sc = 1 / ((k && threeMaterial(k, this.matFace).userData.ukuran) || 1);
      for (const t of tris) for (const p of t) {
        g.pos.push(p.x, p.y, p.z);
        g.uv.push(p.dot(u) * sc, p.dot(v) * sc);
      }
    }
    const pos = [];
    const uv = [];
    const geo = new THREE.BufferGeometry();
    const keys = [];
    for (const [k, g] of groups) {
      geo.addGroup(pos.length / 3, g.pos.length / 3, keys.length);
      keys.push(k);
      // satu per satu: push(...) meluap pada model sangat detail
      for (const x of g.pos) pos.push(x);
      for (const x of g.uv) uv.push(x);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    if (def.meta?.halus) haluskanNormal(geo);
    geo.computeBoundingSphere();
    const ep = [];
    const mids = [];
    const kotak = def.meta?.snap === 'kotak';
    for (const e of m.edges.values()) {
      if (e.soft && !this.showSoft) continue;
      const a = m.pos(e.a);
      const b = m.pos(e.b);
      ep.push(a.x, a.y, a.z, b.x, b.y, b.z);
      if (!kotak) mids.push(a.clone().add(b).multiplyScalar(0.5));
    }
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
    // komponen besar (orang, impor): titik snap cukup pojok kotak batas + tengah alas
    const bb = m.bounds();
    let verts;
    if (def.meta?.snap === 'kotak' && bb) {
      const { min: a, max: z } = bb;
      verts = [[a.x, a.y, a.z], [z.x, a.y, a.z], [z.x, z.y, a.z], [a.x, z.y, a.z], [a.x, a.y, z.z], [z.x, a.y, z.z], [z.x, z.y, z.z], [a.x, z.y, z.z], [(a.x + z.x) / 2, (a.y + z.y) / 2, a.z]].map((q) => new THREE.Vector3(...q));
    } else verts = [...m.verts.values()].map((x) => x.p.clone());
    const flat = (list) => {
      const a = new Float32Array(list.length * 3);
      list.forEach((p, i) => a.set([p.x, p.y, p.z], i * 3));
      return a;
    };
    // kotak batas per 64 titik: saat mencari snap, blok yang jauh dari sinar kursor dilewati
    const blok = (A) => {
      const n = Math.ceil(A.length / 3 / BLOK_SNAP);
      const B = new Float32Array(n * 6);
      for (let b = 0; b < n; b++) {
        const lo = [Infinity, Infinity, Infinity];
        const hi = [-Infinity, -Infinity, -Infinity];
        for (let i = b * BLOK_SNAP * 3; i < Math.min(A.length, (b + 1) * BLOK_SNAP * 3); i += 3)
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], A[i + k]);
            hi[k] = Math.max(hi[k], A[i + k]);
          }
        B.set([...lo, ...hi], b * 6);
      }
      return B;
    };
    const vArr = flat(verts);
    const mArr = flat(mids);
    const out = { key: key || JSON.stringify(m.toJSON()), geo, edgeGeo, keys, verts, mids, vArr, mArr, vBlok: blok(vArr), mBlok: blok(mArr), bounds: bb };
    this.defCache.set(def.model, out);
    this.defById.set(def.id, out);
    return out;
  }

  buangGeometri(g) {
    g?.geo.dispose();
    g?.edgeGeo.dispose();
  }

  forgetDef(model) {
    const g = this.defCache.get(model);
    this.defCache.delete(model);
    for (const [id, x] of this.defById) if (x === g) this.defById.delete(id);
    this.buangGeometri(g);
  }

  lupakanSemuaDef() {
    for (const g of this.defById.values()) this.buangGeometri(g);
    this.defById.clear();
    this.defCache = new WeakMap();
  }

  boxLines(b, mat) {
    const c = [];
    const { min: a, max: z } = b;
    const P = [
      [a.x, a.y, a.z], [z.x, a.y, a.z], [z.x, z.y, a.z], [a.x, z.y, a.z],
      [a.x, a.y, z.z], [z.x, a.y, z.z], [z.x, z.y, z.z], [a.x, z.y, z.z],
    ];
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) c.push(...P[i], ...P[j]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(c, 3));
    const l = new THREE.LineSegments(geo, mat);
    l.userData.own = true;
    if (mat.isLineDashedMaterial) l.computeLineDistances();
    l.renderOrder = 4;
    return l;
  }

  /**
   * Gambar instance & (saat mengedit komponen) model induk yang dipudarkan.
   * ctx: null | {instanceId, defId}
   */
  rebuildWorld(root, ctx, sel) {
    this.instGroup.traverse((o) => {
      if (o.userData.own) o.geometry?.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.instGroup.clear();
    this.instEntries = []; // untuk snap titik (dihitung saat dibutuhkan, bukan setiap refresh)
    this.instMeshes = [];
    this.faceMeGroups = [];
    const faded = !!ctx;
    // model induk dipudarkan ketika sedang mengedit di dalam komponen
    if (faded) {
      const pos = [];
      for (const f of root.faces.values()) for (const t of root.triangulate(f)) for (const p of t) pos.push(p.x, p.y, p.z);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, this.matFaded);
      mesh.userData.own = true;
      this.instGroup.add(mesh);
      const ep = [];
      for (const e of root.edges.values()) {
        const a = root.pos(e.a);
        const b = root.pos(e.b);
        ep.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
      const lines = new THREE.LineSegments(eg, this.matEdgeFaded);
      lines.userData.own = true;
      this.instGroup.add(lines);
    }
    const batches = new Map(); // def + warna -> {dg, mats, ids, Ms}
    for (const inst of root.instances.values()) {
      const def = root.defs.get(inst.defId);
      if (!def || (inst.hidden && !(ctx && ctx.instanceId === inst.id))) continue;
      if (this.tampak && !this.tampak(inst, def) && !(ctx && ctx.instanceId === inst.id)) continue;
      const M = new THREE.Matrix4().fromArray(inst.m);
      const editing = ctx && ctx.instanceId === inst.id;
      if (editing) {
        // instance yang sedang diedit digambar oleh modelGroup (lokal); di sini hanya kotak putus-putus
        const g = new THREE.Group();
        g.matrixAutoUpdate = false;
        g.matrix.copy(M);
        const b = def.model.bounds();
        if (b) g.add(this.boxLines(b, this.matBoxEdit));
        this.instGroup.add(g);
        continue;
      }
      const dg = this.defGeometry(def, ctx && ctx.defId === def.id);
      const F = new THREE.Matrix4().multiplyMatrices(this.frameInv, M);
      if (dg.bounds) {
        const { min: b0, max: b1 } = dg.bounds;
        const c = new THREE.Vector3().addVectors(b0, b1).multiplyScalar(0.5).applyMatrix4(F);
        const r = (new THREE.Vector3().subVectors(b1, b0).length() / 2) * F.getMaxScaleOnAxis();
        this.instEntries.push({ id: inst.id, F, dg, c, r });
      }
      let mats;
      if (faded) mats = this.matFaded;
      else {
        const base = inst.mat ? threeMaterial(inst.mat, this.matFace) : this.matFace;
        mats = dg.keys.map((k) => this.look(k ? threeMaterial(k, this.matFace) : base));
        if (def.meta?.jenis === 'tulisan') mats = mats.map((m) => this.diAtasLantai(m));
      }
      const selected = !faded && sel && sel.instances && sel.instances.has(inst.id);
      // orang (menghadap kamera) dan yang dipilih digambar sendiri; sisanya digabung (instancing)
      // instance yang dicerminkan (Balik Arah) digambar sendiri agar sisi depan/belakang & cahayanya benar
      if (def.meta?.faceMe || selected || M.determinant() < 0) {
        const g = new THREE.Group();
        g.matrixAutoUpdate = false;
        g.matrix.copy(M);
        if (def.meta?.faceMe) {
          g.userData.faceMe = M.clone();
          this.faceMeGroups.push(g);
        }
        const mesh = new THREE.Mesh(dg.geo, mats);
        mesh.userData.instanceId = inst.id;
        mesh.userData.matKeys = dg.keys;
        g.add(mesh);
        g.add(new THREE.LineSegments(dg.edgeGeo, faded ? this.matEdgeFaded : this.matEdge));
        if (!faded) this.instMeshes.push(mesh);
        if (selected && dg.bounds) {
          g.add(this.boxLines(dg.bounds, inst.locked ? this.matBoxLocked : this.matBoxSel));
          const o = new THREE.Mesh(dg.geo, this.matFaceSel);
          o.renderOrder = 3;
          g.add(o);
        }
        this.instGroup.add(g);
        continue;
      }
      const key = def.id + '|' + (inst.mat || '');
      if (!batches.has(key)) batches.set(key, { dg, mats, ids: [], Ms: [] });
      const bt = batches.get(key);
      bt.ids.push(inst.id);
      bt.Ms.push(M);
    }
    for (const bt of batches.values()) {
      const n = bt.ids.length;
      const mesh = new THREE.InstancedMesh(bt.dg.geo, bt.mats, n);
      const arr = new Float32Array(n * 16);
      bt.Ms.forEach((M, i) => {
        mesh.setMatrixAt(i, M);
        M.toArray(arr, i * 16);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.userData.instIds = bt.ids;
      mesh.userData.matKeys = bt.dg.keys;
      this.instGroup.add(mesh);
      if (!faded) this.instMeshes.push(mesh);
      // garis tepi semua salinan dalam satu draw call
      const lg = new THREE.InstancedBufferGeometry();
      lg.setAttribute('position', bt.dg.edgeGeo.getAttribute('position'));
      lg.setAttribute('instMat', new THREE.InstancedBufferAttribute(arr, 16));
      lg.instanceCount = n;
      const lines = new THREE.LineSegments(lg, this.instLineMat(faded ? this.matEdgeFaded : this.matEdge));
      lines.frustumCulled = false;
      lines.userData.own = true;
      this.instGroup.add(lines);
    }
    // definisi yang sudah tidak ada: bebaskan memorinya
    for (const [id, g] of this.defById) {
      if (root.defs.has(id)) continue;
      this.buangGeometri(g);
      this.defById.delete(id);
    }
    this.scene.updateMatrixWorld(true);
    if (this.bayangan?.aktif) this.terapkanBayangan();
    this.render();
  }

  // material garis untuk instancing; warna/opacity ikut material garis biasa (berbagi objek warna)
  instLineMat(src) {
    this.instLineMats = this.instLineMats || new Map();
    if (!this.instLineMats.has(src)) {
      const m = new THREE.ShaderMaterial({
        uniforms: { color: { value: src.color }, opacity: { value: src.opacity } },
        vertexShader: `#include <clipping_planes_pars_vertex>
          attribute mat4 instMat;
          void main() {
            vec4 mvPosition = modelViewMatrix * instMat * vec4(position, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            #include <clipping_planes_vertex>
          }`,
        fragmentShader: `#include <clipping_planes_pars_fragment>
          uniform vec3 color;
          uniform float opacity;
          void main() {
            #include <clipping_planes_fragment>
            gl_FragColor = vec4(color, opacity);
          }`,
        clipping: true,
        transparent: src.transparent,
        depthWrite: src.depthWrite,
        depthTest: src.depthTest,
      });
      this.instLineMats.set(src, m);
    }
    return this.instLineMats.get(src);
  }

  // id instance dari hasil raycast (mesh sendiri atau InstancedMesh)
  hitInstanceId(h) {
    const ud = h.object.userData;
    if (ud.instIds) return ud.instIds[h.instanceId];
    return ud.instanceId || null;
  }

  // instance terdekat di bawah kursor
  pickInstance(sx, sy) {
    if (!this.instMeshes.length) return null;
    this.scene.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndc(sx, sy), this.camera);
    const hits = this.kena(this.instMeshes);
    if (!hits.length) return null;
    const h = hits[0];
    const keys = h.object.userData.matKeys;
    const matKey = keys && h.face ? keys[h.face.materialIndex] ?? '' : '';
    // arah bidang yang kena, dalam koordinat dunia (untuk busur derajat alat Putar, dsb.)
    let normal = null;
    if (h.face) {
      const M = h.object.matrixWorld.clone();
      if (h.object.isInstancedMesh && h.instanceId !== undefined) {
        const I = new THREE.Matrix4();
        h.object.getMatrixAt(h.instanceId, I);
        M.multiply(I);
      }
      normal = h.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(M)).normalize();
      // bulatkan ke sumbu bila hampir sejajar sumbu
      for (const k of ['x', 'y', 'z']) {
        if (Math.abs(normal[k]) > 1 - 1e-6) {
          const sgn = Math.sign(normal[k]);
          normal.set(0, 0, 0)[k] = sgn;
        }
      }
    }
    return { instanceId: this.hitInstanceId(h), point: h.point.clone(), distance: h.distance, matKey, normal };
  }

  // daftar lengkap titik snap instance (untuk pemeriksaan; pemilihan memakai pickInstanceVertex)
  instSnapList(mids = false) {
    const out = [];
    for (const e of this.instEntries || []) for (const p of mids ? e.dg.mids : e.dg.verts) out.push({ p: p.clone().applyMatrix4(e.F), instanceId: e.id });
    return out;
  }

  pickInstanceVertex(sx, sy, px = 12, exclude = null, list = this.instPoints) {
    const mids = list === this.instMids;
    const ray = this.ray(sx, sy);
    const o = ray.origin;
    const dir = ray.direction;
    const fwd = this.camera.getWorldDirection(new THREE.Vector3());
    const tan = Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2));
    const H = this.height || 1;
    const orthoPx = (this.ortho.top - this.ortho.bottom) / H;
    const cand = [];
    const q = new THREE.Vector3();
    for (const e of this.instEntries || []) {
      if (exclude && exclude.has(e.id)) continue;
      // saring cepat: hanya instance yang bola batasnya dekat garis pandang kursor
      const perPx = this.parallel ? orthoPx : (2 * Math.max(0.01, e.c.clone().sub(this.persp.position).dot(fwd)) * tan) / H;
      if (ray.distanceToPoint(e.c) > e.r + px * perPx) continue;
      // saring kedua: kotak batas di ruang lokal (rak panjang punya bola batas yang sangat besar)
      let lr = null;
      let pad0 = 0;
      if (e.dg.bounds) {
        if (!e.Fi) e.Fi = new THREE.Matrix4().copy(e.F).invert();
        const farPx = this.parallel ? orthoPx : (2 * (e.c.clone().sub(this.persp.position).dot(fwd) + e.r) * tan) / H;
        const pad = (px * 1.5 * farPx) / Math.max(1e-6, e.F.getMaxScaleOnAxis());
        const box = new THREE.Box3(e.dg.bounds.min.clone(), e.dg.bounds.max.clone()).expandByScalar(pad);
        lr = ray.clone().applyMatrix4(e.Fi);
        if (!lr.intersectsBox(box) && !box.containsPoint(lr.origin)) continue;
        pad0 = pad;
      }
      // saring per titik dengan hitungan biasa (jarak ke sinar kursor), tanpa proyeksi ke layar
      const A = mids ? e.dg.mArr : e.dg.vArr;
      const m = e.F.elements;
      const ppx = px * 1.5;
      const BL = mids ? e.dg.mBlok : e.dg.vBlok;
      for (let i = 0; i < A.length; i += 3) {
        if (lr && i % (BLOK_SNAP * 3) === 0) {
          const b = (i / (BLOK_SNAP * 3)) * 6;
          if (!sinarKenaKotak(lr, BL[b] - pad0, BL[b + 1] - pad0, BL[b + 2] - pad0, BL[b + 3] + pad0, BL[b + 4] + pad0, BL[b + 5] + pad0)) {
            i += BLOK_SNAP * 3 - 3;
            continue;
          }
        }
        const x = A[i], y = A[i + 1], z = A[i + 2];
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12] - o.x;
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13] - o.y;
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14] - o.z;
        const t = wx * dir.x + wy * dir.y + wz * dir.z;
        if (t <= 0 && !this.parallel) continue;
        const d2 = wx * wx + wy * wy + wz * wz - t * t;
        const tol = this.parallel ? ppx * orthoPx : ppx * (2 * t * tan) / H;
        if (d2 > tol * tol) continue;
        q.set(wx + o.x, wy + o.y, wz + o.z);
        const s = this.toScreen(q);
        if (s.behind) continue;
        const d = Math.hypot(s.x - sx, s.y - sy);
        if (d < px) cand.push({ d, point: q.clone(), instanceId: e.id });
      }
    }
    if (!cand.length) return null;
    cand.sort((a, b) => a.d - b.d);
    // uji tertutup-tidaknya hanya untuk beberapa kandidat terdekat
    for (let i = 0; i < Math.min(cand.length, 6); i++) if (!this.terpotong(cand[i].point) && !this.occluded(cand[i].point)) return cand[i];
    return null;
  }

  // material sesuai gaya tampilan bidang + mode X-ray
  look(mat) {
    const m = this.faceStyle === 'tekstur' ? mat : this.styleOf(mat, this.faceStyle);
    return this.xray ? this.xrayOf(m) : m;
  }

  styleOf(mat, st) {
    this.styleCache = this.styleCache || new Map();
    const key = st === 'warna' ? mat.uuid + ':warna' : st;
    if (!this.styleCache.has(key)) {
      const base = { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
      let x;
      if (st === 'warna') {
        x = mat.clone();
        x.map = null;
        if (mat.userData.warna) x.color = new THREE.Color(mat.userData.warna);
      } else if (st === 'garis') x = new THREE.MeshBasicMaterial({ ...base, color: 0xffffff });
      else if (st === 'monokrom') x = new THREE.MeshLambertMaterial({ ...base, color: 0xe4e1da });
      else if (st === 'orientasi') {
        // sisi depan putih, sisi belakang biru (seperti pemeriksaan "face orientation")
        x = new THREE.MeshLambertMaterial({ ...base, color: 0xf7f5f0 });
        x.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( gl_FrontFacing ? diffuse : vec3( 0.36, 0.5, 0.78 ), opacity );');
        };
        x.customProgramCacheKey = () => 'esa-orientasi';
      }
      else x = new THREE.MeshBasicMaterial({ ...base, visible: false }); // rangka (wireframe)
      x.userData = { ...mat.userData };
      this.styleCache.set(key, x);
    }
    return this.styleCache.get(key);
  }

  // ---------- garis bantu ----------
  rebuildGuides(model, sel = new Set()) {
    for (const c of this.guideGroup.children) c.geometry?.dispose();
    this.guideGroup.clear();
    if (!this.guidesVisible) return this.render();
    const pts = [];
    const ptsSel = [];
    for (const g of model.guides.values()) {
      const on = sel.has(g.id);
      if (g.kind === 'point') {
        (on ? ptsSel : pts).push(g.p.x, g.p.y, g.p.z);
        continue;
      }
      const a = g.p.clone().addScaledVector(g.dir, -500);
      const b = g.p.clone().addScaledVector(g.dir, 500);
      const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
      const l = new THREE.Line(geo, on ? this.matGuideSel : this.matGuide);
      l.computeLineDistances();
      l.renderOrder = 2;
      this.guideGroup.add(l);
    }
    for (const [arr, mat] of [[pts, this.matGuidePt], [ptsSel, this.matGuidePtSel]]) {
      if (!arr.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      this.guideGroup.add(new THREE.Points(geo, mat));
    }
    this.render();
  }

  // garis/titik bantu di bawah kursor
  pickGuide(model, sx, sy, px = 7) {
    if (!this.guidesVisible) return null;
    const ray = this.ray(sx, sy);
    let best = null;
    for (const g of model.guides.values()) {
      const p = g.kind === 'point' ? g.p : closestOnLineToRay(g.p, g.dir, ray).point;
      const s = this.toScreen(p);
      if (s.behind) continue;
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < px && (!best || d < best.d)) best = { id: g.id, d, point: p.clone(), kind: g.kind };
    }
    return best;
  }

  // komponen "menghadap kamera" (siluet orang) diputar di sumbu Z-nya sendiri ke arah kamera
  updateFaceMe(camera = this.camera) {
    if (!this.faceMeGroups.length) return;
    const camW = camera.position.clone().applyMatrix4(new THREE.Matrix4().copy(this.frameInv).invert());
    const R = new THREE.Matrix4();
    for (const g of this.faceMeGroups) {
      const M = g.userData.faceMe;
      const o = new THREE.Vector3().setFromMatrixPosition(M);
      let want = this.parallel ? camera.getWorldDirection(new THREE.Vector3()).negate() : camW.clone().sub(o);
      want.z = 0;
      if (want.lengthSq() < 1e-9) continue;
      want.normalize();
      const fwd = new THREE.Vector3(0, -1, 0).transformDirection(M);
      fwd.z = 0;
      if (fwd.lengthSq() < 1e-9) continue;
      fwd.normalize();
      const ang = Math.atan2(fwd.x * want.y - fwd.y * want.x, fwd.dot(want));
      g.matrix.copy(M).multiply(R.makeRotationZ(ang));
      g.matrixWorldNeedsUpdate = true;
    }
    this.scene.updateMatrixWorld();
  }

  // gambar pandangan saat ini ke kanvas baru (untuk ekspor gambar / cetak)
  renderToCanvas(pixelRatio = 2) {
    const w = this.width;
    const h = this.height;
    const pr = this.renderer.getPixelRatio();
    this.syncOrtho();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
    const out = document.createElement('canvas');
    out.width = this.canvas.width;
    out.height = this.canvas.height;
    out.getContext('2d').drawImage(this.canvas, 0, 0);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.render();
    return out;
  }

  // tulisan di lantai: selalu menang dari bidang di bawahnya, supaya tidak pecah-pecah dilihat dari jauh
  diAtasLantai(mat) {
    this.atasCache = this.atasCache || new Map();
    if (!this.atasCache.has(mat.uuid)) {
      const x = mat.clone();
      x.polygonOffset = true;
      x.polygonOffsetFactor = -1;
      x.polygonOffsetUnits = -4;
      this.atasCache.set(mat.uuid, x);
    }
    return this.atasCache.get(mat.uuid);
  }

  // versi tembus pandang dari sebuah material (mode X-ray)
  xrayOf(mat) {
    this.xrayCache = this.xrayCache || new Map();
    if (!this.xrayCache.has(mat.uuid)) {
      const x = mat.clone();
      x.transparent = true;
      x.opacity = Math.min(mat.opacity, 0.45);
      x.depthWrite = false;
      this.xrayCache.set(mat.uuid, x);
    }
    return this.xrayCache.get(mat.uuid);
  }

  render() {
    this.persp.updateMatrixWorld();
    this.syncOrtho();
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.adaptResolution();
      this.updateFaceMe();
      this.renderer.render(this.scene, this.camera);
      this.onAfterRender?.();
    });
  }

  // Saat orbit/geser/zoom: bila kartu grafis tidak sanggup (gambar < ~25 fps), resolusi diturunkan
  // sementara supaya gerakan tetap mulus; begitu berhenti, gambar kembali tajam.
  // nama kartu grafis yang dipakai WebGL; software = digambar oleh prosesor (lambat)
  gpuInfo() {
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      return { name, software: /swiftshader|llvmpipe|software|basic render/i.test(name) };
    } catch {
      return { name: 'tidak diketahui', software: false };
    }
  }

  // Gambar diperhalus dengan resolusi 2x lalu diperkecil: garis jadi tipis dan mulus.
  // Tanpa kartu grafis (digambar prosesor) tetap resolusi layar agar tidak berat.
  rasioDasar() {
    const dpr = window.devicePixelRatio || 1;
    if (this.perangkatLunak === undefined) {
      if (!this.renderer) return dpr;
      this.perangkatLunak = !!this.gpuInfo().software;
    }
    return this.perangkatLunak ? dpr : Math.max(dpr, 2);
  }

  navTick() {
    const now = performance.now();
    if (!this.navigating) {
      this.navigating = true;
      this.navSlow = 0;
      this.navLast = 0;
    }
    clearTimeout(this.navTimer);
    this.navTimer = setTimeout(() => this.navEnd(), 220);
    return now;
  }
  navEnd() {
    this.navigating = false;
    const base = this.rasioDasar();
    if (this.renderer.getPixelRatio() !== base) {
      this.renderer.setPixelRatio(base);
      this.render();
    }
  }
  adaptResolution() {
    if (!this.navigating) return;
    const now = performance.now();
    const dt = this.navLast ? now - this.navLast : 0;
    this.navLast = now;
    if (dt <= 0 || dt > 250) return; // jeda karena mouse diam, bukan karena lambat
    this.navSlow = dt > 40 ? this.navSlow + 1 : Math.max(0, this.navSlow - 1);
    const base = this.rasioDasar();
    const pr = this.renderer.getPixelRatio();
    if (this.navSlow >= 3 && pr > base * 0.4) {
      this.renderer.setPixelRatio(Math.max(base * 0.4, pr * 0.7));
      this.navSlow = 0;
    }
  }

  // gambar denah (atas + paralel) sebagai PNG, lalu kamera dikembalikan seperti semula.
  // labels: [{p: Vector3, text}] digambar sebagai nomor di atas gambar.
  // kotak {x0,y0,x1,y1}: hanya bagian denah ini yang diambil (gambar dipotong pas di tepinya).
  snapshotPlan(model, labels = [], pixelRatio = 2, kotak = null) {
    const saved = { pos: this.persp.position.clone(), target: this.target.clone(), parallel: this.parallel, pr: this.renderer.getPixelRatio() };
    this.parallel = true;
    const top = new THREE.Vector3(0, -0.0005, 1).normalize();
    const dist = this.persp.position.distanceTo(this.target);
    this.persp.position.copy(this.target).addScaledVector(top, dist);
    this.persp.lookAt(this.target);
    this.zoomExtents(kotak ? { bounds: () => ({ min: new THREE.Vector3(kotak.x0, kotak.y0, 0), max: new THREE.Vector3(kotak.x1, kotak.y1, 0) }) } : model);
    this.syncOrtho();
    const w = this.width;
    const h = this.height;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    // denah untuk Excel selalu berlatar terang
    const domeVis = this.bgDome.visible;
    const clear = this.renderer.getClearColor(new THREE.Color());
    this.bgDome.visible = false;
    this.renderer.setClearColor(0xffffff);
    this.renderer.render(this.scene, this.ortho);
    this.bgDome.visible = domeVis;
    this.renderer.setClearColor(clear);
    const out = document.createElement('canvas');
    const k = this.canvas.width / w;
    let ox = 0;
    let oy = 0;
    out.width = this.canvas.width;
    out.height = this.canvas.height;
    if (kotak) {
      const a = this.toScreen(new THREE.Vector3(kotak.x0, kotak.y1, 0));
      const b = this.toScreen(new THREE.Vector3(kotak.x1, kotak.y0, 0));
      ox = Math.max(0, Math.floor(Math.min(a.x, b.x) * k));
      oy = Math.max(0, Math.floor(Math.min(a.y, b.y) * k));
      out.width = Math.max(1, Math.min(this.canvas.width - ox, Math.ceil(Math.abs(b.x - a.x) * k)));
      out.height = Math.max(1, Math.min(this.canvas.height - oy, Math.ceil(Math.abs(b.y - a.y) * k)));
    }
    const g = out.getContext('2d');
    g.drawImage(this.canvas, -ox, -oy);
    g.font = `600 ${Math.round(12 * k)}px "Segoe UI", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const l of labels) {
      const sc = this.toScreen(l.p);
      const x = sc.x * k - ox;
      const y = sc.y * k - oy;
      const r = Math.max(10 * k, g.measureText(l.text).width / 2 + 5 * k);
      g.fillStyle = 'rgba(29,36,54,0.88)';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.fillText(l.text, x, y + k * 0.5);
    }
    const dataUrl = out.toDataURL('image/png');
    // kembalikan kamera & ukuran
    this.renderer.setPixelRatio(saved.pr);
    this.renderer.setSize(w, h, false);
    this.persp.position.copy(saved.pos);
    this.target.copy(saved.target);
    this.persp.lookAt(this.target);
    this.parallel = saved.parallel;
    this.render();
    return { dataUrl, canvas: out, width: out.width / pixelRatio, height: out.height / pixelRatio };
  }

  // ---------- pratinjau ----------
  clearOverlay() {
    for (const c of this.overlay.children) c.geometry?.dispose();
    this.overlay.clear();
  }

  addLine(points, color = THEME.preview, dashed = false) {
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color, dashSize: 0.15, gapSize: 0.1, depthTest: false })
      : new THREE.LineBasicMaterial({ color, depthTest: false });
    const line = new THREE.Line(geo, mat);
    if (dashed) line.computeLineDistances();
    line.renderOrder = 10;
    this.overlay.add(line);
    return line;
  }

  // banyak persegi denah (pratinjau rak/blok) dalam satu mesh + satu garis
  addRects(rects, color = 0x2f6fc0, opacity = 0.35, z = 0.03) {
    if (!rects.length) return;
    const pos = [];
    const lin = [];
    for (const r of rects) {
      const a = [r.x0, r.y0];
      const b = [r.x1, r.y0];
      const c = [r.x1, r.y1];
      const d = [r.x0, r.y1];
      for (const q of [a, b, c, a, c, d]) pos.push(q[0], q[1], z);
      for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) lin.push(p[0], p[1], z, q[0], q[1], z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthTest: false }));
    mesh.renderOrder = 9;
    this.overlay.add(mesh);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lin, 3));
    const l = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color, depthTest: false }));
    l.renderOrder = 10;
    this.overlay.add(l);
  }

  addPolygon(points, color = 0xff9a4d, opacity = 0.25) {
    if (points.length < 3) return;
    const geo = new THREE.BufferGeometry();
    const pos = [];
    for (let i = 1; i < points.length - 1; i++) {
      for (const p of [points[0], points[i], points[i + 1]]) pos.push(p.x, p.y, p.z);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthTest: false })
    );
    mesh.renderOrder = 9;
    this.overlay.add(mesh);
  }

  // ---------- konversi koordinat ----------
  ndc(sx, sy) {
    return new THREE.Vector2((sx / this.width) * 2 - 1, -(sy / this.height) * 2 + 1);
  }

  ray(sx, sy) {
    this.raycaster.setFromCamera(this.ndc(sx, sy), this.camera);
    return this.raycaster.ray.clone();
  }

  toScreen(p) {
    const v = p.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height, behind: v.z > 1 || v.z < -1 };
  }

  // bidang aktif di bawah kursor (null bila tertutup instance komponen)
  pickFace(sx, sy) {
    this.raycaster.setFromCamera(this.ndc(sx, sy), this.camera);
    const hits = this.kena([...this.faceMeshes.values(), ...this.instMeshes]);
    if (!hits.length || !hits[0].object.userData.triFace) return null;
    return { faceId: hits[0].object.userData.triFace[hits[0].faceIndex], point: hits[0].point.clone(), distance: hits[0].distance };
  }

  // jarak bebas dari permukaan di bawah kursor ke benda terdekat di depannya
  jarakBebas(sx, sy) {
    this.scene.updateMatrixWorld();
    return jarakBebas([...this.faceMeshes.values(), ...this.instMeshes], this.ray(sx, sy));
  }

  // apakah titik p tertutup bidang lain dari sudut pandang kamera
  occluded(p) {
    if (this.xray || this.faceStyle === 'rangka') return false;
    let origin;
    let dir;
    if (this.parallel) {
      dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.ortho.quaternion);
      origin = p.clone().addScaledVector(dir, -ORTHO_BACK);
    } else {
      origin = this.persp.position.clone();
      dir = p.clone().sub(origin).normalize();
    }
    const dist = origin.distanceTo(p);
    this.raycaster.set(origin, dir);
    const hits = this.kena([...this.faceMeshes.values(), ...this.instMeshes]);
    const tol = Math.max(1e-3, this.persp.position.distanceTo(p) * 1e-3);
    return hits.length > 0 && hits[0].distance < dist - tol;
  }

  pickVertex(model, sx, sy, px = 12, exclude = null) {
    let best = null;
    if (this.sembunyiLepas) return null;
    for (const v of model.verts.values()) {
      if (exclude && exclude.has(v.id)) continue;
      if (this.terpotong(v.p)) continue;
      const s = this.toScreen(v.p);
      if (s.behind) continue;
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < px && (!best || d < best.d)) {
        if (this.occluded(v.p)) continue;
        best = { id: v.id, d, point: v.p.clone() };
      }
    }
    return best;
  }

  pickEdge(model, sx, sy, px = 7, exclude = null) {
    let best = null;
    if (this.sembunyiLepas) return null;
    for (const e of model.edges.values()) {
      if (exclude && (exclude.has(e.a) || exclude.has(e.b))) continue;
      if (e.soft && !this.showSoft) continue;
      const a = model.pos(e.a);
      const b = model.pos(e.b);
      const sa = this.toScreen(a);
      const sb = this.toScreen(b);
      if (sa.behind || sb.behind) continue;
      const t = segParam(sa, sb, sx, sy);
      const qx = sa.x + (sb.x - sa.x) * t;
      const qy = sa.y + (sb.y - sa.y) * t;
      const d = Math.hypot(qx - sx, qy - sy);
      if (d < px && (!best || d < best.d)) {
        // titik terdekat di garis 3D terhadap sinar mouse
        const p = closestOnSegmentToRay(a, b, this.ray(sx, sy));
        if (this.terpotong(p) || this.occluded(p)) continue;
        best = { id: e.id, d, point: p, a, b };
      }
    }
    return best;
  }

  // ---------- kamera ----------
  // putar pandangan mengelilingi titik poros (titik di bawah kursor saat mulai menyeret); tanpa poros = target
  orbit(dx, dy, pivot = null) {
    this.navTick();
    const piv = pivot || this.target;
    const Z = new THREE.Vector3(0, 0, 1);
    const pos = this.persp.position.clone().sub(piv).applyAxisAngle(Z, -dx * 0.006);
    const tgt = this.target.clone().sub(piv).applyAxisAngle(Z, -dx * 0.006);
    const dir = tgt.clone().sub(pos);
    const right = new THREE.Vector3().crossVectors(dir, Z);
    if (right.lengthSq() > 1e-12 && dy) {
      right.normalize();
      // tidak boleh melewati titik tepat di atas/bawah: sudut dikecilkan sampai pas
      // seret ke atas = pandangan ikut naik (kamera turun), seperti memutar benda dengan tangan
      let a = -dy * 0.006 * (this.balikOrbit ? -1 : 1);
      for (let k = 0; k < 8; k++) {
        const p2 = dir.clone().applyAxisAngle(right, a).angleTo(Z);
        if (p2 > 0.02 && p2 < Math.PI - 0.02) break;
        a = k === 7 ? 0 : a / 2;
      }
      pos.applyAxisAngle(right, a);
      tgt.applyAxisAngle(right, a);
    }
    this.persp.position.copy(piv).add(pos);
    this.target.copy(piv).add(tgt);
    this.persp.up.set(0, 0, 1);
    this.persp.lookAt(this.target);
    this.render();
  }

  // titik poros orbit: benda di bawah kursor, lalu lantai, lalu target
  orbitPivot(sx, sy) {
    this.scene.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndc(sx, sy), this.camera);
    const hits = this.kena([...this.faceMeshes.values(), ...this.instMeshes]);
    if (hits.length) return hits[0].point.clone();
    const g = this.ray(sx, sy).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
    const d = this.persp.position.distanceTo(this.target);
    if (g && g.distanceTo(this.persp.position) < Math.max(200, d * 4)) return g;
    return this.target.clone();
  }

  // geser pandangan. anchor = titik yang "dipegang" (benda/lantai di bawah kursor saat mulai menyeret):
  // titik itu tetap menempel di bawah kursor, seperti menggeser kertas dengan tangan.
  pan(dx, dy, anchor = null) {
    this.navTick();
    const q = this.persp.quaternion;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    let dist = this.persp.position.distanceTo(this.target);
    if (anchor && !this.parallel) {
      const depth = anchor.clone().sub(this.persp.position).dot(fwd);
      if (depth > 0.05) dist = depth;
    }
    const scale = (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2))) / this.height;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const move = right.multiplyScalar(-dx * scale).add(up.multiplyScalar(dy * scale));
    this.persp.position.add(move);
    this.target.add(move);
    this.persp.lookAt(this.target);
    this.render();
  }

  // zoom ke arah kursor
  zoom(factor, sx, sy) {
    this.navTick();
    let p = null;
    if (sx !== undefined) {
      const hit = this.pickFace(sx, sy);
      if (hit) p = hit.point;
      else {
        const ray = this.ray(sx, sy);
        const g = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
        if (g && g.distanceTo(this.persp.position) < 2000) p = g;
      }
    }
    if (!p) p = this.target.clone();
    const camDist = this.persp.position.distanceTo(p);
    if (factor < 1 && camDist < 0.2) return;
    this.persp.position.sub(p).multiplyScalar(factor).add(p);
    this.target.sub(p).multiplyScalar(factor).add(p);
    this.persp.lookAt(this.target);
    this.render();
  }

  // perbesar ke area layar (cx, cy) dengan faktor f (< 1 = mendekat)
  zoomToScreen(cx, cy, f) {
    const hit = this.pickFace(cx, cy);
    let p = hit ? hit.point : this.ray(cx, cy).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
    const fwd = this.target.clone().sub(this.persp.position).normalize();
    if (!p || p.distanceTo(this.persp.position) > 3000) {
      // titik di bidang tegak lurus pandangan, sejauh titik pusat
      const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(fwd, this.target);
      p = this.ray(cx, cy).intersectPlane(pl, new THREE.Vector3()) || this.target.clone();
    }
    const depth = Math.max(0.2, p.clone().sub(this.persp.position).dot(fwd));
    this.target.copy(p);
    this.persp.position.copy(p).addScaledVector(fwd, -Math.max(0.2, depth * f));
    this.persp.lookAt(this.target);
    this.render();
  }

  zoomExtents(model) {
    const b = model.bounds();
    const min = b ? b.min : new THREE.Vector3(-5, -5, 0);
    const max = b ? b.max : new THREE.Vector3(5, 5, 3);
    const center = min.clone().add(max).multiplyScalar(0.5);
    const radius = Math.max(1, min.distanceTo(max) / 2);
    const dir = this.persp.position.clone().sub(this.target).normalize();
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(this.persp.fov / 2)) * 1.1;
    this.target.copy(center);
    this.persp.position.copy(center).add(dir.multiplyScalar(dist));
    this.persp.lookAt(this.target);
    this.render();
  }

  setView(name, model) {
    const dirs = {
      iso: new THREE.Vector3(0.62, -0.78, 0.6),
      atas: new THREE.Vector3(0, -0.0005, 1),
      depan: new THREE.Vector3(0, -1, 0.0001),
      kanan: new THREE.Vector3(1, 0, 0.0001),
      belakang: new THREE.Vector3(0, 1, 0.0001),
      kiri: new THREE.Vector3(-1, 0, 0.0001),
    };
    const dist = this.persp.position.distanceTo(this.target);
    this.persp.position.copy(this.target).add(dirs[name].clone().normalize().multiplyScalar(dist));
    this.persp.lookAt(this.target);
    this.zoomExtents(model);
  }
}

function segParam(a, b, x, y) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-9) return 0;
  return Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / l2));
}

// Titik pada garis tak hingga (p0 + t*dir) yang paling dekat dengan sinar
export function closestOnLineToRay(p0, dir, ray) {
  const d1 = dir.clone().normalize();
  const d2 = ray.direction;
  const r = p0.clone().sub(ray.origin);
  const a = 1;
  const b = d1.dot(d2);
  const c = 1;
  const d = d1.dot(r);
  const e = d2.dot(r);
  const den = a * c - b * b;
  if (Math.abs(den) < 1e-9) return { point: p0.clone(), t: 0 };
  const t = (b * e - c * d) / den;
  return { point: p0.clone().add(d1.multiplyScalar(t)), t };
}

export function closestOnSegmentToRay(a, b, ray) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const { t } = closestOnLineToRay(a, dir, ray);
  const tc = Math.min(len, Math.max(0, t));
  return a.clone().add(dir.normalize().multiplyScalar(tc));
}

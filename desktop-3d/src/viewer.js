// Tampilan 3D: kamera, render model, dan pengambilan (picking) objek di layar.
import * as THREE from 'three';
import { threeMaterial } from './materials.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

const ORTHO_BACK = 3000;

export const THEME = {
  background: 0xeee8da, // kertas hangat
  face: 0xfbf7ee,
  faceSelected: 0xffc596,
  faceHover: 0xffd2a8,
  edge: 0x1f2a44, // tinta biru tua
  edgeSelected: 0xff6a00,
  gridMinor: 0xdcd4c2,
  gridMajor: 0xc9bfa8,
  axisX: 0xd9483b,
  axisY: 0x2f9e6e,
  axisZ: 0x3566c8,
  preview: 0x1f2a44,
};

export class Viewer {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio || 1);
    this.renderer.setClearColor(THEME.background);
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    this.scene = new THREE.Scene();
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
    this.instPoints = [];
    this.instMeshes = [];
    this.defCache = new WeakMap();

    this.buildGrid();

    this.modelGroup = new THREE.Group();
    this.scene.add(this.modelGroup);
    this.overlay = new THREE.Group(); // pratinjau alat
    this.scene.add(this.overlay);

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
    this.matEdge = new THREE.LineBasicMaterial({ color: THEME.edge });
    this.matEdgeSel = new THREE.LineBasicMaterial({ color: THEME.edgeSelected, depthTest: false });
    this.matFaded = new THREE.MeshLambertMaterial({ color: 0xd8d2c4, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    this.matEdgeFaded = new THREE.LineBasicMaterial({ color: 0x8c93a3, transparent: true, opacity: 0.35 });
    this.matBox = new THREE.LineBasicMaterial({ color: 0x2f6fc0, depthTest: false });
    this.matBoxSel = new THREE.LineBasicMaterial({ color: THEME.edgeSelected, depthTest: false });
    this.matBoxEdit = new THREE.LineDashedMaterial({ color: 0x5d636b, dashSize: 0.2, gapSize: 0.12, depthTest: false });

    this.faceMeshes = new Map();
    this.raycaster = new THREE.Raycaster();

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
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
    const axis = (dir, from, color) => {
      const arr = [];
      for (let s = from; s < size; s += 5) arr.push(...dir.map((d) => d * s), ...dir.map((d) => d * (s + 5)));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color }));
    };
    g.add(axis([1, 0, 0], -size, THEME.axisX));
    g.add(axis([0, 1, 0], -size, THEME.axisY));
    g.add(axis([0, 0, 1], 0, THEME.axisZ));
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
    for (const m of this.faceMeshes.values()) m.geometry.dispose();
    this.modelGroup.clear();
    this.faceMeshes.clear();
    for (const f of model.faces.values()) {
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
      const pos = [];
      const uv = [];
      for (const t of tris) {
        for (const p of t) {
          pos.push(p.x, p.y, p.z);
          uv.push(p.dot(u) * k, p.dot(v) * k);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, this.xray ? this.xrayOf(mat) : mat);
      mesh.userData.faceId = f.id;
      this.modelGroup.add(mesh);
      this.faceMeshes.set(f.id, mesh);
      const over = sel.faces.has(f.id) ? this.matFaceSel : f.id === hoverFace ? this.matFaceHover : null;
      if (over) {
        const o = new THREE.Mesh(geo, over);
        o.renderOrder = 3;
        this.modelGroup.add(o);
      }
    }
    const normal = [];
    const selected = [];
    for (const e of model.edges.values()) {
      const a = model.pos(e.a);
      const b = model.pos(e.b);
      (sel.edges.has(e.id) ? selected : normal).push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const mk = (arr, mat, order) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const l = new THREE.LineSegments(geo, mat);
      l.renderOrder = order;
      return l;
    };
    if (normal.length) this.modelGroup.add(mk(normal, this.matEdge, 1));
    if (selected.length) this.modelGroup.add(mk(selected, this.matEdgeSel, 2));
    this.render();
  }

  // render dijadwalkan sekali per frame; matriks kamera langsung diperbarui agar picking akurat
  // ---------- grup/komponen ----------
  setFrame(matrixInv) {
    this.frameInv.copy(matrixInv || new THREE.Matrix4());
    this.worldGroup.matrix.copy(this.frameInv);
    this.worldGroup.matrixWorldNeedsUpdate = true;
  }

  // geometri definisi (disimpan sementara per objek model)
  defGeometry(def, force = false) {
    const cached = this.defCache.get(def.model);
    const key = force || !cached ? JSON.stringify(def.model.toJSON()) : null;
    if (cached && (!key || cached.key === key)) return cached;
    if (cached) {
      cached.geo.dispose();
      cached.edgeGeo.dispose();
    }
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
      pos.push(...g.pos);
      uv.push(...g.uv);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const ep = [];
    for (const e of m.edges.values()) {
      const a = m.pos(e.a);
      const b = m.pos(e.b);
      ep.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
    const verts = [...m.verts.values()].map((x) => x.p.clone());
    const out = { key: key || JSON.stringify(m.toJSON()), geo, edgeGeo, keys, verts, bounds: m.bounds() };
    this.defCache.set(def.model, out);
    return out;
  }

  forgetDef(model) {
    this.defCache.delete(model);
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
    if (mat.isLineDashedMaterial) l.computeLineDistances();
    l.renderOrder = 4;
    return l;
  }

  /**
   * Gambar instance & (saat mengedit komponen) model induk yang dipudarkan.
   * ctx: null | {instanceId, defId}
   */
  rebuildWorld(root, ctx, sel) {
    for (const c of this.instGroup.children) if (c.userData.own) c.geometry?.dispose();
    this.instGroup.clear();
    this.instPoints = [];
    this.instMeshes = [];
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
    for (const inst of root.instances.values()) {
      const def = root.defs.get(inst.defId);
      if (!def) continue;
      const M = new THREE.Matrix4().fromArray(inst.m);
      const editing = ctx && ctx.instanceId === inst.id;
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      g.matrix.copy(M);
      if (editing) {
        // instance yang sedang diedit digambar oleh modelGroup (lokal); di sini hanya kotak putus-putus
        const b = def.model.bounds();
        if (b) g.add(this.boxLines(b, this.matBoxEdit));
        this.instGroup.add(g);
        continue;
      }
      const dg = this.defGeometry(def, ctx && ctx.defId === def.id);
      let mats;
      if (faded) mats = this.matFaded;
      else {
        const base = inst.mat ? threeMaterial(inst.mat, this.matFace) : this.matFace;
        mats = dg.keys.map((k) => (k ? threeMaterial(k, this.matFace) : base));
        if (this.xray) mats = mats.map((x) => this.xrayOf(x));
      }
      const mesh = new THREE.Mesh(dg.geo, mats);
      mesh.userData.instanceId = inst.id;
      g.add(mesh);
      g.add(new THREE.LineSegments(dg.edgeGeo, faded ? this.matEdgeFaded : this.matEdge));
      if (!faded) {
        this.instMeshes.push(mesh);
        if (sel && sel.instances && sel.instances.has(inst.id) && dg.bounds) {
          g.add(this.boxLines(dg.bounds, this.matBoxSel));
          const o = new THREE.Mesh(dg.geo, this.matFaceSel);
          o.renderOrder = 3;
          g.add(o);
        }
      }
      // titik-titik untuk snap (dalam bingkai kerja aktif)
      const F = new THREE.Matrix4().multiplyMatrices(this.frameInv, M);
      for (const p of dg.verts) this.instPoints.push({ p: p.clone().applyMatrix4(F), instanceId: inst.id });
      this.instGroup.add(g);
    }
    this.scene.updateMatrixWorld(true);
    this.render();
  }

  // instance terdekat di bawah kursor
  pickInstance(sx, sy) {
    if (!this.instMeshes.length) return null;
    this.scene.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndc(sx, sy), this.camera);
    const hits = this.raycaster.intersectObjects(this.instMeshes, false);
    if (!hits.length) return null;
    return { instanceId: hits[0].object.userData.instanceId, point: hits[0].point.clone(), distance: hits[0].distance };
  }

  pickInstanceVertex(sx, sy, px = 12, exclude = null) {
    let best = null;
    for (const q of this.instPoints) {
      if (exclude && exclude.has(q.instanceId)) continue;
      const s = this.toScreen(q.p);
      if (s.behind) continue;
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < px && (!best || d < best.d) && !this.occluded(q.p)) best = { d, point: q.p.clone(), instanceId: q.instanceId };
    }
    return best;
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
      this.renderer.render(this.scene, this.camera);
      this.onAfterRender?.();
    });
  }

  // gambar denah (atas + paralel) sebagai PNG, lalu kamera dikembalikan seperti semula.
  // labels: [{p: Vector3, text}] digambar sebagai nomor di atas gambar.
  snapshotPlan(model, labels = [], pixelRatio = 2) {
    const saved = { pos: this.persp.position.clone(), target: this.target.clone(), parallel: this.parallel, pr: this.renderer.getPixelRatio() };
    this.parallel = true;
    const top = new THREE.Vector3(0, -0.0005, 1).normalize();
    const dist = this.persp.position.distanceTo(this.target);
    this.persp.position.copy(this.target).addScaledVector(top, dist);
    this.persp.lookAt(this.target);
    this.zoomExtents(model);
    this.syncOrtho();
    const w = this.width;
    const h = this.height;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.ortho);
    const out = document.createElement('canvas');
    out.width = this.canvas.width;
    out.height = this.canvas.height;
    const g = out.getContext('2d');
    g.drawImage(this.canvas, 0, 0);
    const k = out.width / w;
    g.font = `600 ${Math.round(12 * k)}px "Segoe UI", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const l of labels) {
      const sc = this.toScreen(l.p);
      const x = sc.x * k;
      const y = sc.y * k;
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
    return { dataUrl, width: out.width / pixelRatio, height: out.height / pixelRatio };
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
    const hits = this.raycaster.intersectObjects([...this.faceMeshes.values(), ...this.instMeshes], false);
    if (!hits.length || hits[0].object.userData.instanceId) return null;
    return { faceId: hits[0].object.userData.faceId, point: hits[0].point.clone(), distance: hits[0].distance };
  }

  // apakah titik p tertutup bidang lain dari sudut pandang kamera
  occluded(p) {
    if (this.xray) return false;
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
    const hits = this.raycaster.intersectObjects([...this.faceMeshes.values(), ...this.instMeshes], false);
    const tol = Math.max(1e-3, this.persp.position.distanceTo(p) * 1e-3);
    return hits.length > 0 && hits[0].distance < dist - tol;
  }

  pickVertex(model, sx, sy, px = 12, exclude = null) {
    let best = null;
    for (const v of model.verts.values()) {
      if (exclude && exclude.has(v.id)) continue;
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
    for (const e of model.edges.values()) {
      if (exclude && (exclude.has(e.a) || exclude.has(e.b))) continue;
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
        if (this.occluded(p)) continue;
        best = { id: e.id, d, point: p, a, b };
      }
    }
    return best;
  }

  // ---------- kamera ----------
  orbit(dx, dy) {
    const offset = this.persp.position.clone().sub(this.target);
    const rotZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -dx * 0.006);
    offset.applyQuaternion(rotZ);
    const right = new THREE.Vector3().crossVectors(offset, new THREE.Vector3(0, 0, 1)).normalize();
    const tilt = new THREE.Quaternion().setFromAxisAngle(right, -dy * 0.006);
    const tilted = offset.clone().applyQuaternion(tilt);
    const ang = tilted.angleTo(new THREE.Vector3(0, 0, 1));
    if (ang > 0.01 && ang < Math.PI - 0.01) offset.copy(tilted);
    this.persp.position.copy(this.target).add(offset);
    this.persp.lookAt(this.target);
    this.render();
  }

  pan(dx, dy) {
    const dist = this.persp.position.distanceTo(this.target);
    const scale = (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2))) / this.height;
    const right = new THREE.Vector3().setFromMatrixColumn(this.persp.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.persp.matrix, 1);
    const move = right.multiplyScalar(-dx * scale).add(up.multiplyScalar(dy * scale));
    this.persp.position.add(move);
    this.target.add(move);
    this.persp.lookAt(this.target);
    this.render();
  }

  // zoom ke arah kursor
  zoom(factor, sx, sy) {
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

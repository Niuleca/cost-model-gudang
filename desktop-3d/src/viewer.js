// Tampilan 3D: kamera, render model, dan pengambilan (picking) objek di layar.
import * as THREE from 'three';
import { threeMaterial } from './materials.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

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
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.05, 5000);
    this.target = new THREE.Vector3(0, 0, 0);
    this.camera.position.set(14, -18, 12);
    this.camera.lookAt(this.target);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9ad94, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.6, -0.9, 1.4);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-1, 0.7, 0.4);
    this.scene.add(fill);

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
    this.scene.add(g);
  }

  resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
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
    this.camera.updateMatrixWorld();
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.renderer.render(this.scene, this.camera);
    });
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

  pickFace(sx, sy) {
    this.raycaster.setFromCamera(this.ndc(sx, sy), this.camera);
    const hits = this.raycaster.intersectObjects([...this.faceMeshes.values()], false);
    if (!hits.length) return null;
    return { faceId: hits[0].object.userData.faceId, point: hits[0].point.clone(), distance: hits[0].distance };
  }

  // apakah titik p tertutup bidang lain dari sudut pandang kamera
  occluded(p) {
    if (this.xray) return false;
    const dir = p.clone().sub(this.camera.position);
    const dist = dir.length();
    this.raycaster.set(this.camera.position, dir.normalize());
    const hits = this.raycaster.intersectObjects([...this.faceMeshes.values()], false);
    return hits.length > 0 && hits[0].distance < dist - Math.max(1e-3, dist * 1e-3);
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
    const offset = this.camera.position.clone().sub(this.target);
    const rotZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -dx * 0.006);
    offset.applyQuaternion(rotZ);
    const right = new THREE.Vector3().crossVectors(offset, new THREE.Vector3(0, 0, 1)).normalize();
    const tilt = new THREE.Quaternion().setFromAxisAngle(right, -dy * 0.006);
    const tilted = offset.clone().applyQuaternion(tilt);
    const ang = tilted.angleTo(new THREE.Vector3(0, 0, 1));
    if (ang > 0.01 && ang < Math.PI - 0.01) offset.copy(tilted);
    this.camera.position.copy(this.target).add(offset);
    this.camera.lookAt(this.target);
    this.render();
  }

  pan(dx, dy) {
    const dist = this.camera.position.distanceTo(this.target);
    const scale = (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.height;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1);
    const move = right.multiplyScalar(-dx * scale).add(up.multiplyScalar(dy * scale));
    this.camera.position.add(move);
    this.target.add(move);
    this.camera.lookAt(this.target);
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
        if (g && g.distanceTo(this.camera.position) < 2000) p = g;
      }
    }
    if (!p) p = this.target.clone();
    const camDist = this.camera.position.distanceTo(p);
    if (factor < 1 && camDist < 0.2) return;
    this.camera.position.sub(p).multiplyScalar(factor).add(p);
    this.target.sub(p).multiplyScalar(factor).add(p);
    this.camera.lookAt(this.target);
    this.render();
  }

  zoomExtents(model) {
    const b = model.bounds();
    const min = b ? b.min : new THREE.Vector3(-5, -5, 0);
    const max = b ? b.max : new THREE.Vector3(5, 5, 3);
    const center = min.clone().add(max).multiplyScalar(0.5);
    const radius = Math.max(1, min.distanceTo(max) / 2);
    const dir = this.camera.position.clone().sub(this.target).normalize();
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 1.1;
    this.target.copy(center);
    this.camera.position.copy(center).add(dir.multiplyScalar(dist));
    this.camera.lookAt(this.target);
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
    const dist = this.camera.position.distanceTo(this.target);
    this.camera.position.copy(this.target).add(dirs[name].clone().normalize().multiplyScalar(dist));
    this.camera.lookAt(this.target);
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

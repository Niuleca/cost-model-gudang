// Inferensi: menentukan titik 3D dari posisi mouse dengan snap otomatis.
import * as THREE from 'three';
import { closestOnLineToRay, THEME } from './viewer.js';
import { segSegClosest } from './model.js';

export const AXES = {
  x: { dir: new THREE.Vector3(1, 0, 0), color: THEME.axisX, label: 'Sejajar sumbu X' },
  y: { dir: new THREE.Vector3(0, 1, 0), color: THEME.axisY, label: 'Sejajar sumbu Y' },
  z: { dir: new THREE.Vector3(0, 0, 1), color: THEME.axisZ, label: 'Sejajar sumbu Z' },
};

// titik asal sumbu gambar (bisa dipindah dengan alat Sumbu)
export const ASAL = new THREE.Vector3();

const LABELS = {
  endpoint: 'Titik ujung',
  midpoint: 'Titik tengah',
  edge: 'Pada garis',
  face: 'Pada bidang',
  intersection: 'Perpotongan',
  ground: 'Pada lantai',
  origin: 'Titik asal',
};

/**
 * opts:
 *   start      : Vector3 titik awal (untuk inferensi sumbu)
 *   lockAxis   : 'x' | 'y' | 'z' | null  (kunci sumbu)
 *   plane      : THREE.Plane bidang gambar cadangan
 *   exclude    : Set id titik yang diabaikan (mis. sedang dipindah)
 */
// Kursor dekat cakrawala memberi titik ratusan meter jauhnya; benda yang digeser ke sana seolah hilang.
export function jangkauan(viewer) {
  return Math.min(3000, Math.max(150, viewer.persp.position.distanceTo(viewer.target) * 5));
}

export function infer(viewer, model, sx, sy, opts = {}) {
  const ray = viewer.ray(sx, sy);
  let vtx = viewer.pickVertex(model, sx, sy, 12, opts.exclude);
  // titik sudut komponen lain juga bisa menjadi titik snap
  const iv = viewer.pickInstanceVertex(sx, sy, 12, opts.excludeInstances);
  if (iv && (!vtx || iv.d < vtx.d)) vtx = { id: undefined, d: iv.d, point: iv.point, instance: true };
  const faceHit = viewer.pickFace(sx, sy);
  const instHit = viewer.pickInstance(sx, sy);
  const onInstance =
    instHit && !(opts.excludeInstances && opts.excludeInstances.has(instHit.instanceId)) && (!faceHit || instHit.distance < faceHit.distance)
      ? instHit
      : null;
  const face = faceHit && !(opts.excludeFaces && opts.excludeFaces.has(faceHit.faceId)) ? faceHit : null;

  // Sumbu terkunci: proyeksikan semua ke garis sumbu
  if (opts.start && opts.lockAxis) {
    const ax = AXES[opts.lockAxis];
    let p;
    if (vtx) p = projectOnLine(vtx.point, opts.start, ax.dir);
    else {
      const x = axisOnEdges(viewer, model, opts, sx, sy, [opts.lockAxis], 16);
      if (x) return { point: x.point, type: 'edge', edgeId: x.edgeId, axis: opts.lockAxis, label: 'Pada garis · ' + ax.label.toLowerCase() + ' (terkunci)', color: ax.color, face };
      p = closestOnLineToRay(opts.start, ax.dir, ray).point;
    }
    return { point: p, type: 'axis', axis: opts.lockAxis, label: ax.label + ' (terkunci)', color: ax.color, face };
  }

  // titik tengah garis (juga garis rak/grup/komponen). Yang terdekat ke kursor yang menang,
  // sehingga titik tengah garis pendek (mis. tebal lantai) tetap bisa diambil walau dekat titik ujung.
  const onEdge = viewer.pickEdge(model, sx, sy, 7, opts.exclude);
  let mid = null;
  for (const e of model.edges.values()) {
    if (opts.exclude && (opts.exclude.has(e.a) || opts.exclude.has(e.b))) continue;
    if (e.soft && !viewer.showSoft) continue;
    const m = model.pos(e.a).clone().add(model.pos(e.b)).multiplyScalar(0.5);
    const s = viewer.toScreen(m);
    if (s.behind) continue;
    const d = Math.hypot(s.x - sx, s.y - sy);
    // saat kursor menyusuri garis, titik tengahnya lebih mudah ditangkap
    const r = onEdge && onEdge.id === e.id ? 22 : 14;
    if (d < r && (!mid || d < mid.d) && !viewer.occluded(m)) mid = { d, point: m, edgeId: e.id };
  }
  const im = viewer.pickInstanceVertex(sx, sy, 14, opts.excludeInstances, viewer.instMids || []);
  if (im && (!mid || im.d < mid.d)) mid = { d: im.d, point: im.point, instance: true };
  // perpotongan dua garis di dekat kursor
  const xs = edgeIntersection(viewer, model, opts, sx, sy);
  // titik ujung didahulukan bila hampir sama dekat; di antara titik tengah & perpotongan, yang terdekat
  if (xs && (!vtx || xs.d + 3 < vtx.d) && (!mid || xs.d < mid.d)) return { point: xs.point, type: 'edge', edgeId: xs.edgeId, label: LABELS.intersection, face };
  if (mid && (!vtx || mid.d + 3 < vtx.d)) {
    return { point: mid.point, type: 'midpoint', edgeId: mid.edgeId, label: mid.instance ? 'Titik tengah komponen' : LABELS.midpoint, face };
  }
  if (vtx) return { point: vtx.point, type: 'endpoint', vertexId: vtx.id, label: vtx.instance ? 'Titik ujung komponen' : LABELS.endpoint, face };

  // titik bantu dan perpotongan garis bantu
  const gp = guidePoints(viewer, model, sx, sy);
  if (gp) return { point: gp.point, type: 'guidepoint', label: gp.label, face };

  // arah sumbu dari titik awal yang bertemu garis di dekat kursor (mis. tarik lurus sampai menyentuh garis)
  if (opts.start && onEdge) {
    const x = axisOnEdges(viewer, model, opts, sx, sy, ['x', 'y', 'z'], 14);
    if (x) {
      const ax = AXES[x.axis];
      return { point: x.point, type: 'edge', edgeId: x.edgeId, axis: x.axis, label: 'Pada garis · ' + ax.label.toLowerCase(), color: ax.color, face };
    }
  }

  // titik asal
  const so = viewer.toScreen(ASAL);
  if (!so.behind && Math.hypot(so.x - sx, so.y - sy) < 10) {
    return { point: ASAL.clone(), type: 'origin', label: LABELS.origin, face };
  }

  // inferensi sumbu dari titik awal
  if (opts.start) {
    let best = null;
    for (const [k, ax] of Object.entries(AXES)) {
      const { point, t } = closestOnLineToRay(opts.start, ax.dir, ray);
      if (Math.abs(t) < 1e-6) continue;
      const s = viewer.toScreen(point);
      if (s.behind) continue;
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < 10 && (!best || d < best.d)) best = { d, point, axis: k };
    }
    if (best) {
      const ax = AXES[best.axis];
      return { point: best.point, type: 'axis', axis: best.axis, label: ax.label, color: ax.color, face };
    }
  }

  const edge = onEdge;
  if (edge) return { point: edge.point, type: 'edge', edgeId: edge.id, label: LABELS.edge, face };

  const gl = viewer.pickGuide(model, sx, sy, 7);
  if (gl && gl.kind === 'line') return { point: gl.point, type: 'guide', guideId: gl.id, label: 'Pada garis bantu', face };

  if (onInstance) return { point: onInstance.point, type: 'face', label: 'Pada komponen', face: null, instanceId: onInstance.instanceId };
  if (face) return { point: face.point, type: 'face', faceId: face.faceId, label: LABELS.face, face };

  const plane = opts.plane || new THREE.Plane(new THREE.Vector3(0, 0, 1), opts.start ? -opts.start.z : 0);
  const p = ray.intersectPlane(plane, new THREE.Vector3());
  if (p && p.distanceTo(viewer.persp.position) < jangkauan(viewer)) {
    return { point: p, type: 'ground', label: opts.plane ? '' : LABELS.ground, face: null };
  }
  return null;
}

// garis yang dekat kursor di layar (paling banyak 24)
function edgesNear(viewer, model, opts, sx, sy, px) {
  const out = [];
  for (const e of model.edges.values()) {
    if (opts.exclude && (opts.exclude.has(e.a) || opts.exclude.has(e.b))) continue;
    if (e.soft && !viewer.showSoft) continue;
    const a = viewer.toScreen(model.pos(e.a));
    const b = viewer.toScreen(model.pos(e.b));
    if (a.behind || b.behind) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 < 1e-9 ? 0 : Math.min(1, Math.max(0, ((sx - a.x) * dx + (sy - a.y) * dy) / l2));
    const d = Math.hypot(a.x + dx * t - sx, a.y + dy * t - sy);
    if (d < px) out.push({ e, d });
  }
  out.sort((p, q) => p.d - q.d);
  return out.slice(0, 24).map((x) => x.e);
}

function edgeIntersection(viewer, model, opts, sx, sy) {
  const near = edgesNear(viewer, model, opts, sx, sy, 10);
  let best = null;
  for (let i = 0; i < near.length; i++) {
    for (let j = i + 1; j < near.length; j++) {
      const e = near[i];
      const f = near[j];
      if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
      const q = segSegClosest(model.pos(e.a), model.pos(e.b), model.pos(f.a), model.pos(f.b));
      if (!q || q.dist > 1e-4) continue;
      const s = viewer.toScreen(q.p);
      if (s.behind) continue;
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < 12 && (!best || d < best.d) && !viewer.occluded(q.p)) best = { d, point: q.p, edgeId: q.s > 1e-6 && q.s < 1 - 1e-6 ? e.id : f.id };
    }
  }
  return best;
}

// garis sumbu dari titik awal yang memotong garis model di dekat kursor
function axisOnEdges(viewer, model, opts, sx, sy, axes, px) {
  const near = edgesNear(viewer, model, opts, sx, sy, 10);
  let best = null;
  for (const e of near) {
    const a = model.pos(e.a);
    const b = model.pos(e.b);
    for (const k of axes) {
      const dir = AXES[k].dir;
      const far = 1e5;
      const q = segSegClosest(opts.start.clone().addScaledVector(dir, -far), opts.start.clone().addScaledVector(dir, far), a, b);
      if (!q || q.dist > 1e-4 || q.u < -1e-9 || q.u > 1 + 1e-9) continue;
      if (q.p.distanceTo(opts.start) < 1e-4) continue;
      const s = viewer.toScreen(q.p);
      if (s.behind) continue;
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < px && (!best || d < best.d)) best = { d, point: q.p, edgeId: e.id, axis: k };
    }
  }
  return best;
}

// titik bantu & perpotongan antar garis bantu (atau garis bantu dengan garis model) dekat kursor
function guidePoints(viewer, model, sx, sy) {
  if (!viewer.guidesVisible || !model.guides.size) return null;
  const cand = [];
  const lines = [];
  for (const g of model.guides.values()) {
    if (g.kind === 'point') cand.push({ p: g.p, label: 'Titik bantu' });
    else lines.push(g);
  }
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const q = lineIntersect(lines[i].p, lines[i].dir, lines[j].p, lines[j].dir);
      if (q) cand.push({ p: q, label: 'Perpotongan garis bantu' });
    }
    for (const e of model.edges.values()) {
      const a = model.pos(e.a);
      const b = model.pos(e.b);
      const ab = b.clone().sub(a);
      const len = ab.length();
      if (len < 1e-9) continue;
      const q = lineIntersect(lines[i].p, lines[i].dir, a, ab.clone().divideScalar(len));
      if (!q) continue;
      const t = q.clone().sub(a).dot(ab) / (len * len);
      if (t > 1e-6 && t < 1 - 1e-6) cand.push({ p: q, label: 'Perpotongan garis bantu & garis' });
    }
  }
  let best = null;
  for (const c of cand) {
    const s = viewer.toScreen(c.p);
    if (s.behind) continue;
    const d = Math.hypot(s.x - sx, s.y - sy);
    if (d < 10 && (!best || d < best.d)) best = { d, point: c.p.clone(), label: c.label };
  }
  return best;
}

// perpotongan dua garis 3D (null bila sejajar atau tidak bertemu)
function lineIntersect(p1, d1, p2, d2) {
  const n = new THREE.Vector3().crossVectors(d1, d2);
  const nn = n.lengthSq();
  if (nn < 1e-10) return null;
  const w = p2.clone().sub(p1);
  if (Math.abs(w.dot(n)) / Math.sqrt(nn) > 1e-4) return null; // tidak sebidang
  const t = new THREE.Vector3().crossVectors(w, d2).dot(n) / nn;
  return p1.clone().addScaledVector(d1, t);
}

export function projectOnLine(p, origin, dir) {
  const d = dir.clone().normalize();
  return origin.clone().add(d.multiplyScalar(p.clone().sub(origin).dot(d)));
}

// Gambar penanda inferensi di lapisan HTML
export function drawMarker(el, viewer, inf) {
  if (!inf) {
    el.style.display = 'none';
    return;
  }
  const s = viewer.toScreen(inf.point);
  el.style.display = 'block';
  el.style.left = s.x + 'px';
  el.style.top = s.y + 'px';
  el.className = 'marker marker-' + inf.type + (inf.axis ? ' axis-' + inf.axis : '');
  el.querySelector('.marker-label').textContent = inf.label || '';
}

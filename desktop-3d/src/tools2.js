// Alat tambahan: lingkaran, poligon, busur, putar, skala, offset, teks, zoom jendela.
import * as THREE from 'three';
import { Tool } from './tools.js';
import { infer, AXES } from './inference.js';
import { parseLength, formatLength, formatArea } from './units.js';
import { showDialog } from './dialog.js';

const Z = new THREE.Vector3(0, 0, 1);

// bidang gambar: kunci panah (sumbu) > bidang di bawah kursor > lantai datar setinggi titik
// e (posisi kursor) dipakai saat bergerak; saat klik, arah dari gerakan terakhir dipakai lagi
export function drawPlane(tool, inf, point, e = null) {
  let n;
  if (tool.lock) n = AXES[tool.lock].dir.clone();
  else {
    const fid = inf && (inf.type === 'face' ? inf.faceId : inf.face ? inf.face.faceId : null);
    if (fid && tool.model.faces.has(fid) && tool.model.pointOnPlaneOf(fid, point, 1e-3)) n = tool.model.faceNormal(fid);
    else {
      // bidang grup/komponen/rak di bawah kursor juga menentukan arah (mis. sisi samping meja = putar tegak)
      let ni = null;
      if (e) {
        const hit = tool.viewer.pickInstance(e.x, e.y);
        const faceHit = tool.viewer.pickFace(e.x, e.y);
        if (hit && hit.normal && (!faceHit || hit.distance < faceHit.distance)) {
          const tol = Math.max(1e-3, tool.viewer.pixelSize() * 8);
          if (Math.abs(hit.normal.dot(point.clone().sub(hit.point))) < tol) ni = hit.normal;
        }
        tool._bidangInst = { inf, n: ni };
      } else if (tool._bidangInst && tool._bidangInst.inf === inf) ni = tool._bidangInst.n;
      n = ni ? ni.clone() : Z.clone();
    }
  }
  return { n, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, point) };
}

// basis (u, v) di bidang dengan normal n, u sejajar sumbu dunia bila bisa
export function planeBasis(n) {
  const pick = [AXES.x.dir, AXES.y.dir, AXES.z.dir].find((a) => Math.abs(a.dot(n)) < 1e-6);
  const u = pick ? pick.clone() : new THREE.Vector3().crossVectors(n, Math.abs(n.z) < 0.9 ? Z : AXES.x.dir).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();
  return { u, v };
}

// titik kursor di bidang: titik inferensi diproyeksikan, atau perpotongan sinar dengan bidang
export function pointOnPlane(tool, e, plane, start) {
  const inf = infer(tool.viewer, tool.model, e.x, e.y, { start, plane, lockAxis: null });
  tool.lastInf = inf;
  if (inf && inf.type !== 'face' && inf.type !== 'ground') {
    tool.app.showInference(inf);
    return plane.projectPoint(inf.point, new THREE.Vector3());
  }
  tool.app.showInference(null);
  return tool.viewer.ray(e.x, e.y).intersectPlane(plane, new THREE.Vector3());
}

// nilai ketikan boleh mengubah langkah terakhir alat hanya bila belum ada langkah lain sesudahnya
function fresh(tool) {
  return tool.last && tool.last.stackLen === tool.app.undoStack.length;
}

function segmentsFrom(text) {
  const m = text.trim().match(/^(\d+)\s*s$/i);
  return m ? parseInt(m[1], 10) : null;
}

// ================= Lingkaran & poligon =================
class RegularShapeTool extends Tool {
  vcbLabel = 'Jari-jari';
  reset() {
    super.reset();
    this.c = null;
  }
  activate() {
    super.activate();
    this.app.setVCB('Sisi', String(this.sides));
  }
  points(rv) {
    const { n } = this;
    const r = rv.length();
    const u = rv.clone().normalize();
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    const out = [];
    for (let i = 0; i < this.sides; i++) {
      const a = (i / this.sides) * Math.PI * 2;
      out.push(this.c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r));
    }
    return out;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (!this.c) {
      const inf = infer(this.viewer, this.model, e.x, e.y, {});
      this.lastInf = inf;
      this.app.showInference(inf);
      if (inf) {
        const { n } = drawPlane(this, inf, inf.point, e);
        const { u, v } = planeBasis(n);
        const r = this.viewer.pixelSize() * 18;
        const ring = [];
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          ring.push(inf.point.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r));
        }
        this.viewer.addLine(ring, 0x5b6b8c);
      }
      this.viewer.render();
      return;
    }
    const q = pointOnPlane(this, e, this.plane, this.c);
    if (!q) return;
    this.rv = q.clone().sub(this.c);
    if (this.rv.length() > 1e-6) {
      const pts = this.points(this.rv);
      this.viewer.addPolygon(pts);
      this.viewer.addLine([...pts, pts[0]]);
      this.viewer.addLine([this.c, q], 0x5b6b8c, true);
      this.app.setVCB('Jari-jari', formatLength(this.rv.length()));
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.c) {
      const inf = this.lastInf;
      if (!inf) return;
      this.c = inf.point.clone();
      const dp = drawPlane(this, inf, this.c);
      this.n = dp.n;
      this.plane = dp.plane;
      this.app.setHint('Gerakkan untuk jari-jari lalu klik, atau ketik jari-jari + Enter. Ketik mis. 32s untuk jumlah sisi.');
      return;
    }
    if (this.rv && this.rv.length() > 1e-4) this.create(this.rv);
  }
  create(rv) {
    const before = this.model.snapshot();
    const ids = this.points(rv).map((p) => this.resolveVertex({ type: 'typed', point: p }));
    for (let i = 0; i < ids.length; i++) this.model.addEdge(ids[i], ids[(i + 1) % ids.length]);
    const fid = this.model.addFace(ids);
    if (fid) this.model.embedFace(fid);
    this.app.commit(before);
    this.last = { before, c: this.c.clone(), n: this.n.clone(), dir: rv.clone().normalize(), stackLen: this.app.undoStack.length };
    this.reset();
    this.app.setHint(this.hint);
    this.viewer.render();
  }
  onVCB(text) {
    const s = segmentsFrom(text);
    if (s) {
      if (s < 3 || s > 360) return this.app.flash('Jumlah sisi 3–360');
      this.sides = s;
      this.app.flash(`${s} sisi`);
      return;
    }
    const r = parseLength(text);
    if (!r || r <= 0) return this.app.flash('Jari-jari tidak dikenali: ' + text);
    if (this.c) {
      const dir = this.rv && this.rv.length() > 1e-6 ? this.rv.clone().normalize() : planeBasis(this.n).u;
      return this.create(dir.multiplyScalar(r));
    }
    if (fresh(this)) {
      // ubah jari-jari bentuk terakhir
      this.app.undoStack.pop();
      this.model.restore(this.last.before);
      Object.assign(this, { c: this.last.c, n: this.last.n });
      this.create(this.last.dir.clone().multiplyScalar(r));
    }
  }
}

export class CircleTool extends RegularShapeTool {
  name = 'circle';
  hint = 'Klik titik pusat lingkaran, lalu jari-jarinya. Ketik mis. 48s untuk kehalusan. Panah = pilih bidang (sumbu).';
  sides = 24;
}

export class PolygonTool extends RegularShapeTool {
  name = 'polygon';
  hint = 'Klik titik pusat poligon, lalu jari-jarinya. Ketik mis. 8s untuk segi-8. Panah = pilih bidang (sumbu).';
  sides = 6;
}

// ================= Busur 2 titik =================
export class ArcTool extends Tool {
  name = 'arc';
  hint = 'Klik titik awal busur, lalu titik akhir, lalu tarik lengkungannya. Ketik mis. 16s untuk jumlah segmen.';
  vcbLabel = 'Lengkung';
  segs = 12;
  reset() {
    super.reset();
    this.a = null;
    this.b = null;
  }
  arcPoints(s) {
    const { a, b } = this;
    const chord = b.point.clone().sub(a.point);
    const L = chord.length();
    const u = chord.clone().normalize();
    let w = new THREE.Vector3().crossVectors(this.n, u).normalize();
    if (s < 0) {
      w = w.negate();
      s = -s;
    }
    if (s < 1e-6) return [a.point.clone(), b.point.clone()];
    const M = a.point.clone().add(b.point).multiplyScalar(0.5);
    const R = (L * L) / 4 / (2 * s) + s / 2;
    const C = M.clone().addScaledVector(w, s - R);
    let tA = Math.atan2(R - s, -L / 2);
    if (tA < Math.PI / 2) tA += Math.PI * 2;
    const tB = Math.PI - tA;
    const out = [];
    for (let k = 0; k <= this.segs; k++) {
      const t = tA - ((tA - tB) * k) / this.segs;
      out.push(C.clone().addScaledVector(u, R * Math.cos(t)).addScaledVector(w, R * Math.sin(t)));
    }
    out[0] = a.point.clone();
    out[out.length - 1] = b.point.clone();
    return out;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (!this.b) {
      const inf = infer(this.viewer, this.model, e.x, e.y, { start: this.a?.point, lockAxis: this.a ? this.lock : null });
      this.lastInf = inf;
      this.app.showInference(inf);
      if (this.a && inf) {
        this.viewer.addLine([this.a.point, inf.point], this.lineColor(inf));
        this.app.setVCB('Panjang', formatLength(this.a.point.distanceTo(inf.point)));
      }
      this.viewer.render();
      return;
    }
    const q = pointOnPlane(this, e, this.plane, this.a.point);
    if (!q) return;
    const M = this.a.point.clone().add(this.b.point).multiplyScalar(0.5);
    const u = this.b.point.clone().sub(this.a.point).normalize();
    const w = new THREE.Vector3().crossVectors(this.n, u).normalize();
    let s = q.clone().sub(M).dot(w);
    const half = this.a.point.distanceTo(this.b.point) / 2;
    if (Math.abs(Math.abs(s) - half) < this.viewer.pixelSize() * 8) {
      s = Math.sign(s) * half;
      this.app.showInference({ point: M.clone().addScaledVector(w, s), type: 'square', label: 'Setengah lingkaran' });
    }
    this.s = s;
    this.viewer.addLine(this.arcPoints(s));
    this.app.setVCB('Lengkung', formatLength(Math.abs(s)));
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    const inf = this.lastInf;
    if (!this.a) {
      if (!inf) return;
      this.a = { ...inf, point: inf.point.clone() };
      this.app.setHint('Klik titik akhir busur.');
      return;
    }
    if (!this.b) {
      if (!inf || inf.point.distanceTo(this.a.point) < 1e-4) return;
      this.b = { ...inf, point: inf.point.clone() };
      const chord = this.b.point.clone().sub(this.a.point).normalize();
      let n;
      const fa = this.a.face?.faceId || (this.a.type === 'face' ? this.a.faceId : null);
      if (this.lock) n = AXES[this.lock].dir.clone();
      else if (fa && this.model.faces.has(fa) && this.model.pointOnPlaneOf(fa, this.b.point, 1e-3)) n = this.model.faceNormal(fa);
      else if (Math.abs(chord.z) < 1e-6) n = Z.clone();
      else n = new THREE.Vector3().crossVectors(chord, Math.abs(chord.z) > 0.999 ? AXES.y.dir : Z).normalize();
      if (Math.abs(n.dot(chord)) > 1e-6) n = new THREE.Vector3().crossVectors(chord, new THREE.Vector3().crossVectors(n, chord)).normalize();
      this.n = n;
      this.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, this.a.point);
      this.app.setHint('Tarik untuk lengkungan lalu klik, atau ketik tinggi lengkung + Enter.');
      return;
    }
    this.create(this.s || 0);
  }
  create(s) {
    if (Math.abs(s) < 1e-5) return;
    const pts = this.arcPoints(s);
    const before = this.model.snapshot();
    const ids = [this.resolveVertex(this.a)];
    for (let i = 1; i < pts.length - 1; i++) ids.push(this.model.addVertex(pts[i]));
    ids.push(this.resolveVertex(this.b));
    for (let i = 0; i < ids.length - 1; i++) this.model.addEdgeSplit(ids[i], ids[i + 1]);
    this.app.commit(before);
    this.reset();
    this.app.setHint(this.hint);
    this.viewer.render();
  }
  onVCB(text) {
    const n = segmentsFrom(text);
    if (n) {
      if (n < 2 || n > 180) return this.app.flash('Jumlah segmen 2–180');
      this.segs = n;
      return this.app.flash(`${n} segmen`);
    }
    if (!this.b) return;
    const v = parseLength(text);
    if (v === null) return this.app.flash('Ukuran tidak dikenali: ' + text);
    this.create(Math.sign(this.s || 1) * Math.abs(v));
  }
}

// ================= dasar Putar & Skala =================
class TransformTool extends Tool {
  reset() {
    super.reset();
    this.stage = 0;
    if (this.active) this.model.restore(this.before);
    this.active = false;
  }
  activate() {
    this.copy = false;
    super.activate();
  }
  cancel() {
    const was = this.active;
    super.cancel();
    if (was) this.app.refresh();
  }
  // pakai pilihan; bila kosong, ambil benda di bawah kursor
  grab(e) {
    const sel = this.app.sel;
    if (!sel.faces.size && !sel.edges.size && !sel.instances.size) {
      const hit = this.pickEntity(e);
      if (!hit || hit.type === 'dim') return false;
      if (hit.type === 'edge') sel.edges.add(hit.id);
      else if (hit.type === 'instance') this.app.kelOf(hit.id).forEach((id) => sel.instances.add(id));
      else if (hit.type === 'face') {
        const c = this.model.connected([hit.id], []);
        c.faces.forEach((id) => sel.faces.add(id));
        c.edges.forEach((id) => sel.edges.add(id));
      } else return false;
    }
    if (this.app.blockedByLock()) return false;
    this.ents = { faces: [...sel.faces], edges: [...sel.edges], instances: [...sel.instances] };
    this.verts = this.model.verticesOf(this.ents.faces, this.ents.edges);
    return true;
  }
  begin() {
    this.before = this.model.snapshot();
    this.active = true;
  }
  // matrixAt(t): transformasi untuk parameter t (sudut / faktor)
  applyAt(t, count = 1, divide = false) {
    this.model.restore(this.before);
    const sel = this.app.sel;
    if (this.copy) {
      sel.faces.clear();
      sel.edges.clear();
      sel.instances.clear();
      for (let k = 1; k <= count; k++) {
        const M = this.matrixAt(divide ? (t * k) / count : t * k);
        const r = this.model.copyTransformed(this.ents.faces, this.ents.edges, M);
        r.faces.forEach((id) => sel.faces.add(id));
        r.edges.forEach((id) => sel.edges.add(id));
        const pairs = [];
        for (const iid of this.ents.instances) {
          const src = this.model.instances.get(iid);
          if (!src) continue;
          const nid = this.model.addInstance(src.defId, M.clone().multiply(new THREE.Matrix4().fromArray(src.m)), src.mat);
          pairs.push([iid, nid]);
          sel.instances.add(nid);
        }
        this.model.copyKelompok(pairs);
      }
    } else {
      const M = this.matrixAt(t);
      this.model.transformVerts(this.verts, M);
      for (const iid of this.ents.instances) this.model.transformInstance(iid, M);
    }
    this.app.refresh();
  }
  finish(t) {
    this.applyAt(t);
    this.app.commit(this.before);
    this.last = { before: this.before, ents: this.ents, verts: this.verts, t, copy: this.copy, extra: this.lastExtra(), stackLen: this.app.undoStack.length };
    this.active = false;
    this.reset();
    this.app.setHint(this.hint);
    this.app.refresh();
  }
  lastExtra() {
    return null;
  }
  // ulangi langkah terakhir dengan nilai baru, atau larik/bagi
  redoLast(t, count = 1, divide = false) {
    const L = this.last;
    this.app.undoStack.pop();
    Object.assign(this, { before: L.before, ents: L.ents, verts: L.verts, copy: L.copy || count > 1 });
    this.restoreExtra(L.extra);
    this.applyAt(t, count, divide);
    this.app.commit(this.before);
    this.last = { ...L, t, stackLen: this.app.undoStack.length };
    this.copy = false;
  }
  restoreExtra() {}
}

// ================= Putar =================
export class RotateTool extends TransformTool {
  name = 'rotate';
  hint = 'Arahkan ke sisi benda supaya busur derajat mengikuti sisi itu (atau panah: → merah, ← hijau, ↑ biru), klik titik pusat, klik titik acuan, putar lalu klik atau ketik sudut. Ctrl = salin. Klik kanan grup › Putar 90° / Balik Arah.';
  vcbLabel = 'Sudut';
  onKey(e, down) {
    if (down && e.key === 'Control') {
      this.copy = !this.copy;
      this.app.flash(this.copy ? 'Mode salin aktif' : 'Mode putar');
      if (this.active && this.angle !== undefined) this.applyAt(this.angle);
      return true;
    }
    return super.onKey(e, down);
  }
  matrixAt(a) {
    const c = this.center;
    return new THREE.Matrix4()
      .makeTranslation(c.x, c.y, c.z)
      .multiply(new THREE.Matrix4().makeRotationAxis(this.axis, a))
      .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  }
  lastExtra() {
    return { center: this.center.clone(), axis: this.axis.clone() };
  }
  restoreExtra(x) {
    if (x) Object.assign(this, { center: x.center, axis: x.axis });
  }
  protractor(c, n, color = 0x5b6b8c) {
    const { u, v } = planeBasis(n);
    const r = this.viewer.pixelSize() * 34;
    const ring = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      ring.push(c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r));
    }
    this.viewer.addLine(ring, color);
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (this.stage === 0) {
      const inf = infer(this.viewer, this.model, e.x, e.y, {});
      this.lastInf = inf;
      this.app.showInference(inf);
      if (inf) {
        const { n } = drawPlane(this, inf, inf.point, e);
        // warna busur = warna sumbu putarnya (merah/hijau/biru) bila sejajar sumbu
        const sb = ['x', 'y', 'z'].find((k) => Math.abs(Math.abs(AXES[k].dir.dot(n)) - 1) < 1e-6);
        this.protractor(inf.point, n, sb ? AXES[sb].color : 0x5b6b8c);
      }
      this.viewer.render();
      return;
    }
    const q = pointOnPlane(this, e, this.plane, this.center);
    if (!q) return;
    this.protractor(this.center, this.axis);
    if (this.stage === 1) {
      this.viewer.addLine([this.center, q], 0x5b6b8c, true);
      this.cur = q;
      this.viewer.render();
      return;
    }
    const d = q.clone().sub(this.center);
    if (d.length() < 1e-6) return;
    let a = Math.atan2(new THREE.Vector3().crossVectors(this.ref, d).dot(this.axis), this.ref.dot(d));
    // sudut menempel ke kelipatan 15°
    const step = Math.PI / 12;
    const near = Math.round(a / step) * step;
    if (Math.abs(a - near) < THREE.MathUtils.degToRad(2.5)) a = near;
    this.angle = a;
    this.applyAt(a);
    const len = Math.max(d.length(), this.viewer.pixelSize() * 34);
    this.viewer.addLine([this.center, this.center.clone().addScaledVector(this.ref, len)], 0x5b6b8c, true);
    this.viewer.addLine([this.center, this.center.clone().addScaledVector(d.normalize(), len)]);
    this.app.setVCB('Sudut', `${round1(THREE.MathUtils.radToDeg(a))}°`);
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (this.stage === 0) {
      const inf = this.lastInf;
      if (!inf || !this.grab(e)) return;
      this.center = inf.point.clone();
      const dp = drawPlane(this, inf, this.center);
      this.axis = dp.n.normalize();
      this.plane = dp.plane;
      this.stage = 1;
      this.app.refresh();
      this.app.setHint('Klik titik acuan (awal sudut).');
      return;
    }
    if (this.stage === 1) {
      if (!this.cur) return;
      const r = this.cur.clone().sub(this.center);
      r.addScaledVector(this.axis, -r.dot(this.axis));
      if (r.length() < 1e-5) return;
      this.ref = r.normalize();
      this.stage = 2;
      this.angle = 0;
      this.begin();
      this.app.setHint('Putar lalu klik, atau ketik sudut (derajat) + Enter. Ctrl = salin.');
      return;
    }
    if (Math.abs(this.angle || 0) < 1e-9) return;
    this.finish(this.angle);
  }
  onVCB(text) {
    const t = text.trim().toLowerCase();
    const arr = t.match(/^[x*](\d+)$/) || t.match(/^(\d+)[x*]$/);
    const div = t.match(/^\/(\d+)$/);
    if ((arr || div) && fresh(this) && this.last.copy) {
      const n = parseInt((arr || div)[1], 10);
      if (n < 1 || n > 360) return this.app.flash('Jumlah salinan 1–360');
      this.redoLast(this.last.t, n, !!div);
      return this.app.flash(`${n} salinan terputar dibuat`);
    }
    const deg = parseFloat(t.replace(',', '.').replace('°', ''));
    if (!Number.isFinite(deg)) return this.app.flash('Sudut tidak dikenali: ' + text);
    const a = THREE.MathUtils.degToRad(deg);
    if (this.stage === 2) return this.finish(a);
    if (fresh(this) && this.stage === 0) this.redoLast(a);
  }
}

// ================= Skala =================
export class ScaleTool extends TransformTool {
  name = 'scale';
  hint = 'Klik titik tetap (jangkar), lalu titik acuan, lalu tarik. Ketik faktor (0,5), ukuran (150cm), -1 = cermin, atau 2;1;1 per sumbu.';
  vcbLabel = 'Skala';
  matrixAt(f) {
    const a = this.anchor;
    const s = Array.isArray(f) ? f : this.lockScale(f);
    return new THREE.Matrix4()
      .makeTranslation(a.x, a.y, a.z)
      .multiply(new THREE.Matrix4().makeScale(...s))
      .multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z));
  }
  // dengan panah terkunci, skala hanya satu sumbu
  lockScale(f) {
    if (this.axisLock === 'x') return [f, 1, 1];
    if (this.axisLock === 'y') return [1, f, 1];
    if (this.axisLock === 'z') return [1, 1, f];
    return [f, f, f];
  }
  lastExtra() {
    return { anchor: this.anchor.clone(), axisLock: this.axisLock, refLen: this.refLen };
  }
  restoreExtra(x) {
    if (x) Object.assign(this, x);
  }
  grab(e) {
    if (!super.grab(e)) return false;
    const rak = this.ents.instances.some((id) => this.app.root.defs.get(this.model.instances.get(id)?.defId)?.meta?.jenis === 'rak');
    if (rak) {
      this.app.flash('Rak tidak bisa diskala (jumlah palet akan salah). Buat rak baru lewat Desain Gudang › Buat Rak Palet.', 5000);
      return false;
    }
    return true;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    const inf = infer(this.viewer, this.model, e.x, e.y, this.stage ? { start: this.anchor, lockAxis: this.stage === 1 ? this.lock : null } : {});
    this.lastInf = inf;
    this.app.showInference(inf);
    if (!inf) return this.viewer.render();
    if (this.stage === 1) this.viewer.addLine([this.anchor, inf.point], this.lineColor(inf), true);
    if (this.stage === 2) {
      const d = inf.point.clone().sub(this.anchor);
      let f = d.dot(this.refDir) / this.refLen;
      if (Math.abs(f) < 1e-3) f = 1e-3 * Math.sign(f || 1);
      this.factor = f;
      this.applyAt(f);
      this.viewer.addLine([this.anchor, this.anchor.clone().addScaledVector(this.refDir, this.refLen * f)], 0xe8743b, true);
      this.app.setVCB('Skala', round3(f).toLocaleString('id-ID'));
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    const inf = this.lastInf;
    if (!inf) return;
    if (this.stage === 0) {
      if (!this.grab(e)) return;
      this.anchor = inf.point.clone();
      this.stage = 1;
      this.app.refresh();
      this.app.setHint('Klik titik acuan. Panah sebelum klik = skala satu sumbu saja.');
      return;
    }
    if (this.stage === 1) {
      const r = inf.point.clone().sub(this.anchor);
      if (r.length() < 1e-4) return;
      this.refLen = r.length();
      this.refDir = r.normalize();
      this.axisLock = this.lock;
      this.lock = null;
      this.stage = 2;
      this.factor = 1;
      this.begin();
      this.app.setHint('Tarik lalu klik, atau ketik faktor / ukuran + Enter.');
      return;
    }
    if (Math.abs(this.factor - 1) < 1e-6) return;
    this.finish(this.factor);
  }
  onVCB(text) {
    const t = text.trim().replace(/,/g, '.');
    let f;
    if (t.includes(';')) {
      f = t.split(';').map((x) => parseFloat(x));
      if (f.length !== 3 || f.some((x) => !Number.isFinite(x) || Math.abs(x) < 1e-6)) return this.app.flash('Format per sumbu: x;y;z, contoh 2;1;1');
    } else if (/[a-z]\s*$/i.test(t)) {
      const len = parseLength(text);
      const base = this.stage === 2 ? this.refLen : this.last?.extra?.refLen;
      if (!len || !base) return this.app.flash('Ukuran tidak dikenali: ' + text);
      f = len / base;
    } else {
      f = parseFloat(t);
      if (!Number.isFinite(f) || Math.abs(f) < 1e-6) return this.app.flash('Faktor skala tidak dikenali: ' + text);
    }
    if (this.stage === 2) return this.finish(f);
    if (this.stage === 0 && fresh(this)) return this.redoLast(f);
    // langsung skala pilihan dari titik pusat bawah kotaknya
    if (this.stage === 0) {
      if (!this.grab({ x: -1, y: -1 })) return this.app.flash('Pilih benda dulu, lalu ketik faktor skala.');
      const b = this.app.selectionBounds();
      if (!b) return;
      this.anchor = new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.min.z);
      this.axisLock = null;
      this.refLen = 1;
      this.begin();
      this.finish(f);
    }
  }
}

// ================= Offset =================
export class OffsetTool extends Tool {
  name = 'offset';
  hint = 'Klik bidang, lalu gerakkan ke dalam/luar dan klik. Ketik jarak + Enter (negatif = ke luar).';
  vcbLabel = 'Jarak';
  reset() {
    super.reset();
    this.fid = null;
    if (this.app.hoverFace) {
      this.app.hoverFace = null;
      this.app.refresh();
    }
  }
  // jarak bertanda dari titik ke tepi bidang: positif di dalam
  sdist(q) {
    const m = this.model;
    const f = m.faces.get(this.fid);
    let d = Infinity;
    for (let i = 0; i < f.loop.length; i++) {
      const a = m.pos(f.loop[i]);
      const b = m.pos(f.loop[(i + 1) % f.loop.length]);
      const ab = b.clone().sub(a);
      const t = Math.min(1, Math.max(0, q.clone().sub(a).dot(ab) / ab.lengthSq()));
      d = Math.min(d, a.clone().addScaledVector(ab, t).distanceTo(q));
    }
    return m.pointInFace({ ...f, holes: [] }, q) ? d : -d;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (!this.fid) {
      const hit = this.viewer.pickFace(e.x, e.y);
      const id = hit ? hit.faceId : null;
      if (id !== this.app.hoverFace) {
        this.app.hoverFace = id;
        this.app.refresh();
      }
      this.viewer.render();
      return;
    }
    const q = this.viewer.ray(e.x, e.y).intersectPlane(this.plane, new THREE.Vector3());
    if (!q) return;
    this.d = this.sdist(q) - this.d0;
    this.preview(this.d);
  }
  preview(d) {
    this.viewer.clearOverlay();
    const pts = this.model.offsetLoopPoints(this.fid, d);
    if (pts) this.viewer.addLine([...pts, pts[0]]);
    this.app.setVCB('Jarak', formatLength(d) + (pts ? '' : ' (tidak bisa)'));
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.fid) {
      const hit = this.viewer.pickFace(e.x, e.y);
      if (!hit) return;
      this.fid = hit.faceId;
      const pl = this.model.facePlane(this.fid);
      this.plane = new THREE.Plane(pl.n, -pl.d);
      this.p0 = hit.point.clone();
      this.d0 = this.sdist(this.p0);
      this.d = 0;
      this.app.setHint('Gerakkan ke dalam atau ke luar lalu klik, atau ketik jarak + Enter. Esc = batal.');
      return;
    }
    this.create(this.d);
  }
  create(d) {
    if (Math.abs(d) < 1e-5) return;
    const before = this.model.snapshot();
    const nf = this.model.offsetFace(this.fid, d);
    if (!nf) {
      this.model.restore(before);
      return this.app.flash('Offset sejauh itu tidak bisa dibuat (bentuknya akan melipat).');
    }
    this.app.commit(before);
    this.last = { before, fid: this.fid, d, stackLen: this.app.undoStack.length };
    this.reset();
    this.app.setHint(this.hint);
  }
  onVCB(text) {
    const v = parseLength(text);
    if (v === null || v === 0) return this.app.flash('Jarak tidak dikenali: ' + text);
    if (this.fid) return this.create(v);
    if (fresh(this)) {
      this.app.undoStack.pop();
      this.model.restore(this.last.before);
      this.fid = this.last.fid;
      this.create(v);
    }
  }
}

// ================= Teks (label dengan garis penunjuk) =================
export class TextTool extends Tool {
  name = 'text';
  hint = 'Klik titik yang ingin diberi keterangan, lalu klik letak tulisannya. Klik 2x label dengan alat Pilih untuk mengubah.';
  reset() {
    super.reset();
    this.p = null;
    this.app.previewLabel = null;
  }
  onMove(e) {
    if (!this.p) {
      const inf = infer(this.viewer, this.model, e.x, e.y, {});
      this.lastInf = inf;
      this.app.showInference(inf);
      this.viewer.render();
      return;
    }
    this.app.showInference(null);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.viewer.camera.quaternion);
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(fwd, this.p);
    const q = this.viewer.ray(e.x, e.y).intersectPlane(pl, new THREE.Vector3());
    if (q) this.q = q;
    this.app.previewLabel = { p: this.p, q: this.q || this.p, text: this.defaultText };
    this.viewer.render();
  }
  textFor(inf) {
    const m = this.model;
    if (inf.type === 'endpoint' || inf.type === 'origin') {
      const p = inf.point;
      return `${formatLength(p.x, false)}; ${formatLength(p.y, false)}; ${formatLength(p.z, false)}`;
    }
    if ((inf.type === 'edge' || inf.type === 'midpoint') && m.edges.has(inf.edgeId)) return formatLength(m.edgeLength(inf.edgeId));
    if (inf.type === 'face' && inf.faceId && m.faces.has(inf.faceId)) return formatArea(m.faceArea(inf.faceId));
    if (inf.instanceId) {
      const d = this.app.root.defs.get(this.app.root.instances.get(inf.instanceId)?.defId);
      if (d) return d.name;
    }
    return '';
  }
  async onDown(e) {
    if (e.button !== 0) return;
    if (!this.p) {
      if (!this.lastInf) return;
      this.p = this.lastInf.point.clone();
      this.defaultText = this.textFor(this.lastInf) || 'Keterangan';
      this.q = this.p.clone();
      this.app.setHint('Klik letak tulisan.');
      return;
    }
    const p = this.p;
    const q = (this.q || p).clone();
    const res = await showDialog({ title: 'Teks keterangan', fields: [{ key: 'text', label: 'Tulisan', type: 'text', value: this.defaultText }], ok: 'Simpan' });
    if (res && res.text) {
      const before = this.model.snapshot();
      this.model.addLabel(p, q, res.text);
      this.app.commit(before);
    }
    this.reset();
    this.app.setHint(this.hint);
    this.viewer.render();
  }
}

// ================= Zoom jendela =================
export class ZoomWindowTool extends Tool {
  name = 'zoomwin';
  hint = 'Seret kotak di area yang ingin diperbesar.';
  onDown(e) {
    if (e.button === 0) this.down = { x: e.x, y: e.y };
  }
  onMove(e) {
    if (this.down && e.buttons & 1) this.app.showSelectBox(this.down, e);
  }
  onUp(e) {
    if (!this.down) return;
    this.app.showSelectBox(null);
    const a = this.down;
    this.down = null;
    const w = Math.abs(e.x - a.x);
    const h = Math.abs(e.y - a.y);
    const cx = (a.x + e.x) / 2;
    const cy = (a.y + e.y) / 2;
    this.app.pushCamera();
    const f = w < 5 || h < 5 ? 0.5 : Math.max(w / this.viewer.width, h / this.viewer.height);
    this.viewer.zoomToScreen(cx, cy, f);
    this.app.updateMarkerOnly();
  }
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

// Alat tambahan: lasso, garis bebas, persegi miring, busur, pie, ikuti jalur, busur derajat, sumbu,
// bidang potong, posisi kamera, jalan, lihat sekeliling, dan pemilih titik untuk benda gudang.
import * as THREE from 'three';
import { Tool } from './tools.js';
import { drawPlane, planeBasis, pointOnPlane } from './tools2.js';
import { infer, AXES, ASAL } from './inference.js';
import { parseLength, formatLength } from './units.js';
import { busurPusat, busurTigaTitik, persegiMiring, sederhanakan, sapukan, rangkaiJalur, sudutAntara } from './lengkung.js';

const Z = new THREE.Vector3(0, 0, 1);
const ABU = 0x5b6b8c;
const derajat = (r) => (Math.round(THREE.MathUtils.radToDeg(r) * 10) / 10).toLocaleString('id-ID') + '°';
const angkaId = (t) => parseFloat(String(t).trim().replace(',', '.'));

// tambahkan garis menyambung (dan bidangnya bila tertutup) ke model
export function gambarJalur(tool, pts, tertutup) {
  const m = tool.model;
  const ids = [];
  for (const p of pts) {
    const id = tool.resolveVertex({ type: 'typed', point: p });
    if (ids[ids.length - 1] !== id) ids.push(id);
  }
  if (ids.length > 2 && ids[0] === ids[ids.length - 1]) {
    ids.pop();
    tertutup = true;
  }
  for (let i = 0; i + 1 < ids.length; i++) m.addEdge(ids[i], ids[i + 1]);
  if (tertutup && ids.length > 2) {
    m.addEdge(ids[ids.length - 1], ids[0]);
    const datar = ids.length === new Set(ids).size && sebidang(ids.map((i) => m.pos(i)));
    const fid = datar ? m.addFace(ids) : null;
    if (fid) m.embedFace(fid);
  } else if (ids.length > 1) m.afterEdgeAdded(ids[ids.length - 2], ids[ids.length - 1]);
}

function sebidang(p) {
  if (p.length < 4) return true;
  const n = new THREE.Vector3();
  for (let i = 1; i + 1 < p.length; i++) {
    n.crossVectors(p[i].clone().sub(p[0]), p[i + 1].clone().sub(p[0]));
    if (n.lengthSq() > 1e-10) break;
  }
  n.normalize();
  return p.every((q) => Math.abs(q.clone().sub(p[0]).dot(n)) < 1e-4);
}

const titikKursor = (tool, e, opts = {}) => {
  const inf = infer(tool.viewer, tool.model, e.x, e.y, opts);
  tool.lastInf = inf;
  tool.app.showInference(inf);
  return inf;
};

// ================= Lasso =================
export class LassoTool extends Tool {
  name = 'lasso';
  hint = 'Tahan tombol kiri lalu lingkari benda. Searah jarum jam = hanya yang sepenuhnya di dalam; berlawanan = yang tersentuh juga. Shift = tambah.';
  onDown(e) {
    this.pts = [{ x: e.x, y: e.y }];
  }
  onMove(e) {
    if (!this.pts || !(e.buttons & 1)) return;
    this.pts.push({ x: e.x, y: e.y });
    this.gambar();
  }
  gambar() {
    const el = document.querySelector('#lasso path');
    if (el) el.setAttribute('d', this.pts ? 'M' + this.pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L') + 'Z' : '');
  }
  onUp(e) {
    const poly = this.pts;
    this.pts = null;
    this.gambar();
    if (!poly || poly.length < 4) return;
    let luas = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      luas += a.x * b.y - b.x * a.y;
    }
    const menyentuh = luas < 0; // layar: y ke bawah, jadi negatif = berlawanan jarum jam
    const dalam = (p) => {
      const s = this.viewer.toScreen(p);
      if (s.behind) return false;
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i];
        const b = poly[j];
        if (a.y > s.y !== b.y > s.y && s.x < ((b.x - a.x) * (s.y - a.y)) / (b.y - a.y) + a.x) c = !c;
      }
      return c;
    };
    const uji = (ps) => (menyentuh ? ps.some(dalam) : ps.every(dalam));
    const app = this.app;
    const sel = app.sel;
    if (!e.shift) app.clearSelection(false);
    if (!app.viewer.sembunyiLepas) {
      for (const f of this.model.faces.values()) if (uji(f.loop.map((v) => this.model.pos(v)))) sel.faces.add(f.id);
      for (const ed of this.model.edges.values()) if (uji([this.model.pos(ed.a), this.model.pos(ed.b)])) sel.edges.add(ed.id);
    }
    if (!app.ctx) {
      for (const [iid] of app.root.instances) {
        if (!app.terlihat(iid)) continue;
        const b = app.root.instanceBounds(iid);
        if (!b) continue;
        const ps = [];
        for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) ps.push(new THREE.Vector3(x, y, z));
        if (uji(ps)) sel.instances.add(iid);
      }
      app.expandKelompok();
    }
    app.refresh();
  }
  cancel() {
    this.pts = null;
    this.gambar();
    super.cancel();
  }
}

// ================= Garis bebas =================
export class FreehandTool extends Tool {
  name = 'freehand';
  hint = 'Tahan tombol kiri lalu gambar bebas di bidang/lantai. Ujung yang bertemu awal = menjadi bidang.';
  onDown(e) {
    if (e.button !== 0) return;
    const inf = titikKursor(this, e);
    if (!inf) return;
    const dp = drawPlane(this, inf, inf.point, e);
    this.plane = dp.plane;
    this.pts = [inf.point.clone()];
    this.layar = [{ x: e.x, y: e.y }];
  }
  onMove(e) {
    if (!this.pts) return void titikKursor(this, e);
    if (!(e.buttons & 1)) return;
    const l = this.layar[this.layar.length - 1];
    if (Math.hypot(e.x - l.x, e.y - l.y) < 4) return;
    const q = this.viewer.ray(e.x, e.y).intersectPlane(this.plane, new THREE.Vector3());
    if (!q) return;
    this.layar.push({ x: e.x, y: e.y });
    this.pts.push(q);
    this.viewer.clearOverlay();
    this.viewer.addLine(this.pts);
    this.viewer.render();
  }
  onUp(e) {
    const pts = this.pts;
    this.pts = null;
    this.viewer.clearOverlay();
    this.viewer.render();
    if (!pts || pts.length < 3) return;
    const px = this.viewer.pixelSize();
    const awal = this.layar[0];
    const tertutup = pts.length > 6 && Math.hypot(e.x - awal.x, e.y - awal.y) < 14;
    const halus = sederhanakan(pts, px * 2.5);
    if (tertutup && halus.length > 2 && halus[0].distanceTo(halus[halus.length - 1]) < px * 16) halus.pop();
    if (halus.length < 2) return;
    const before = this.model.snapshot();
    gambarJalur(this, halus, tertutup);
    this.app.commit(before);
  }
  cancel() {
    this.pts = null;
    super.cancel();
  }
}

// ================= Persegi miring (3 klik) =================
export class RotRectTool extends Tool {
  name = 'rrect';
  hint = 'Klik sudut pertama, lalu ujung sisi pertama (arahnya bebas), lalu lebarnya. Ketik panjang / lebar + Enter.';
  vcbLabel = 'Panjang';
  reset() {
    super.reset();
    this.a = null;
    this.b = null;
    this.q = null;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (!this.a) {
      titikKursor(this, e);
      return void this.viewer.render();
    }
    if (!this.b) {
      const q = pointOnPlane(this, e, this.plane, this.a);
      if (!q) return;
      this.q = q;
      this.viewer.addLine([this.a, q]);
      this.app.setVCB('Panjang', formatLength(this.a.distanceTo(q)));
    } else {
      const q = pointOnPlane(this, e, this.plane, this.b);
      if (!q) return;
      this.q = q;
      const pts = persegiMiring(this.a, this.b, q, this.n);
      this.viewer.addPolygon(pts);
      this.viewer.addLine([...pts, pts[0]]);
      this.app.setVCB('Lebar', formatLength(pts[1].distanceTo(pts[2])));
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.a) {
      const inf = this.lastInf || titikKursor(this, e);
      if (!inf) return;
      this.a = inf.point.clone();
      const dp = drawPlane(this, inf, this.a);
      this.n = dp.n;
      this.plane = dp.plane;
      return;
    }
    if (!this.q) return;
    if (!this.b) {
      if (this.q.distanceTo(this.a) > 1e-4) this.b = this.q.clone();
      return;
    }
    this.buat(persegiMiring(this.a, this.b, this.q, this.n));
  }
  onVCB(text) {
    const v = parseLength(text);
    if (!v || !this.a || !this.q) return this.app.flash('Klik sudut pertama dan arahkan dulu, lalu ketik ukurannya');
    if (!this.b) {
      this.b = this.a.clone().add(this.q.clone().sub(this.a).normalize().multiplyScalar(v));
      return;
    }
    const pts = persegiMiring(this.a, this.b, this.q, this.n);
    const s = pts[2].clone().sub(pts[1]);
    if (s.length() < 1e-9) return;
    s.setLength(v);
    this.buat([this.a, this.b, this.b.clone().add(s), this.a.clone().add(s)]);
  }
  buat(pts) {
    if (pts[1].distanceTo(pts[2]) < 1e-4) return;
    const before = this.model.snapshot();
    gambarJalur(this, pts, true);
    this.app.commit(before);
    this.reset();
    this.viewer.render();
  }
}

// ================= Busur pusat & pie =================
export class CenterArcTool extends Tool {
  name = 'arcc';
  pie = false;
  segs = 24;
  hint = 'Klik pusat, klik titik awal (jari-jari), gerakkan untuk sudut lalu klik. Ketik jari-jari / sudut + Enter; 32s = jumlah segmen.';
  vcbLabel = 'Jari-jari';
  reset() {
    super.reset();
    this.c = null;
    this.a = null;
    this.sudut = 0;
    this.q = null;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (!this.c) {
      titikKursor(this, e);
      return void this.viewer.render();
    }
    const q = pointOnPlane(this, e, this.plane, this.c);
    if (!q) return;
    this.q = q;
    if (!this.a) {
      this.viewer.addLine([this.c, q], ABU, true);
      this.app.setVCB('Jari-jari', formatLength(this.c.distanceTo(q)));
    } else {
      const s = sudutAntara(this.a.clone().sub(this.c), q.clone().sub(this.c), this.n);
      // sudut terus bertambah melewati 180 derajat mengikuti gerakan kursor
      let d = s - this.sudut;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.sudut = Math.max(-Math.PI * 2, Math.min(Math.PI * 2, this.sudut + d));
      const pts = busurPusat(this.c, this.a, this.n, this.sudut, this.segs);
      this.viewer.addLine(pts);
      this.viewer.addLine([this.c, this.a], ABU, true);
      this.viewer.addLine([this.c, pts[pts.length - 1]], ABU, true);
      if (this.pie) this.viewer.addPolygon([this.c, ...pts]);
      this.app.setVCB('Sudut', derajat(Math.abs(this.sudut)));
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.c) {
      const inf = this.lastInf || titikKursor(this, e);
      if (!inf) return;
      this.c = inf.point.clone();
      const dp = drawPlane(this, inf, this.c);
      this.n = dp.n;
      this.plane = dp.plane;
      return;
    }
    if (!this.q) return;
    if (!this.a) {
      if (this.q.distanceTo(this.c) > 1e-4) this.a = this.q.clone();
      return;
    }
    if (Math.abs(this.sudut) > 1e-3) this.buat(this.sudut);
  }
  onVCB(text) {
    const s = String(text).trim().match(/^(\d+)\s*s$/i);
    if (s) {
      this.segs = Math.max(3, Math.min(360, +s[1]));
      return this.app.flash(`${this.segs} segmen`);
    }
    if (!this.c) return this.app.flash('Klik titik pusat dulu');
    if (!this.a) {
      const r = parseLength(text);
      if (!r || r <= 0) return;
      const u = this.q && this.q.distanceTo(this.c) > 1e-6 ? this.q.clone().sub(this.c).normalize() : planeBasis(this.n).u;
      this.a = this.c.clone().addScaledVector(u, r);
      return;
    }
    const v = angkaId(text);
    if (!Number.isFinite(v) || !v) return this.app.flash('Ketik sudut dalam derajat, mis. 90');
    const tanda = this.sudut < 0 ? -1 : 1;
    this.buat(tanda * THREE.MathUtils.degToRad(Math.max(-360, Math.min(360, v))));
  }
  buat(sudut) {
    const penuh = Math.abs(sudut) > Math.PI * 2 - 1e-3;
    const pts = busurPusat(this.c, this.a, this.n, sudut, this.segs);
    if (penuh) pts.pop();
    const before = this.model.snapshot();
    if (this.pie && !penuh) gambarJalur(this, [this.c, ...pts], true);
    else gambarJalur(this, pts, penuh);
    this.app.commit(before);
    this.reset();
    this.viewer.render();
  }
}

export class PieTool extends CenterArcTool {
  name = 'pie';
  pie = true;
  hint = 'Klik pusat, titik awal, lalu sudutnya: hasilnya juring (pie) berbidang. Ketik sudut + Enter.';
}

// ================= Busur 3 titik =================
export class Arc3Tool extends Tool {
  name = 'arc3';
  segs = 24;
  hint = 'Klik titik awal, titik yang dilewati busur, lalu titik akhir. Ketik 16s = jumlah segmen.';
  reset() {
    super.reset();
    this.pts = [];
    this.q = null;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (!this.pts.length) {
      titikKursor(this, e);
      return void this.viewer.render();
    }
    const q = pointOnPlane(this, e, this.plane, this.pts[this.pts.length - 1]);
    if (!q) return;
    this.q = q;
    if (this.pts.length === 1) this.viewer.addLine([this.pts[0], q], ABU, true);
    else this.viewer.addLine(busurTigaTitik(this.pts[0], this.pts[1], q, this.segs));
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.pts.length) {
      const inf = this.lastInf || titikKursor(this, e);
      if (!inf) return;
      this.pts = [inf.point.clone()];
      this.plane = drawPlane(this, inf, inf.point).plane;
      return;
    }
    if (!this.q || this.q.distanceTo(this.pts[this.pts.length - 1]) < 1e-4) return;
    this.pts.push(this.q.clone());
    if (this.pts.length < 3) return;
    const before = this.model.snapshot();
    gambarJalur(this, busurTigaTitik(...this.pts, this.segs), false);
    this.app.commit(before);
    this.reset();
    this.viewer.render();
  }
  onVCB(text) {
    const s = String(text).trim().match(/^(\d+)\s*s?$/i);
    if (s) {
      this.segs = Math.max(2, Math.min(360, +s[1]));
      this.app.flash(`${this.segs} segmen`);
    }
  }
}

// ================= Ikuti jalur (Follow Me) =================
export class FollowMeTool extends Tool {
  name = 'followme';
  hint = 'Pilih dulu garis jalurnya (alat Pilih), lalu pakai alat ini dan klik bidang profil yang menempel di ujung jalur.';
  onMove(e) {
    const f = this.viewer.pickFace(e.x, e.y);
    const id = f && this.model.faces.has(f.faceId) ? f.faceId : null;
    if (id !== this.app.hoverFace) {
      this.app.hoverFace = id;
      this.app.refresh();
    }
  }
  onDown(e) {
    if (e.button !== 0) return;
    const f = this.viewer.pickFace(e.x, e.y);
    const m = this.model;
    if (!f || !m.faces.has(f.faceId)) return this.app.flash('Klik bidang profil (bukan grup/komponen)');
    const face = m.faces.get(f.faceId);
    const milikProfil = new Set();
    for (let i = 0; i < face.loop.length; i++) {
      const ed = m.findEdge(face.loop[i], face.loop[(i + 1) % face.loop.length]);
      if (ed) milikProfil.add(ed.id);
    }
    const dipilih = [...this.app.sel.edges].filter((id) => m.edges.has(id) && !milikProfil.has(id));
    if (!dipilih.length) return this.app.flash('Pilih garis jalur dulu dengan alat Pilih, lalu klik bidang profil', 4500);
    const r = rangkaiJalur(dipilih.map((id) => [m.edges.get(id).a, m.edges.get(id).b]));
    if (!r) return this.app.flash('Jalur harus satu rangkaian tersambung tanpa cabang', 4500);
    const profil = face.loop.map((v) => m.pos(v).clone());
    const tengah = profil.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(profil.length);
    let ids = r.ids;
    // mulai dari ujung jalur yang paling dekat dengan profil
    if (r.tertutup) {
      let k = 0;
      ids.forEach((v, i) => m.pos(v).distanceTo(tengah) < m.pos(ids[k]).distanceTo(tengah) && (k = i));
      ids = [...ids.slice(k), ...ids.slice(0, k)];
    } else if (m.pos(ids[ids.length - 1]).distanceTo(tengah) < m.pos(ids[0]).distanceTo(tengah)) ids = [...ids].reverse();
    const jalur = ids.map((v) => m.pos(v).clone());
    const cincin = sapukan(profil, jalur, r.tertutup);
    const before = m.snapshot();
    const mat = face.mat || null;
    m.removeFace(f.faceId);
    const titik = cincin.map((c) => c.map((p) => m.addVertex(p)));
    const tambah = (loop) => {
      const unik = loop.filter((v, i) => v !== loop[(i + 1) % loop.length]);
      if (unik.length < 3) return;
      const id = m.addFace(unik);
      if (id) m.faces.get(id).mat = mat;
    };
    const n = profil.length;
    const seg = r.tertutup ? jalur.length : jalur.length - 1;
    for (let s = 0; s < seg; s++) {
      const A = titik[s];
      const B = titik[(s + 1) % titik.length];
      for (let i = 0; i < n; i++) tambah([A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]]);
    }
    if (!r.tertutup) {
      tambah(titik[0]);
      tambah([...titik[titik.length - 1]].reverse());
    }
    this.app.hoverFace = null;
    this.app.clearSelection(false);
    this.app.commit(before);
    this.app.flash('Profil disapukan menyusuri jalur');
  }
}

// ================= Busur derajat =================
export class ProtractorTool extends Tool {
  name = 'protractor';
  hint = 'Klik titik sudut, klik arah acuan, lalu arahkan dan klik: dibuat garis bantu bersudut. Ketik derajat (mis. 30) atau kemiringan (1:8) + Enter.';
  vcbLabel = 'Sudut';
  reset() {
    super.reset();
    this.c = null;
    this.a = null;
    this.sudut = 0;
    this.q = null;
  }
  cincin(n) {
    const { u, v } = planeBasis(n);
    const r = this.viewer.pixelSize() * 55;
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const t = (i / 48) * Math.PI * 2;
      pts.push(this.c.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r));
    }
    this.viewer.addLine(pts, 0x1d7874);
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (!this.c) {
      titikKursor(this, e);
      return void this.viewer.render();
    }
    const q = pointOnPlane(this, e, this.plane, this.c);
    if (!q) return;
    this.q = q;
    this.cincin(this.n);
    if (!this.a) this.viewer.addLine([this.c, q], ABU, true);
    else {
      let s = sudutAntara(this.a.clone().sub(this.c), q.clone().sub(this.c), this.n);
      const langkah = THREE.MathUtils.degToRad(e.shift ? 0.1 : 5);
      if (this.viewer.toScreen(q).x !== undefined && Math.abs(s - Math.round(s / langkah) * langkah) < THREE.MathUtils.degToRad(1)) s = Math.round(s / langkah) * langkah;
      this.sudut = s;
      this.viewer.addLine([this.c, this.a], ABU, true);
      this.viewer.addLine([this.c, this.c.clone().add(this.a.clone().sub(this.c).applyAxisAngle(this.n, s))]);
      this.app.setVCB('Sudut', derajat(s));
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.c) {
      const inf = this.lastInf || titikKursor(this, e);
      if (!inf) return;
      this.c = inf.point.clone();
      const dp = drawPlane(this, inf, this.c);
      this.n = dp.n;
      this.plane = dp.plane;
      return;
    }
    if (!this.q) return;
    if (!this.a) {
      if (this.q.distanceTo(this.c) > 1e-4) this.a = this.q.clone();
      return;
    }
    this.buat(this.sudut);
  }
  onVCB(text) {
    if (!this.a) return this.app.flash('Klik titik sudut dan arah acuan dulu');
    const slope = String(text).match(/^\s*([\d.,]+)\s*:\s*([\d.,]+)\s*$/);
    const s = slope ? Math.atan2(angkaId(slope[1]), angkaId(slope[2])) : THREE.MathUtils.degToRad(angkaId(text));
    if (!Number.isFinite(s)) return this.app.flash('Ketik derajat (30) atau kemiringan (1:8)');
    this.buat(this.sudut < 0 ? -s : s);
  }
  buat(sudut) {
    const dir = this.a.clone().sub(this.c).applyAxisAngle(this.n, sudut).normalize();
    const before = this.model.snapshot();
    this.model.addGuideLine(this.c, dir);
    this.app.commit(before);
    this.app.flash(`Garis bantu ${derajat(sudut)}`);
    this.reset();
    this.viewer.render();
  }
}

// ================= Sumbu =================
export class AxesTool extends Tool {
  name = 'axes';
  hint = 'Klik titik asal baru, lalu klik arah sumbu merah (X). Klik 2x = kembalikan sumbu semula.';
  reset() {
    super.reset();
    this.o = null;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    const inf = titikKursor(this, e);
    if (this.o && inf) {
      const d = inf.point.clone().sub(this.o);
      d.z = 0;
      if (d.length() > 1e-6) {
        d.setLength(this.viewer.pixelSize() * 160);
        this.viewer.addLine([this.o, this.o.clone().add(d)], AXES.x.color);
        this.viewer.addLine([this.o, this.o.clone().add(new THREE.Vector3().crossVectors(Z, d))], AXES.y.color);
      }
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0 || !this.lastInf) return;
    if (!this.o) {
      this.o = this.lastInf.point.clone();
      return;
    }
    const d = this.lastInf.point.clone().sub(this.o);
    d.z = 0;
    if (d.length() < 1e-4) return;
    this.app.aturSumbu(this.o, Math.atan2(d.y, d.x));
    this.app.flash('Sumbu gambar dipindah. Klik 2x dengan alat Sumbu untuk mengembalikan.');
    this.reset();
    this.viewer.render();
  }
  onDblClick() {
    this.app.aturSumbu(ASAL.clone().set(0, 0, 0), 0);
    this.reset();
    this.viewer.render();
    this.app.flash('Sumbu dikembalikan');
  }
}

// ================= Bidang potong =================
export class SectionTool extends Tool {
  name = 'section';
  hint = 'Klik sebuah bidang untuk memotong di situ (bagian di depannya disembunyikan); klik lantai = potongan denah 3 m. Ketik jarak + Enter untuk menggeser. Ctrl = balik arah.';
  vcbLabel = 'Geser';
  sasaran(e) {
    const inst = this.viewer.pickInstance(e.x, e.y);
    const face = this.viewer.pickFace(e.x, e.y);
    let n = null;
    let p = null;
    if (inst && inst.normal && (!face || inst.distance < face.distance)) [n, p] = [inst.normal.clone(), inst.point];
    else if (face && this.model.faces.has(face.faceId)) [n, p] = [this.model.faceNormal(face.faceId).clone(), face.point];
    if (n && Math.abs(n.z) < 0.99) {
      // bidang tegak: normal diarahkan ke kamera, bagian depan yang dibuang
      if (n.dot(this.viewer.persp.position.clone().sub(p)) < 0) n.negate();
      return { n, p };
    }
    const q = p || this.viewer.ray(e.x, e.y).intersectPlane(new THREE.Plane(Z, 0), new THREE.Vector3());
    if (!q) return null;
    return { n: Z.clone(), p: new THREE.Vector3(q.x, q.y, q.z > 0.3 ? q.z - 0.01 : 3) };
  }
  onMove(e) {
    this.viewer.clearOverlay();
    const s = this.sasaran(e);
    if (s) {
      const { u, v } = planeBasis(s.n);
      const r = this.viewer.pixelSize() * 90;
      const k = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => s.p.clone().addScaledVector(u, a * r).addScaledVector(v, b * r));
      this.viewer.addLine(k, 0x1d7874);
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    const s = this.sasaran(e);
    if (!s) return;
    this.app.potong(s.n, s.p);
  }
  onKey(e, down) {
    if (down && e.key === 'Control' && this.viewer.potongan) {
      this.viewer.setPotongan(this.viewer.potongan.clone().negate());
      return true;
    }
    return super.onKey(e, down);
  }
  onVCB(text) {
    const v = parseLength(text);
    const pl = this.viewer.potongan;
    if (v === null || !pl) return this.app.flash('Buat bidang potong dulu');
    const baru = pl.clone();
    baru.constant -= v; // angka positif = potongan masuk lebih dalam
    this.viewer.setPotongan(baru);
    this.app.refreshPanel();
  }
}

// ================= Kamera: posisi, jalan, lihat sekeliling =================
function kameraKe(app, mata, sasaran) {
  const v = app.viewer;
  if (v.parallel) app.setParallel(false, false);
  v.persp.position.copy(mata);
  v.target.copy(sasaran);
  v.persp.up.set(0, 0, 1);
  v.persp.lookAt(v.target);
  v.render();
  app.updateMarkerOnly();
}

export class PositionCameraTool extends Tool {
  name = 'posisi';
  tinggi = 1.6;
  hint = 'Klik titik di lantai untuk berdiri di sana (seret = arah pandang). Ketik tinggi mata + Enter.';
  vcbLabel = 'Tinggi mata';
  activate() {
    super.activate();
    this.app.setVCB('Tinggi mata', formatLength(this.tinggi));
  }
  titik(e) {
    const inf = titikKursor(this, e);
    return inf ? inf.point.clone() : null;
  }
  onDown(e) {
    if (e.button !== 0) return;
    this.p = this.titik(e);
  }
  onMove(e) {
    this.viewer.clearOverlay();
    const q = this.titik(e);
    if (this.p && q && e.buttons & 1) this.viewer.addLine([this.p, q], 0x1d7874, true);
    this.viewer.render();
  }
  onUp(e) {
    const p = this.p;
    this.p = null;
    if (!p) return;
    this.app.pushCamera();
    const q = this.titik(e);
    const v = this.viewer;
    let d = q && q.distanceTo(p) > 0.5 ? q.sub(p) : v.target.clone().sub(v.persp.position);
    d.z = 0;
    if (d.length() < 1e-6) d = new THREE.Vector3(0, 1, 0);
    const mata = p.clone().add(new THREE.Vector3(0, 0, this.tinggi));
    this.viewer.clearOverlay();
    kameraKe(this.app, mata, mata.clone().add(d.setLength(5)));
    this.app.setTool('look');
  }
  onVCB(text) {
    const t = parseLength(text);
    if (!t || t <= 0) return;
    this.tinggi = t;
    const v = this.viewer;
    const mata = v.persp.position.clone();
    const d = v.target.clone().sub(mata);
    mata.z = t;
    kameraKe(this.app, mata, mata.clone().add(d));
  }
}

export class WalkTool extends Tool {
  name = 'walk';
  hint = 'Seret: atas/bawah = maju/mundur, kiri/kanan = belok. Tombol W A S D atau panah juga bisa. Shift = lari.';
  onDown(e) {
    this.prev = { x: e.x, y: e.y };
  }
  onMove(e) {
    if (!this.prev || !(e.buttons & 1)) return;
    const dx = e.x - this.prev.x;
    const dy = e.y - this.prev.y;
    this.prev = { x: e.x, y: e.y };
    this.jalan(-dy * 0.03 * (e.shift ? 3 : 1), 0, -dx * 0.004);
  }
  onUp() {
    this.prev = null;
  }
  jalan(maju, samping, belok) {
    const v = this.viewer;
    const mata = v.persp.position.clone();
    const d = v.target.clone().sub(mata);
    if (belok) d.applyAxisAngle(Z, belok);
    const f = new THREE.Vector3(d.x, d.y, 0).normalize();
    const r = new THREE.Vector3().crossVectors(f, Z);
    mata.addScaledVector(f, maju).addScaledVector(r, samping);
    kameraKe(this.app, mata, mata.clone().add(d));
  }
  onKey(e, down) {
    if (!down) return false;
    const k = e.key.toLowerCase();
    const s = e.shiftKey ? 3 : 1;
    const aksi = { w: [0.5, 0, 0], arrowup: [0.5, 0, 0], s: [-0.5, 0, 0], arrowdown: [-0.5, 0, 0], a: [0, -0.4, 0], d: [0, 0.4, 0], arrowleft: [0, 0, 0.08], arrowright: [0, 0, -0.08] }[k];
    if (!aksi) return false;
    e.preventDefault?.();
    this.jalan(aksi[0] * s, aksi[1] * s, aksi[2]);
    return true;
  }
}

export class LookTool extends Tool {
  name = 'look';
  hint = 'Seret untuk melihat sekeliling dari tempat berdiri.';
  onDown(e) {
    this.prev = { x: e.x, y: e.y };
  }
  onMove(e) {
    if (!this.prev || !(e.buttons & 1)) return;
    if (this.viewer.parallel) this.app.setParallel(false, false);
    this.viewer.orbit(-(e.x - this.prev.x) * 0.5, -(e.y - this.prev.y) * 0.5, this.viewer.persp.position.clone());
    this.prev = { x: e.x, y: e.y };
  }
  onUp() {
    this.prev = null;
  }
}

// ================= Pemilih titik untuk benda gudang (dinding, dock, ramp, gang, jalur) =================
export class TitikTool extends Tool {
  name = 'titik';
  hint = 'Klik titik-titik di lantai.';
  vcbLabel = 'Panjang';
  start({ judul, jumlah, selesai, pratinjau }) {
    this.cfg = { judul, jumlah, selesai, pratinjau };
    this.reset();
    this.app.setHint(`${judul}: klik titik awal${jumlah === 0 ? ', titik-titik berikutnya, lalu Enter atau klik 2x untuk selesai' : ', lalu titik akhir'}. Ketik panjang + Enter juga bisa.`);
  }
  reset() {
    super.reset();
    this.pts = [];
    this.q = null;
  }
  titik(e) {
    const inf = infer(this.viewer, this.model, e.x, e.y, { start: this.pts[this.pts.length - 1], lockAxis: this.lock });
    this.lastInf = inf;
    this.app.showInference(inf && inf.type !== 'face' && inf.type !== 'ground' ? inf : null);
    if (!inf) return null;
    const q = inf.point.clone();
    q.z = 0;
    return q;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    const q = this.titik(e);
    this.q = q;
    if (q && this.pts.length) {
      const semua = [...this.pts, q].map((p) => new THREE.Vector3(p.x, p.y, 0.03));
      this.viewer.addLine(semua, 0x1d7874);
      this.app.setVCB('Panjang', formatLength(this.pts[this.pts.length - 1].distanceTo(q)));
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0 || !this.cfg) return;
    const q = this.titik(e);
    if (!q) return;
    if (e.detail >= 2 && this.cfg.jumlah === 0) return this.akhiri();
    this.tambah(q);
  }
  tambah(q) {
    const last = this.pts[this.pts.length - 1];
    if (last && last.distanceTo(q) < 0.05) return;
    this.pts.push(q);
    if (this.cfg.jumlah && this.pts.length >= this.cfg.jumlah) this.akhiri();
  }
  akhiri() {
    if (this.pts.length < 2) return;
    const { selesai } = this.cfg;
    const pts = this.pts;
    this.reset();
    this.viewer.clearOverlay();
    this.app.setTool('select');
    selesai(pts);
  }
  onKey(e, down) {
    if (down && e.key === 'Enter' && this.pts.length >= 2) {
      this.akhiri();
      return true;
    }
    return super.onKey(e, down);
  }
  onVCB(text) {
    const v = parseLength(text);
    const last = this.pts[this.pts.length - 1];
    if (!v || !last || !this.q) return this.app.flash('Klik titik awal, arahkan, lalu ketik panjangnya');
    const d = this.q.clone().sub(last);
    if (d.length() < 1e-9) return;
    this.tambah(last.clone().add(d.setLength(v)));
  }
}

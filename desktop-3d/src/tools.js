// Alat-alat pemodelan.
import * as THREE from 'three';
import { infer, AXES, jangkauan } from './inference.js';
import { closestOnLineToRay, THEME } from './viewer.js';
import { parseLength, formatLength, formatArea } from './units.js';

export class Tool {
  constructor(app) {
    this.app = app;
    this.lock = null;
    this.lastInf = null;
  }
  get model() {
    return this.app.model;
  }
  get viewer() {
    return this.app.viewer;
  }
  activate() {
    this.reset();
    this.app.setHint(this.hint);
  }
  deactivate() {
    this.cancel();
  }
  reset() {
    this.lock = null;
    this.viewer.clearOverlay();
    this.app.showInference(null);
    this.app.setVCB(this.vcbLabel || '', '');
  }
  cancel() {
    this.reset();
    this.app.setHint(this.hint);
    this.viewer.render();
  }
  onMove() {}
  onDown() {}
  onUp() {}
  onDblClick() {}
  onVCB() {}
  // panah kanan/kiri/atas = kunci sumbu X/Y/Z, panah bawah = lepas; Shift = kunci sumbu yang sedang terinferensi
  onKey(e, down) {
    if (!down && e.key === 'Shift') {
      if (this.shiftLock) {
        this.lock = null;
        this.shiftLock = false;
        return true;
      }
      return false;
    }
    if (!down) return false;
    const map = { ArrowRight: 'x', ArrowLeft: 'y', ArrowUp: 'z' };
    if (map[e.key]) {
      this.lock = this.lock === map[e.key] ? null : map[e.key];
      return true;
    }
    if (e.key === 'ArrowDown') {
      this.lock = null;
      return true;
    }
    if (e.key === 'Shift' && this.lastInf && this.lastInf.type === 'axis' && !this.lock) {
      this.lock = this.lastInf.axis;
      this.shiftLock = true;
      return true;
    }
    return false;
  }
  // ubah hasil inferensi menjadi id titik nyata di model (memecah garis bila perlu)
  resolveVertex(inf) {
    const m = this.model;
    if (inf.type === 'endpoint' && m.verts.has(inf.vertexId)) return inf.vertexId;
    if ((inf.type === 'edge' || inf.type === 'midpoint') && m.edges.has(inf.edgeId)) return m.splitEdge(inf.edgeId, inf.point);
    // titik mungkin berada di tengah garis lain
    const ex = m.findVertex(inf.point);
    if (ex) return ex.id;
    for (const e of m.edges.values()) {
      const a = m.pos(e.a);
      const b = m.pos(e.b);
      const ab = b.clone().sub(a);
      const t = inf.point.clone().sub(a).dot(ab) / ab.lengthSq();
      if (t > 1e-6 && t < 1 - 1e-6 && a.clone().add(ab.multiplyScalar(t)).distanceTo(inf.point) < 1e-5) {
        return m.splitEdge(e.id, inf.point);
      }
    }
    return m.addVertex(inf.point);
  }
  // entitas di bawah kursor: garis, bidang, atau instance grup/komponen
  pickEntity(e) {
    const dim = this.app.pickDim(e.x, e.y);
    if (dim) return { type: 'dim', id: dim };
    const label = this.app.pickLabel(e.x, e.y);
    if (label) return { type: 'label', id: label };
    const edge = this.viewer.pickEdge(this.model, e.x, e.y, 6);
    if (edge) return { type: 'edge', id: edge.id };
    const face = this.viewer.pickFace(e.x, e.y);
    if (face) return { type: 'face', id: face.faceId, point: face.point };
    const inst = this.viewer.pickInstance(e.x, e.y);
    if (inst) return { type: 'instance', id: inst.instanceId, point: inst.point };
    const g = this.viewer.pickGuide(this.model, e.x, e.y, 5);
    if (g) return { type: 'guide', id: g.id };
    return null;
  }
  lineColor(inf) {
    return inf && inf.type === 'axis' ? AXES[inf.axis].color : THEME.preview;
  }
}

// ---------------- Pilih ----------------
export class SelectTool extends Tool {
  name = 'select';
  hint = 'Klik untuk memilih. Shift = tambah/kurangi. Klik 2x = bidang + garisnya, 3x = semua yang terhubung. Seret = kotak pilih.';
  onDown(e) {
    this.down = { x: e.x, y: e.y };
    this.dragging = false;
  }
  onMove(e) {
    if (!this.down || !(e.buttons & 1)) return;
    if (!this.dragging && Math.hypot(e.x - this.down.x, e.y - this.down.y) > 4) this.dragging = true;
    if (this.dragging) this.app.showSelectBox(this.down, e);
  }
  onUp(e) {
    if (!this.down) return;
    const sel = this.app.sel;
    if (this.dragging) {
      this.app.showSelectBox(null);
      const x0 = Math.min(this.down.x, e.x);
      const x1 = Math.max(this.down.x, e.x);
      const y0 = Math.min(this.down.y, e.y);
      const y1 = Math.max(this.down.y, e.y);
      const crossing = e.x < this.down.x; // kanan->kiri = memotong
      const inside = (vid) => {
        const s = this.viewer.toScreen(this.model.pos(vid));
        return !s.behind && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
      };
      const test = (vs) => (crossing ? vs.some(inside) : vs.every(inside));
      if (!e.shift && !e.ctrl) this.app.clearSelection(false);
      for (const f of this.model.faces.values()) if (test(f.loop)) sel.faces.add(f.id);
      for (const ed of this.model.edges.values()) if (test([ed.a, ed.b])) sel.edges.add(ed.id);
      for (const d of this.model.dims.values()) {
        const { a, b } = this.model.dimPoints(d);
        const pts = [a.clone().add(d.off), b.clone().add(d.off)].map((p) => this.viewer.toScreen(p));
        const ins = (q) => !q.behind && q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
        if (crossing ? pts.some(ins) : pts.every(ins)) sel.dims.add(d.id);
      }
      const inBox = (p) => {
        const q = this.viewer.toScreen(p);
        return !q.behind && q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
      };
      for (const l of this.model.labels.values()) if (inBox(l.q)) sel.labels.add(l.id);
      for (const g of this.model.guides.values()) if (g.kind === 'point' && inBox(g.p)) sel.guides.add(g.id);
      if (!this.app.ctx) {
        const root = this.app.root;
        for (const iid of root.instances.keys()) {
          const b = root.instanceBounds(iid);
          if (!b) continue;
          const pts = boxPoints(b).map((p) => this.viewer.toScreen(p));
          const ins = (s) => !s.behind && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
          if (crossing ? pts.some(ins) : pts.every(ins)) sel.instances.add(iid);
        }
        this.app.expandKelompok();
      }
    } else {
      const hit = this.pickEntity(e);
      // klik di luar grup yang sedang dibuka = keluar dari grup itu
      if (this.app.openKel && !e.shift && !e.ctrl && !(hit && hit.type === 'instance' && this.app.root.instances.get(hit.id)?.kel === this.app.openKel)) this.app.openKel = null;
      const edge = hit && hit.type === 'edge' ? { id: hit.id } : null;
      const face = hit && hit.type === 'face' ? { faceId: hit.id } : null;
      const toggle = (set, id) => (e.shift && set.has(id) ? set.delete(id) : set.add(id));
      if (hit && (hit.type === 'dim' || hit.type === 'guide' || hit.type === 'label')) {
        if (hit.type === 'label' && e.detail >= 2) {
          this.down = null;
          this.app.editLabel(hit.id);
          return;
        }
        if (!e.shift && !e.ctrl) this.app.clearSelection(false);
        toggle(hit.type === 'dim' ? sel.dims : hit.type === 'guide' ? sel.guides : sel.labels, hit.id);
      } else if (hit && hit.type === 'instance') {
        const kel = this.app.ctx ? null : this.app.root.instances.get(hit.id)?.kel;
        if (e.detail >= 2) {
          this.down = null;
          if (kel && this.app.openKel !== kel) this.app.openKelompok(hit.id);
          // klik beruntun yang baru saja membuka grup tidak langsung masuk edit
          else if (!kel || performance.now() - (this.app.kelOpenedAt || 0) > 600) {
            // rak & barang pustaka: klik 2x membuka pengaturannya (isi geometri lewat klik kanan › Edit)
            if (!this.app.ctx && this.app.bisaDiatur(hit.id)) this.app.pengaturan(hit.id);
            else this.app.enterEdit(hit.id);
          }
          return;
        }
        if (!e.shift && !e.ctrl) this.app.clearSelection(false);
        const ids = this.app.kelOf(hit.id);
        if (e.shift && sel.instances.has(hit.id)) ids.forEach((id) => sel.instances.delete(id));
        else ids.forEach((id) => sel.instances.add(id));
      } else if (!edge && !face) {
        if (!e.shift && !e.ctrl) this.app.clearSelection(false);
        // klik di ruang kosong saat mengedit komponen = keluar dari komponen
        if (this.app.ctx && !e.shift && !e.ctrl) {
          this.down = null;
          this.app.exitEdit();
          return;
        }
      } else if (e.detail >= 3) {
        const c = this.model.connected(face ? [face.faceId] : [], edge ? [edge.id] : []);
        if (!e.shift && !e.ctrl) this.app.clearSelection(false);
        c.faces.forEach((id) => sel.faces.add(id));
        c.edges.forEach((id) => sel.edges.add(id));
      } else if (e.detail === 2) {
        if (face) {
          const f = this.model.faces.get(face.faceId);
          sel.faces.add(f.id);
          for (const l of [f.loop, ...f.holes]) {
            for (let i = 0; i < l.length; i++) {
              const ed = this.model.findEdge(l[i], l[(i + 1) % l.length]);
              if (ed) sel.edges.add(ed.id);
            }
          }
        } else {
          sel.edges.add(edge.id);
          for (const f of this.model.facesOfEdge(edge.id)) sel.faces.add(f.id);
        }
      } else {
        if (!e.shift && !e.ctrl) this.app.clearSelection(false);
        if (edge) toggle(sel.edges, edge.id);
        else toggle(sel.faces, face.faceId);
      }
    }
    this.down = null;
    this.dragging = false;
    this.app.refresh();
  }
}

// ---------------- Garis ----------------
export class LineTool extends Tool {
  name = 'line';
  hint = 'Klik titik awal, lalu klik titik berikutnya. Ketik panjang + Enter. Panah = kunci sumbu, Esc = selesai.';
  vcbLabel = 'Panjang';
  reset() {
    super.reset();
    this.start = null;
    this.plane = null;
  }
  onMove(e) {
    const inf = infer(this.viewer, this.model, e.x, e.y, {
      start: this.start?.point,
      lockAxis: this.lock,
      plane: this.plane,
    });
    this.lastInf = inf;
    this.app.showInference(inf);
    this.viewer.clearOverlay();
    if (this.start && inf) {
      this.viewer.addLine([this.start.point, inf.point], this.lineColor(inf));
      this.app.setVCB('Panjang', formatLength(this.start.point.distanceTo(inf.point)));
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    const inf = this.lastInf || infer(this.viewer, this.model, e.x, e.y, {});
    if (!inf) return;
    if (!this.start) {
      this.start = { ...inf, point: inf.point.clone() };
      if (inf.type === 'face' && inf.faceId) {
        const pl = this.model.facePlane(inf.faceId);
        this.plane = new THREE.Plane(pl.n, -pl.d);
      }
      this.app.setHint('Klik titik berikutnya, atau ketik panjang lalu Enter. Esc = selesai.');
      return;
    }
    this.segment(inf);
  }
  segment(inf) {
    if (inf.point.distanceTo(this.start.point) < 1e-4) return;
    const before = this.model.snapshot();
    const a = this.resolveVertex(this.start);
    const b = this.resolveVertex(inf);
    const fid = this.model.addEdgeSplit(a, b).faces.length > 0;
    this.app.commit(before);
    if (fid) {
      // bidang terbentuk -> selesai, seperti kebiasaan menggambar
      this.reset();
      this.app.setHint(this.hint);
    } else {
      this.start = { type: 'endpoint', vertexId: b, point: this.model.pos(b).clone() };
    }
    this.viewer.clearOverlay();
    this.viewer.render();
  }
  onVCB(text) {
    if (!this.start || !this.lastInf) return;
    const len = parseLength(text);
    if (!len) return this.app.flash('Panjang tidak dikenali: ' + text);
    const dir = this.lastInf.point.clone().sub(this.start.point);
    if (dir.length() < 1e-9) return;
    const p = this.start.point.clone().add(dir.normalize().multiplyScalar(len));
    this.segment({ type: 'typed', point: p });
  }
}

// ---------------- Persegi panjang ----------------
export class RectTool extends Tool {
  name = 'rect';
  hint = 'Klik sudut pertama, lalu sudut berlawanan (arahkan ke titik yang lebih tinggi/rendah = persegi tegak). Panah: → tegak searah merah, ← tegak searah hijau, ↑ mendatar. Ketik "panjang;lebar" + Enter.';
  vcbLabel = 'Dimensi';
  reset() {
    super.reset();
    this.p1 = null;
    this.tetap = false; // bidang sudah ditentukan oleh bidang yang diklik pertama
    this.kunci = null; // dikunci tombol panah: 'x' | 'y' | 'z'
  }
  onKey(e, down) {
    if (!down) return false;
    const map = { ArrowRight: 'x', ArrowLeft: 'y', ArrowUp: 'z' };
    if (map[e.key] || e.key === 'ArrowDown') {
      this.kunci = map[e.key] && this.kunci !== map[e.key] ? map[e.key] : null;
      const nama = { x: 'tegak searah sumbu merah', y: 'tegak searah sumbu hijau', z: 'mendatar' }[this.kunci];
      this.app.flash(this.kunci ? `Persegi dikunci ${nama}` : 'Kunci arah persegi dilepas');
      if (this.lastE) this.onMove(this.lastE);
      return true;
    }
    return false;
  }
  // tetapkan arah persegi: u, v di bidangnya, n normal
  basis(u, v) {
    this.u = u.clone().normalize();
    this.v = v.clone().normalize();
    this.n = new THREE.Vector3().crossVectors(this.u, this.v).normalize();
    this.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.n, this.p1);
  }
  datar() {
    this.basis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));
    this.tegak = false;
  }
  // persegi tegak yang memuat arah mendatar h (sejajar sumbu bila hampir sejajar)
  tegakDari(h) {
    let u = new THREE.Vector3(h.x, h.y, 0);
    if (u.length() < 1e-6) {
      // lurus ke atas/bawah: pilih bidang yang paling menghadap kamera
      const f = this.viewer.camera.getWorldDirection(new THREE.Vector3());
      u = Math.abs(f.y) >= Math.abs(f.x) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    } else {
      u.normalize();
      if (Math.abs(u.x) > 0.995) u.set(Math.sign(u.x), 0, 0);
      else if (Math.abs(u.y) > 0.995) u.set(0, Math.sign(u.y), 0);
    }
    this.basis(u, new THREE.Vector3(0, 0, 1));
    this.tegak = true;
  }
  corners(q) {
    const d = q.clone().sub(this.p1);
    let du = d.dot(this.u);
    let dv = d.dot(this.v);
    let square = false;
    if (Math.abs(du) > 1e-3 && Math.abs(Math.abs(du) - Math.abs(dv)) / Math.abs(du) < 0.03) {
      dv = Math.sign(dv || 1) * Math.abs(du);
      square = true;
    }
    return { du, dv, square };
  }
  pts(du, dv) {
    const { p1, u, v } = this;
    return [
      p1.clone(),
      p1.clone().add(u.clone().multiplyScalar(du)),
      p1.clone().add(u.clone().multiplyScalar(du)).add(v.clone().multiplyScalar(dv)),
      p1.clone().add(v.clone().multiplyScalar(dv)),
    ];
  }
  onMove(e) {
    this.lastE = e;
    this.viewer.clearOverlay();
    if (!this.p1) {
      const inf = infer(this.viewer, this.model, e.x, e.y, {});
      this.lastInf = inf;
      this.app.showInference(inf);
      this.viewer.render();
      return;
    }
    const titikSnap = (inf) => inf && !['face', 'ground'].includes(inf.type);
    let inf;
    if (this.kunci) {
      if (this.kunci === 'z') this.datar();
      else this.tegakDari(this.kunci === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
      inf = infer(this.viewer, this.model, e.x, e.y, { plane: this.plane });
    } else if (this.tetap) {
      inf = infer(this.viewer, this.model, e.x, e.y, { plane: this.plane, excludeFaces: null });
    } else {
      // arah persegi mengikuti titik yang dituju: beda tinggi = persegi tegak, setinggi = mendatar.
      // Tanpa titik snap, arah terakhir dipertahankan.
      inf = infer(this.viewer, this.model, e.x, e.y, { start: this.p1 });
      if (titikSnap(inf)) {
        const d = inf.point.clone().sub(this.p1);
        if (Math.abs(d.z) > 1e-3) this.tegakDari(d);
        else this.datar();
      }
      if (!titikSnap(inf)) inf = infer(this.viewer, this.model, e.x, e.y, { plane: this.plane });
    }
    let q;
    if (!titikSnap(inf)) q = this.viewer.ray(e.x, e.y).intersectPlane(this.plane, new THREE.Vector3());
    else q = this.plane.projectPoint(inf.point, new THREE.Vector3());
    if (!q) return;
    const c = this.corners(q);
    this.cur = c;
    this.app.showInference(c.square ? { point: q, type: 'square', label: 'Persegi' } : titikSnap(inf) ? inf : null);
    const pts = this.pts(c.du, c.dv);
    this.viewer.addPolygon(pts);
    this.viewer.addLine([...pts, pts[0]]);
    this.app.setVCB('Dimensi', `${formatLength(Math.abs(c.du), false)}; ${formatLength(Math.abs(c.dv), false)}`);
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.p1) {
      const inf = this.lastInf;
      if (!inf) return;
      this.p1 = inf.point.clone();
      const faceId = inf.type === 'face' ? inf.faceId : inf.face ? inf.face.faceId : null;
      const hitInst = inf.type === 'face' && inf.instanceId ? this.viewer.pickInstance(e.x, e.y) : null;
      if (faceId && this.model.faces.has(faceId) && this.model.pointOnPlaneOf(faceId, this.p1, 1e-3)) {
        const b = this.model.faceBasis(faceId);
        // sejajarkan dengan sumbu dunia bila memungkinkan
        const pick = [AXES.x.dir, AXES.y.dir, AXES.z.dir].find((a) => Math.abs(a.dot(b.n)) < 1e-6);
        const u = pick ? pick.clone() : b.u;
        this.basis(u, new THREE.Vector3().crossVectors(b.n, u));
        this.tetap = true;
      } else if (hitInst && hitInst.normal) {
        // mulai di sisi grup/rak/komponen: persegi menempel di sisi itu
        const n = hitInst.normal;
        const pick = [AXES.x.dir, AXES.y.dir, AXES.z.dir].find((a) => Math.abs(a.dot(n)) < 1e-6);
        const u = pick ? pick.clone() : new THREE.Vector3().crossVectors(n, Math.abs(n.z) < 0.9 ? AXES.z.dir : AXES.x.dir).normalize();
        this.basis(u, new THREE.Vector3().crossVectors(n, u));
        this.tetap = true;
      } else this.datar();
      this.app.setHint('Klik sudut berlawanan (titik lebih tinggi/rendah = persegi tegak; panah = kunci arah), atau ketik "panjang;lebar" lalu Enter.');
      return;
    }
    if (this.cur) this.create(this.cur.du, this.cur.dv);
  }
  create(du, dv) {
    if (Math.abs(du) < 1e-4 || Math.abs(dv) < 1e-4) return;
    const before = this.model.snapshot();
    const ids = this.pts(du, dv).map((p) => this.resolveVertex({ type: 'typed', point: p }));
    const m = this.model;
    if (m.rectNeedsSplit(ids)) m.addLoopSplit(ids); // menimpa garis lain: dipecah di titik potongnya seperti menggambar garis
    else {
      const fid = m.addFace(ids);
      if (fid) m.embedFace(fid);
    }
    this.app.commit(before);
    this.lastRect = { before, p1: this.p1, u: this.u, v: this.v, n: this.n, du, dv };
    this.reset();
    this.app.setHint(this.hint);
    this.viewer.render();
  }
  onVCB(text) {
    const parts = text.split(/[;x×*]/i).map((s) => parseLength(s));
    if (parts.length !== 2 || parts.some((v) => !v)) return this.app.flash('Format dimensi: panjang;lebar (contoh 12;8)');
    const sgn = (v) => (v < 0 ? -1 : 1);
    if (this.p1 && this.cur) return this.create(parts[0] * sgn(this.cur.du), parts[1] * sgn(this.cur.dv));
    if (this.lastRect) {
      // ubah persegi yang baru dibuat
      const r = this.lastRect;
      this.app.undoStack.pop();
      this.model.restore(r.before);
      Object.assign(this, { p1: r.p1, u: r.u, v: r.v, n: r.n });
      this.create(parts[0] * sgn(r.du), parts[1] * sgn(r.dv));
    }
  }
}

// ---------------- Push/Pull ----------------
export class PushPullTool extends Tool {
  name = 'pushpull';
  hint = 'Klik bidang lalu gerakkan, klik lagi. Ketik jarak + Enter. Klik 2x = ulangi jarak terakhir. Ctrl = bidang asal tetap, Alt = stretch.';
  vcbLabel = 'Jarak';
  keep = false;
  stretch = false;
  reset() {
    super.reset();
    this.active = false;
    this.d = 0;
    if (this.app.hoverFace) {
      this.app.hoverFace = null;
      this.app.refresh();
    }
  }
  activate() {
    this.keep = false;
    this.stretch = false;
    super.activate();
  }
  opts() {
    return { keep: this.keep, stretch: this.stretch };
  }
  onKey(e, down) {
    if (e.key === 'Control' || e.key === 'Alt') {
      // ganti mode saat tombol dilepas, hanya bila ditekan sendirian (Ctrl+Z tidak ikut mengubah mode)
      if (down) return true;
      if (this.app.modTap !== e.key) return false;
      this.app.modTap = null;
      if (e.key === 'Control') {
        this.keep = !this.keep;
        if (this.keep) this.stretch = false;
        this.app.flash(this.keep ? 'Ctrl: ekstrusi baru, bidang asal tetap ada' : 'Push/Pull biasa');
      } else {
        this.stretch = !this.stretch;
        if (this.stretch) this.keep = false;
        this.app.flash(this.stretch ? 'Alt: mode Stretch (bidang sekitar ikut melar)' : 'Push/Pull biasa');
      }
      if (this.active) this.apply(this.d);
      return true;
    }
    return super.onKey(e, down);
  }
  onMove(e) {
    if (!this.active) {
      const hit = this.viewer.pickFace(e.x, e.y);
      const id = hit ? hit.faceId : null;
      if (id !== this.app.hoverFace) {
        this.app.hoverFace = id;
        this.app.refresh();
      }
      return;
    }
    const ray = this.viewer.ray(e.x, e.y);
    let d = closestOnLineToRay(this.p0, this.n, ray).t;
    let inf = null;
    const v = this.viewer.pickVertex(this.model, e.x, e.y, 10, this.ownVerts) || this.viewer.pickInstanceVertex(e.x, e.y, 10);
    if (v) {
      d = v.point.clone().sub(this.p0).dot(this.n);
      inf = { point: v.point, type: 'endpoint', label: 'Setinggi titik ujung' };
    } else {
      // setinggi bidang lain yang sejajar (mis. sisi seberang untuk membuat lubang tembus)
      const hit = this.viewer.pickFace(e.x, e.y);
      if (hit && this.oldFaces.has(hit.faceId) && hit.faceId !== this.fid) {
        const f = this.model.faces.get(hit.faceId);
        if (f && Math.abs(Math.abs(this.model.faceNormal(f).dot(this.n)) - 1) < 1e-6) {
          d = hit.point.clone().sub(this.p0).dot(this.n);
          inf = { point: hit.point, type: 'face', label: 'Setinggi bidang ini' };
        }
      }
    }
    this.apply(d);
    this.app.showInference(inf);
  }
  apply(d) {
    this.d = d;
    this.model.restore(this.before);
    this.model.pushPull(this.fid, d, this.opts());
    const mode = this.keep ? ' (Ctrl: bidang asal tetap)' : this.stretch ? ' (Alt: stretch)' : '';
    this.app.setVCB('Jarak', formatLength(d));
    this.app.setHint('Gerakkan lalu klik, atau ketik jarak + Enter. Esc = batal.' + mode);
    this.app.refresh();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.active) {
      const hit = this.viewer.pickFace(e.x, e.y);
      if (!hit) return;
      this.fid = hit.faceId;
      this.p0 = hit.point;
      this.n = this.model.faceNormal(hit.faceId);
      this.before = this.model.snapshot();
      this.oldFaces = new Set(this.model.faces.keys());
      this.ownVerts = this.model.verticesOf([hit.faceId], []);
      this.active = true;
      this.downAt = performance.now();
      this.app.hoverFace = null;
      this.app.setHint('Gerakkan mouse lalu klik, atau ketik jarak lalu Enter. Ctrl = bidang asal tetap, Alt = stretch, Esc = batal.');
      return;
    }
    // klik kedua yang sangat cepat = bagian dari klik ganda (ulangi jarak), bukan selesai
    if (performance.now() - this.downAt < 350 && this.lastDistance) {
      this.model.restore(this.before);
      this.reset();
      this.app.refresh();
      return;
    }
    this.finish();
  }
  finish() {
    if (Math.abs(this.d) < 1e-5) {
      this.model.restore(this.before);
      this.reset();
      this.app.refresh();
      return;
    }
    this.app.commit(this.before);
    this.last = { before: this.before, fid: this.fid, d: this.d, opts: this.opts() };
    this.lastDistance = this.d;
    this.reset();
    this.app.setHint(this.hint);
  }
  // klik 2x pada bidang = tarik sejauh jarak terakhir
  onDblClick(e) {
    if (!this.lastDistance) return;
    if (this.active) {
      // klik pertama dari klik ganda sudah memulai; batalkan dulu
      this.model.restore(this.before);
      this.reset();
    }
    const hit = this.viewer.pickFace(e.x, e.y);
    if (!hit) return;
    const before = this.model.snapshot();
    this.model.pushPull(hit.faceId, this.lastDistance, this.opts());
    this.app.commit(before);
    this.last = null;
    this.app.flash('Push/Pull diulang: ' + formatLength(this.lastDistance));
    this.app.refresh();
  }
  cancel() {
    if (this.active) this.model.restore(this.before);
    super.cancel();
    this.app.refresh();
  }
  onVCB(text) {
    const v = parseLength(text);
    if (v === null) return this.app.flash('Jarak tidak dikenali: ' + text);
    if (this.active) {
      this.apply((this.d < 0 ? -1 : 1) * v);
      this.finish();
    } else if (this.last) {
      // ubah jarak push/pull yang baru saja selesai
      this.app.undoStack.pop();
      this.model.restore(this.last.before);
      this.before = this.last.before;
      this.fid = this.last.fid;
      this.keep = this.last.opts.keep;
      this.stretch = this.last.opts.stretch;
      this.apply((this.last.d < 0 ? -1 : 1) * v);
      this.finish();
    }
  }
}

// ---------------- Pindah / Salin ----------------
export class MoveTool extends Tool {
  name = 'move';
  hint = 'Klik titik pegangan, lalu klik tujuan. Ctrl = salin. Setelah menyalin, ketik x5 untuk larik 5 buah atau /5 untuk membagi.';
  vcbLabel = 'Jarak';
  reset() {
    super.reset();
    this.active = false;
    this.undoBefore = null;
    this.posAwal = null;
    this.salinanCepat = [];
  }
  // dipanggil sesudah Tempel: hasil tempelan langsung ikut kursor
  startPasted(undoBefore, base) {
    const sel = this.app.sel;
    this.copy = false;
    this.ents = { faces: [...sel.faces], edges: [...sel.edges], instances: [...sel.instances] };
    this.verts = this.model.verticesOf(this.ents.faces, this.ents.edges);
    this.base = base.clone();
    this.before = this.model.snapshot();
    this.posAwal = this.ents.instances.length && !this.ents.faces.length && !this.ents.edges.length ? new Map(this.ents.instances.map((id) => [id, [...(this.model.instances.get(id)?.m || [])]])) : null;
    this.salinanCepat = [];
    this.undoBefore = undoBefore;
    this.active = true;
    this.delta = new THREE.Vector3();
    this.app.setHint('Gerakkan lalu klik untuk meletakkan tempelan. Esc = batal tempel.');
  }
  activate() {
    this.copy = false;
    super.activate();
  }
  onKey(e, down) {
    if (down && e.key === 'Control') {
      this.copy = !this.copy;
      this.app.flash(this.copy ? 'Mode salin aktif' : 'Mode pindah');
      if (this.active) this.onMove(this.lastE);
      return true;
    }
    return super.onKey(e, down);
  }
  onMove(e) {
    if (!e) return;
    this.lastE = e;
    const opts = this.active
      ? { start: this.base, lockAxis: this.lock, exclude: this.copy ? null : this.verts, excludeInstances: this.copy ? null : new Set(this.ents.instances) }
      : {};
    const inf = infer(this.viewer, this.model, e.x, e.y, opts);
    this.lastInf = inf;
    this.app.showInference(inf);
    if (!this.active || !inf) return;
    if (inf.point.distanceTo(this.base) > jangkauan(this.viewer)) return;
    this.delta = inf.point.clone().sub(this.base);
    this.apply(this.delta);
    this.viewer.clearOverlay();
    this.viewer.addLine([this.base, inf.point], this.lineColor(inf), true);
    this.viewer.render();
  }
  apply(delta, count = 1, divide = false) {
    const sel = this.app.sel;
    // jalur cepat: hanya grup/komponen/rak yang dipindah atau disalin satu kali (saat menyeret).
    // Tidak memulihkan seluruh model tiap gerakan mouse, sehingga rak massal tetap ringan digeser.
    if (count === 1 && this.posAwal && !this.ents.faces.length && !this.ents.edges.length) {
      const M0 = this.posAwal;
      for (const id of this.salinanCepat || []) this.model.instances.delete(id);
      this.salinanCepat = [];
      const T = new THREE.Matrix4().makeTranslation(delta.x, delta.y, delta.z);
      for (const [id, m] of M0) {
        const inst = this.model.instances.get(id);
        if (inst && m.length) inst.m = this.copy ? [...m] : new THREE.Matrix4().multiplyMatrices(T, new THREE.Matrix4().fromArray(m)).toArray();
      }
      if (this.copy) {
        sel.instances.clear();
        const pairs = [];
        for (const [id, m] of M0) {
          const src = this.model.instances.get(id);
          if (!src || !m.length) continue;
          const nid = this.model.addInstance(src.defId, new THREE.Matrix4().multiplyMatrices(T, new THREE.Matrix4().fromArray(m)), src.mat);
          pairs.push([id, nid]);
          this.salinanCepat.push(nid);
          sel.instances.add(nid);
        }
        this.model.copyKelompok(pairs);
      } else {
        sel.instances.clear();
        for (const id of M0.keys()) sel.instances.add(id);
      }
      this.app.setVCB('Jarak', formatLength(delta.length()));
      this.app.refresh();
      return;
    }
    this.posAwal = null;
    this.salinanCepat = [];
    this.model.restore(this.before);
    const insts = this.ents.instances || [];
    if (this.copy) {
      sel.faces.clear();
      sel.edges.clear();
      sel.instances.clear();
      for (let k = 1; k <= count; k++) {
        const step = delta.clone().multiplyScalar(divide ? k / count : k);
        const r = this.model.copyEntities(this.ents.faces, this.ents.edges, step);
        r.faces.forEach((id) => sel.faces.add(id));
        r.edges.forEach((id) => sel.edges.add(id));
        const pairs = [];
        for (const iid of insts) {
          const src = this.model.instances.get(iid);
          if (!src) continue;
          const M = new THREE.Matrix4().makeTranslation(step.x, step.y, step.z).multiply(new THREE.Matrix4().fromArray(src.m));
          const nid = this.model.addInstance(src.defId, M, src.mat);
          pairs.push([iid, nid]);
          sel.instances.add(nid);
        }
        this.model.copyKelompok(pairs);
      }
    } else {
      this.model.moveVerts(this.verts, delta);
      for (const iid of insts) this.model.translateInstance(iid, delta);
    }
    this.app.setVCB('Jarak', formatLength(delta.length()));
    this.app.refresh();
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.active) {
      const sel = this.app.sel;
      if (!sel.faces.size && !sel.edges.size && !sel.instances.size) {
        const hit = this.pickEntity(e);
        if (!hit || !['edge', 'face', 'instance'].includes(hit.type)) return;
        if (hit.type === 'edge') sel.edges.add(hit.id);
        else if (hit.type === 'instance') this.app.kelOf(hit.id).forEach((id) => sel.instances.add(id));
        else {
          // pilih seluruh benda yang terhubung agar mudah dipindah
          const c = this.model.connected([hit.id], []);
          c.faces.forEach((id) => sel.faces.add(id));
          c.edges.forEach((id) => sel.edges.add(id));
        }
      }
      if (!this.lastInf || this.app.blockedByLock()) return;
      this.ents = { faces: [...sel.faces], edges: [...sel.edges], instances: [...sel.instances] };
      this.verts = this.model.verticesOf(this.ents.faces, this.ents.edges);
      this.base = this.lastInf.point.clone();
      this.before = this.model.snapshot();
      this.posAwal = this.ents.instances.length && !this.ents.faces.length && !this.ents.edges.length ? new Map(this.ents.instances.map((id) => [id, [...(this.model.instances.get(id)?.m || [])]])) : null;
      this.salinanCepat = [];
      this.active = true;
      this.delta = new THREE.Vector3();
      this.app.setHint('Klik titik tujuan, atau ketik jarak lalu Enter. Ctrl = salin, Esc = batal.');
      this.app.refresh();
      return;
    }
    this.finish();
  }
  finish() {
    if (this.undoBefore) {
      this.app.commit(this.undoBefore);
      this.reset();
      this.app.setHint(this.hint);
      this.app.refresh();
      return;
    }
    if (!this.delta || this.delta.length() < 1e-6) {
      this.model.restore(this.before);
      this.reset();
      this.app.refresh();
      return;
    }
    this.app.commit(this.before);
    this.last = { before: this.before, ents: this.ents, verts: this.verts, delta: this.delta.clone(), copy: this.copy };
    this.reset();
    this.app.setHint(this.hint);
    this.app.refresh();
  }
  cancel() {
    if (this.active) this.model.restore(this.undoBefore || this.before);
    if (this.undoBefore) this.app.clearSelection(false);
    super.cancel();
    this.app.refresh();
  }
  onVCB(text) {
    const t = text.trim().toLowerCase();
    const arr = t.match(/^[x*](\d+)$/) || t.match(/^(\d+)[x*]$/);
    const div = t.match(/^\/(\d+)$/);
    if ((arr || div) && this.last && this.last.copy) {
      const n = parseInt((arr || div)[1], 10);
      if (n < 1 || n > 500) return this.app.flash('Jumlah larik 1–500');
      this.app.undoStack.pop();
      Object.assign(this, { before: this.last.before, ents: this.last.ents, verts: this.last.verts, copy: true });
      this.apply(this.last.delta, n, !!div);
      this.app.commit(this.before);
      this.app.flash(`${n} salinan dibuat`);
      this.copy = false;
      return;
    }
    const v = parseLength(text);
    if (v === null) return this.app.flash('Jarak tidak dikenali: ' + text);
    if (this.active && this.delta && this.delta.length() > 1e-9) {
      this.delta = this.delta.clone().normalize().multiplyScalar(v);
      this.apply(this.delta);
      this.finish();
    } else if (this.last) {
      this.app.undoStack.pop();
      Object.assign(this, { before: this.last.before, ents: this.last.ents, verts: this.last.verts, copy: this.last.copy });
      this.delta = this.last.delta.clone().normalize().multiplyScalar(v);
      this.apply(this.delta);
      this.finish();
    }
  }
}

// ---------------- Hapus ----------------
export class EraseTool extends Tool {
  name = 'erase';
  hint = 'Klik garis/bidang untuk menghapus, atau tahan dan seret melewati beberapa garis.';
  reset() {
    super.reset();
    this.marked = { faces: new Set(), edges: new Set(), instances: new Set(), dims: new Set(), guides: new Set(), labels: new Set() };
    this.down = false;
  }
  mark(e) {
    const hit = this.pickEntity(e);
    if (hit && hit.type === 'dim') this.marked.dims.add(hit.id);
    else if (hit && hit.type === 'guide') this.marked.guides.add(hit.id);
    else if (hit && hit.type === 'label') this.marked.labels.add(hit.id);
    else if (hit && hit.type === 'instance' && this.model.instances.get(hit.id)?.locked) this.app.flash('Grup/komponen terkunci');
    else if (hit && hit.type === 'edge') this.marked.edges.add(hit.id);
    else if (hit && hit.type === 'instance' && !this.model.instances.get(hit.id)?.locked) this.app.kelOf(hit.id).forEach((id) => this.marked.instances.add(id));
    else if (hit && hit.type === 'face' && !this.down) this.marked.faces.add(hit.id);
    this.app.refresh(this.marked);
  }
  onDown(e) {
    if (e.button !== 0) return;
    this.marked = { faces: new Set(), edges: new Set(), instances: new Set(), dims: new Set(), guides: new Set(), labels: new Set() };
    this.mark(e);
    this.down = true;
  }
  onMove(e) {
    if (this.down && e.buttons & 1) this.mark(e);
  }
  onUp() {
    if (!this.down) return;
    this.down = false;
    if (Object.values(this.marked).some((x) => x.size)) {
      const before = this.model.snapshot();
      for (const id of this.marked.faces) this.model.removeFace(id);
      for (const id of this.marked.edges) this.model.eraseEdge(id);
      for (const id of this.marked.instances) this.model.instances.delete(id);
      for (const id of this.marked.dims) this.model.dims.delete(id);
      for (const id of this.marked.guides) this.model.guides.delete(id);
      for (const id of this.marked.labels) this.model.labels.delete(id);
      this.model.pruneDefs();
      this.app.commit(before);
    }
    this.marked = { faces: new Set(), edges: new Set(), instances: new Set(), dims: new Set(), guides: new Set(), labels: new Set() };
    this.app.clearSelection();
  }
}

// ---------------- Cat (warna & material) ----------------
export class PaintTool extends Tool {
  name = 'paint';
  hint = 'Klik bidang, grup, atau bagian komponen (rak, orang) untuk mewarnai. Ctrl = bidang terhubung, Shift = bidang bermaterial sama, Alt = ambil material.';
  onMove(e) {
    const hit = this.viewer.pickFace(e.x, e.y);
    const id = hit ? hit.faceId : null;
    if (id !== this.app.hoverFace) {
      this.app.hoverFace = id;
      this.app.refresh();
    }
  }
  onDown(e) {
    if (e.button !== 0) return;
    const m = this.model;
    const hit = this.viewer.pickFace(e.x, e.y);
    if (!hit) {
      // mewarnai grup/komponen. Bagian tanpa material: warna instance (seperti biasa).
      // Bagian yang sudah bermaterial (rak, orang, model impor): bagian itu diganti warnanya di definisinya.
      const ih = this.viewer.pickInstance(e.x, e.y);
      if (!ih) return;
      const root = this.app.root;
      const inst = root.instances.get(ih.instanceId);
      if (!inst || this.app.ctx) return;
      if (inst.locked) return this.app.flash('Grup/komponen terkunci. Klik kanan › Buka kunci untuk mewarnai.');
      const key = ih.matKey || null;
      if (e.alt) return this.app.setMaterial(key || inst.mat || null);
      const mat = this.app.currentMaterial;
      const targets = this.app.sel.instances.has(inst.id) ? [...this.app.sel.instances] : [inst.id];
      const before = root.snapshot();
      let n = 0;
      if (!key) {
        for (const id of targets) {
          const it = root.instances.get(id);
          if ((it.mat || null) !== mat) n++;
          it.mat = mat;
        }
      } else {
        const defs = new Set(targets.map((id) => root.instances.get(id).defId));
        for (const did of defs) {
          const d = root.defs.get(did);
          if (!d) continue;
          let changed = false;
          for (const f of d.model.faces.values()) if (f.mat === key && key !== mat) {
            f.mat = mat;
            changed = true;
            n++;
          }
          if (changed) this.viewer.forgetDef(d.model);
        }
      }
      if (!n) return;
      this.app.commit(before);
      const shared = !key ? 0 : [...root.instances.values()].filter((i) => !targets.includes(i.id) && targets.some((t) => root.instances.get(t).defId === i.defId)).length;
      if (shared) this.app.flash(`Warna bagian komponen diganti (ikut ${shared} salinan lain)`);
      return;
    }
    const face = m.faces.get(hit.faceId);
    if (e.alt) {
      this.app.setMaterial(face.mat || null);
      return;
    }
    let targets;
    if (this.app.sel.faces.has(face.id)) targets = [...this.app.sel.faces];
    else if (e.ctrl) targets = m.connected([face.id], []).faces;
    else if (e.shift) targets = [...m.faces.values()].filter((f) => (f.mat || null) === (face.mat || null)).map((f) => f.id);
    else targets = [face.id];
    const mat = this.app.currentMaterial;
    if (targets.every((id) => (m.faces.get(id).mat || null) === mat)) return;
    const before = m.snapshot();
    for (const id of targets) m.faces.get(id).mat = mat;
    this.app.commit(before);
  }
  reset() {
    super.reset();
    if (this.app.hoverFace) {
      this.app.hoverFace = null;
      this.app.refresh();
    }
  }
}

// ---------------- Tempatkan komponen ----------------
export class PlaceTool extends Tool {
  name = 'place';
  hint = 'Gerakkan untuk memilih posisi lalu klik untuk menempatkan. Tab = putar 90°, Esc = batal.';
  // createdBefore: kondisi sebelum definisi baru dibuat (agar pembuatan rak tetap bisa diurungkan)
  // next(): dipanggil sesudah satu klik untuk menyiapkan definisi berikutnya (tempatkan beberapa sekaligus)
  start(defId, createdBefore = null, next = null) {
    this.defId = defId;
    this.next = next;
    this.placed = [];
    this.angle = this.keepAngle ? this.angle || 0 : 0;
    this.iid = null;
    this.createdBefore = createdBefore;
    this.before = createdBefore || this.model.snapshot();
  }
  matrix(p) {
    const def = this.model.defs.get(this.defId);
    if (def.meta?.pegangan === 'tengah') {
      // titik pegangan = titik asal komponen (mis. tengah telapak kaki orang)
      // benda dengan tinggi pasang sendiri (CCTV, lampu, AC…) selalu diukur dari lantai, bukan dari benda yang diklik
      if (def.meta.pasang !== undefined && def.meta.jenis !== 'orang') p = new THREE.Vector3(p.x, p.y, 0);
      return new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationZ(this.angle));
    }
    const b = def.model.bounds();
    // putar di sekitar pusat alas komponen, titik pegangan = pojok asal
    const cx = b ? (b.max.x - b.min.x) / 2 : 0;
    const cy = b ? (b.max.y - b.min.y) / 2 : 0;
    return new THREE.Matrix4()
      .makeTranslation(p.x, p.y, p.z)
      .multiply(new THREE.Matrix4().makeTranslation(cx, cy, 0))
      .multiply(new THREE.Matrix4().makeRotationZ(this.angle))
      .multiply(new THREE.Matrix4().makeTranslation(-cx, -cy, 0));
  }
  onMove(e) {
    if (!this.defId) return;
    this.lastE = e;
    const inf = infer(this.viewer, this.model, e.x, e.y, { excludeInstances: this.iid ? new Set([this.iid]) : null });
    this.app.showInference(inf);
    if (!inf) return;
    this.point = inf.point.clone();
    if (!this.iid) this.iid = this.model.addInstance(this.defId, this.matrix(this.point));
    else this.model.instances.get(this.iid).m = this.matrix(this.point).toArray();
    this.app.refresh();
  }
  onKey(e, down) {
    if (down && e.key === 'Tab') {
      e.preventDefault?.();
      this.angle += e.shiftKey ? Math.PI / 4 : Math.PI / 2;
      if (this.lastE) this.onMove(this.lastE);
      return true;
    }
    return super.onKey(e, down);
  }
  onDown(e) {
    if (e.button !== 0 || !this.iid) return;
    if (this.next) {
      // tempatkan beberapa: salinan tetap, siapkan definisi baru (variasi lain) di kursor
      this.placed.push(this.iid);
      const defId = this.next();
      this.iid = null;
      if (defId) {
        this.defId = defId;
        if (this.lastE) this.onMove(this.lastE);
        return;
      }
    }
    const id = this.iid || this.placed[this.placed.length - 1];
    const before = this.before;
    this.iid = null;
    this.defId = null;
    this.before = null;
    this.createdBefore = null;
    this.app.commit(before);
    this.app.clearSelection(false);
    this.app.sel.instances.add(id);
    this.placed = [];
    this.next = null;
    this.app.setTool('select');
    this.app.refresh();
  }
  cancel() {
    // batal menempatkan: buang salinan sementara, tetapi definisi baru tetap ada di daftar komponen
    if (this.iid) this.model.instances.delete(this.iid);
    if (this.placed && this.placed.length && this.before) {
      // mode beberapa: yang sudah diklik tetap ada sebagai satu langkah urungkan
      const before = this.before;
      const ids = this.placed;
      // variasi yang sedang di kursor belum dipakai: buang dari daftar komponen
      if (this.defId && this.model.instanceCount(this.defId) === 0) this.model.defs.delete(this.defId);
      this.iid = null;
      this.placed = [];
      this.next = null;
      this.defId = null;
      this.before = null;
      this.createdBefore = null;
      this.app.commit(before);
      this.app.clearSelection(false);
      ids.forEach((id) => this.app.sel.instances.add(id));
      super.cancel();
      this.app.refresh();
      return;
    }
    const created = this.createdBefore;
    this.iid = null;
    this.defId = null;
    this.before = null;
    this.createdBefore = null;
    if (created) this.app.commit(created);
    super.cancel();
    this.app.refresh();
  }
  deactivate() {
    this.cancel();
  }
}

// ---------------- Meteran ----------------
export class TapeTool extends Tool {
  name = 'tape';
  hint = 'Klik dua titik untuk mengukur (membuat titik bantu). Klik garis lalu geser = garis bantu sejajar; ketik jarak + Enter. Ctrl = garis bantu aktif/mati.';
  vcbLabel = 'Jarak';
  guides = true;
  reset() {
    super.reset();
    this.p1 = null;
    this.line = null;
  }
  onKey(e, down) {
    if (down && e.key === 'Control') {
      this.guides = !this.guides;
      this.app.flash(this.guides ? 'Meteran membuat garis/titik bantu' : 'Meteran hanya mengukur');
      return true;
    }
    return super.onKey(e, down);
  }
  // titik kursor untuk garis bantu sejajar: tegak lurus dari garis acuan
  parallelPoint(e) {
    const inf = infer(this.viewer, this.model, e.x, e.y, { start: this.p1, lockAxis: this.lock });
    this.lastInf = inf;
    this.app.showInference(inf);
    if (!inf) return null;
    const d = inf.point.clone().sub(this.p1);
    const off = d.addScaledVector(this.line.dir, -d.dot(this.line.dir));
    return { off, point: this.p1.clone().add(off) };
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (this.line) {
      const r = this.parallelPoint(e);
      if (r) {
        this.off = r.off;
        const a = r.point.clone().addScaledVector(this.line.dir, -60);
        const b = r.point.clone().addScaledVector(this.line.dir, 60);
        this.viewer.addLine([a, b], 0x5b6b8c, true);
        this.viewer.addLine([this.p1, r.point], 0xe8743b, true);
        this.app.setVCB('Jarak', formatLength(r.off.length()));
      }
      this.viewer.render();
      return;
    }
    const inf = infer(this.viewer, this.model, e.x, e.y, { start: this.p1, lockAxis: this.lock });
    this.lastInf = inf;
    this.app.showInference(inf);
    if (this.p1 && inf) {
      this.viewer.addLine([this.p1, inf.point], this.lineColor(inf), true);
      this.app.setVCB('Jarak', formatLength(this.p1.distanceTo(inf.point)));
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0 || !this.lastInf) return;
    const inf = this.lastInf;
    if (!this.p1) {
      this.p1 = inf.point.clone();
      // klik pada garis (bukan ujungnya) atau garis bantu = buat garis bantu sejajar
      let dir = null;
      if (this.guides && (inf.type === 'edge' || inf.type === 'midpoint') && this.model.edges.has(inf.edgeId)) {
        const ed = this.model.edges.get(inf.edgeId);
        dir = this.model.pos(ed.b).clone().sub(this.model.pos(ed.a)).normalize();
      } else if (this.guides && inf.type === 'guide') dir = this.model.guides.get(inf.guideId)?.dir.clone();
      if (dir) {
        this.line = { dir };
        this.off = new THREE.Vector3();
        this.app.setHint('Geser ke samping lalu klik, atau ketik jarak garis bantu + Enter.');
      }
      return;
    }
    if (this.line) return this.makeParallel(this.off);
    const p2 = inf.point.clone();
    const d = this.p1.distanceTo(p2);
    const dv = p2.clone().sub(this.p1);
    this.app.flash(`Jarak: ${formatLength(d)}  (ΔX ${formatLength(Math.abs(dv.x))}, ΔY ${formatLength(Math.abs(dv.y))}, ΔZ ${formatLength(Math.abs(dv.z))})`, 6000);
    if (this.guides && d > 1e-4) {
      const before = this.model.snapshot();
      this.model.addGuidePoint(p2);
      this.app.commit(before);
    }
    this.reset();
  }
  makeParallel(off) {
    if (!off || off.length() < 1e-5) return;
    const before = this.model.snapshot();
    this.model.addGuideLine(this.p1.clone().add(off), this.line.dir);
    this.app.commit(before);
    this.app.flash(`Garis bantu dibuat sejauh ${formatLength(off.length())}`);
    this.reset();
    this.app.setHint(this.hint);
  }
  onVCB(text) {
    if (!this.line) return;
    const v = parseLength(text);
    if (!v) return this.app.flash('Jarak tidak dikenali: ' + text);
    if (!this.off || this.off.length() < 1e-6) return this.app.flash('Geser dulu ke arah garis bantu, lalu ketik jaraknya.');
    this.makeParallel(this.off.clone().normalize().multiplyScalar(v));
  }
}

// ---------------- Ukuran (dimensi) ----------------
// Klik titik awal, klik titik akhir, lalu geser mouse untuk menaruh garis ukur dan klik sekali lagi.
export class DimTool extends Tool {
  name = 'dim';
  hint = 'Klik titik awal ukuran, lalu titik akhir. Klik garis = ukur garis itu. Geser untuk menaruh garis ukur, klik untuk selesai. Panah ↑ = tegak lurus lantai. Untuk celah sempit lebih mudah pakai Jarak Otomatis (J).';
  vcbLabel = 'Ukuran';
  reset() {
    super.reset();
    this.a = null;
    this.b = null;
    this.off = null;
    this.app.previewDim = null;
  }
  endpointId(inf) {
    return inf && inf.type === 'endpoint' && this.model.verts.has(inf.vertexId) ? inf.vertexId : null;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    if (!this.b) {
      const inf = infer(this.viewer, this.model, e.x, e.y, { start: this.a?.point, lockAxis: this.lock });
      this.lastInf = inf;
      this.app.showInference(inf);
      this.app.previewDim = this.a && inf ? { a: this.a.point, b: inf.point, off: new THREE.Vector3() } : null;
      if (this.a && inf) {
        this.viewer.addLine([this.a.point, inf.point], this.lineColor(inf), true);
        this.app.setVCB('Ukuran', formatLength(this.a.point.distanceTo(inf.point)));
      }
    } else {
      this.app.showInference(null);
      this.off = this.offsetAt(e.x, e.y);
      this.app.previewDim = { a: this.a.point, b: this.b.point, off: this.off };
    }
    this.viewer.render();
  }
  // geseran garis ukur: tegak lurus garis a-b, pada bidang sumbu yang paling menghadap kamera
  offsetAt(sx, sy) {
    const a = this.a.point;
    const d = this.b.point.clone().sub(a).normalize();
    const ray = this.viewer.ray(sx, sy);
    let best = null;
    for (const ax of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]) {
      const u = ax.clone().addScaledVector(d, -ax.dot(d));
      if (u.lengthSq() < 1e-6) continue;
      u.normalize();
      const n = new THREE.Vector3().crossVectors(d, u).normalize();
      const facing = Math.abs(n.dot(ray.direction));
      if (facing < 0.05) continue;
      if (!best || facing > best.facing) best = { u, n, facing };
    }
    if (!best) return new THREE.Vector3();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(best.n, a);
    const hit = ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return this.off || new THREE.Vector3();
    return best.u.clone().multiplyScalar(hit.sub(a).dot(best.u));
  }
  onDown(e) {
    if (e.button !== 0) return;
    if (!this.a) {
      const inf = this.lastInf;
      if (!inf) return;
      // klik di tengah garis = langsung ukur garis itu
      if ((inf.type === 'edge' || inf.type === 'midpoint') && this.model.edges.has(inf.edgeId)) {
        const ed = this.model.edges.get(inf.edgeId);
        this.a = { point: this.model.pos(ed.a).clone(), vid: ed.a };
        this.b = { point: this.model.pos(ed.b).clone(), vid: ed.b };
        this.app.setHint('Geser untuk menaruh garis ukur, lalu klik. Esc = batal.');
        this.onMove(e);
        return;
      }
      this.a = { point: inf.point.clone(), vid: this.endpointId(inf) };
      this.app.setHint('Klik titik akhir ukuran. Esc = batal.');
      return;
    }
    if (!this.b) {
      const inf = this.lastInf;
      if (!inf || inf.point.distanceTo(this.a.point) < 1e-4) return;
      this.b = { point: inf.point.clone(), vid: this.endpointId(inf) };
      this.app.setHint('Geser untuk menaruh garis ukur, lalu klik. Esc = batal.');
      this.onMove(e);
      return;
    }
    const off = this.offsetAt(e.x, e.y);
    const before = this.model.snapshot();
    this.model.addDimension(this.a.point, this.b.point, off, this.a.vid, this.b.vid);
    this.reset();
    this.app.setHint(this.hint);
    this.app.commit(before);
  }
}

// ---------------- Jarak otomatis ----------------
// Tunjuk satu permukaan: jarak tegak lurus ke benda terdekat di depannya langsung tampil; klik = simpan ukurannya.
export class CelahTool extends Tool {
  name = 'celah';
  hint = 'Arahkan ke satu permukaan (mis. atas barang, sisi rak, bawah beam): jarak ke benda di depannya langsung tampil. Klik = simpan ukurannya.';
  vcbLabel = 'Jarak';
  reset() {
    super.reset();
    this.app.previewDim = null;
    this.hasil = null;
  }
  onMove(e) {
    this.viewer.clearOverlay();
    const r = (this.hasil = this.viewer.jarakBebas(e.x, e.y));
    this.app.previewDim = null;
    if (r) for (const s of r.tepi) this.viewer.addLine(s, 0xe8743b);
    if (r && r.jarak !== null) {
      this.viewer.addLine([r.a, r.b], 0xe8743b);
      this.app.previewDim = { a: r.a, b: r.b, off: new THREE.Vector3() };
    }
    this.app.setVCB('Jarak', !r ? '' : r.jarak === null ? 'kosong' : formatLength(r.jarak));
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    this.onMove(e);
    const r = this.hasil;
    if (!r) return this.app.flash('Arahkan ke permukaan benda dulu');
    if (r.jarak === null) return this.app.flash('Tidak ada benda di depan permukaan ini');
    const before = this.model.snapshot();
    this.model.addDimension(r.a, r.b, new THREE.Vector3());
    this.reset();
    this.app.commit(before);
    this.app.flash(`Jarak ${formatLength(r.jarak)} disimpan. Ctrl+Z = batal.`, 4000);
  }
}

// ---------------- Kamera ----------------
class DragTool extends Tool {
  onDown(e) {
    this.prev = { x: e.x, y: e.y };
    document.getElementById('viewport')?.classList.add('grabbing');
  }
  onMove(e) {
    if (!this.prev || !(e.buttons & 1)) return;
    this.drag(e.x - this.prev.x, e.y - this.prev.y, e);
    this.prev = { x: e.x, y: e.y };
  }
  onUp() {
    this.prev = null;
    document.getElementById('viewport')?.classList.remove('grabbing');
  }
  deactivate() {
    this.onUp();
    super.deactivate?.();
  }
}

export class OrbitTool extends DragTool {
  name = 'orbit';
  hint = 'Seret untuk memutar pandangan mengelilingi titik di bawah kursor. Di alat apa pun: tombol tengah atau klik kanan + seret = orbit, tambah Shift = geser.';
  onDown(e) {
    super.onDown(e);
    this.pivot = this.viewer.orbitPivot(e.x, e.y);
  }
  drag(dx, dy, e) {
    // seperti biasa: tahan Shift saat Orbit = geser
    if (e && e.shift) return this.viewer.pan(dx, dy, this.pivot);
    this.viewer.orbit(dx, dy, this.pivot);
    this.app.updateMarkerOnly();
  }
}

export class PanTool extends DragTool {
  name = 'pan';
  hint = 'Seret untuk menggeser pandangan; titik yang dipegang ikut kursor. (Shift + tombol tengah/kanan juga menggeser.)';
  onDown(e) {
    super.onDown(e);
    this.anchor = this.viewer.orbitPivot(e.x, e.y);
  }
  drag(dx, dy) {
    this.viewer.pan(dx, dy, this.anchor);
  }
}

export class ZoomTool extends DragTool {
  name = 'zoom';
  hint = 'Seret ke atas/bawah untuk zoom. (Roda mouse juga zoom ke arah kursor.)';
  onDown(e) {
    super.onDown(e);
    this.anchor = { x: e.x, y: e.y };
  }
  drag(dx, dy) {
    this.viewer.zoom(Math.pow(1.01, dy), this.anchor.x, this.anchor.y);
  }
}

export { formatArea };

function boxPoints(b) {
  const out = [];
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new THREE.Vector3(x, y, z));
  return out;
}

// ---------- Pilih area di lantai (untuk rak massal / blok tumpuk / grid kolom) ----------
export class AreaTool extends Tool {
  name = 'area';
  hint = 'Klik pojok pertama area di lantai, lalu pojok seberangnya. Atau ketik "panjang;lebar" + Enter setelah klik pertama.';
  vcbLabel = 'Area';
  start(cb, judul) {
    this.cb = cb;
    this.judul = judul || 'area';
    this.reset();
    this.app.setHint(`${this.judul}: ` + this.hint);
  }
  reset() {
    super.reset();
    this.p1 = null;
    this.cur = null;
  }
  titik(e) {
    const inf = infer(this.viewer, this.model, e.x, e.y, {});
    this.lastInf = inf;
    let q = null;
    if (inf && inf.type !== 'face' && inf.type !== 'ground') q = inf.point.clone();
    else q = this.viewer.ray(e.x, e.y).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
    if (q) q.z = 0;
    return { q, inf };
  }
  gambar(q) {
    const p = this.p1;
    const z = 0.02;
    const pts = [new THREE.Vector3(p.x, p.y, z), new THREE.Vector3(q.x, p.y, z), new THREE.Vector3(q.x, q.y, z), new THREE.Vector3(p.x, q.y, z)];
    this.viewer.addPolygon(pts, 0x2f6fc0, 0.18);
    this.viewer.addLine([...pts, pts[0]], 0x2f6fc0);
  }
  onMove(e) {
    this.viewer.clearOverlay();
    const { q, inf } = this.titik(e);
    this.app.showInference(inf && inf.type !== 'face' && inf.type !== 'ground' ? inf : null);
    if (this.p1 && q) {
      this.cur = q;
      this.gambar(q);
      this.app.setVCB('Area', `${formatLength(Math.abs(q.x - this.p1.x), false)}; ${formatLength(Math.abs(q.y - this.p1.y), false)}`);
    }
    this.viewer.render();
  }
  onDown(e) {
    if (e.button !== 0) return;
    const { q } = this.titik(e);
    if (!q) return;
    if (!this.p1) {
      this.p1 = q;
      this.app.setHint(`${this.judul}: klik pojok seberang, atau ketik "panjang;lebar" lalu Enter (mis. 60;40).`);
      return;
    }
    this.selesai(q);
  }
  selesai(q) {
    const a = { x0: Math.min(this.p1.x, q.x), x1: Math.max(this.p1.x, q.x), y0: Math.min(this.p1.y, q.y), y1: Math.max(this.p1.y, q.y) };
    if (a.x1 - a.x0 < 0.5 || a.y1 - a.y0 < 0.5) return this.app.flash('Area terlalu kecil');
    const cb = this.cb;
    this.reset();
    this.viewer.clearOverlay();
    this.app.setTool('select');
    cb && cb(a);
  }
  onVCB(text) {
    if (!this.p1) return this.app.flash('Klik pojok pertama dulu');
    const parts = text.split(/[;x×]/i).map((s) => parseLength(s.trim()));
    if (parts.length < 2 || parts.some((v) => v === null || v <= 0)) return this.app.flash('Ketik panjang;lebar, mis. 60;40');
    const sx = this.cur && this.cur.x < this.p1.x ? -1 : 1;
    const sy = this.cur && this.cur.y < this.p1.y ? -1 : 1;
    this.selesai(new THREE.Vector3(this.p1.x + sx * parts[0], this.p1.y + sy * parts[1], 0));
  }
  cancel() {
    this.viewer.clearOverlay();
    super.cancel();
  }
}

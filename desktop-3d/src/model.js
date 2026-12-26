// Mesin geometri: titik (vertex), garis (edge), dan bidang (face).
// Satuan internal: meter. Sumbu Z = atas.
import { Vector3, Vector2, ShapeUtils, Matrix4 } from 'three';

export const TOL = 1e-5;

export class Model {
  constructor() {
    this.clear();
  }

  clear() {
    this.verts = new Map(); // id -> {id, p: Vector3}
    this.edges = new Map(); // id -> {id, a, b}
    this.faces = new Map(); // id -> {id, loop: [vid], holes: [[vid]]}
    this.edgeIndex = new Map(); // "min:max" -> edge id
    // Group/Component: definisi (geometri bersama) dan instance (salinan + posisi/arah)
    this.defs = new Map(); // id -> {id, name, type: 'group'|'component', model: Model, meta}
    this.instances = new Map(); // id -> {id, defId, m: number[16] (Matrix4), mat}
    // Ukuran (dimensi): dua titik + geseran garis ukur. va/vb = titik model yang diikuti bila ada.
    this.dims = new Map(); // id -> {id, a: Vector3, b: Vector3, off: Vector3, va, vb}
    // Garis/titik bantu (guide): garis tak hingga lewat p searah dir, atau titik p
    this.guides = new Map(); // id -> {id, kind: 'line'|'point', p: Vector3, dir: Vector3|null}
    // Label teks dengan garis penunjuk: titik acuan p, letak tulisan q
    this.labels = new Map(); // id -> {id, p: Vector3, q: Vector3, text}
    this.nextId = 1;
  }

  newId() {
    return this.nextId++;
  }

  // ---------- Simpan / muat ----------
  toJSON() {
    return {
      format: 'esa-model',
      versi: 1,
      v: [...this.verts.values()].map((v) => [v.id, v.p.x, v.p.y, v.p.z]),
      e: [...this.edges.values()].map((e) => (e.soft ? [e.id, e.a, e.b, 1] : [e.id, e.a, e.b])),
      f: [...this.faces.values()].map((f) => ({ id: f.id, loop: f.loop, holes: f.holes, ...(f.mat ? { mat: f.mat } : {}) })),
      n: this.nextId,
      ...(this.defs.size
        ? { defs: [...this.defs.values()].map((d) => ({ id: d.id, name: d.name, type: d.type, meta: d.meta || null, geo: d.model.toJSON() })) }
        : {}),
      ...(this.instances.size
        ? { inst: [...this.instances.values()].map((i) => ({ id: i.id, defId: i.defId, m: i.m, mat: i.mat || null, ...(i.hidden ? { hidden: true } : {}), ...(i.locked ? { locked: true } : {}), ...(i.kel ? { kel: i.kel } : {}), ...(i.lapis ? { lapis: i.lapis } : {}) })) }
        : {}),
      ...(this.guides.size ? { guide: [...this.guides.values()].map((g) => ({ id: g.id, kind: g.kind, p: g.p.toArray(), dir: g.dir ? g.dir.toArray() : null })) } : {}),
      ...(this.labels.size ? { label: [...this.labels.values()].map((l) => ({ id: l.id, p: l.p.toArray(), q: l.q.toArray(), text: l.text })) } : {}),
      ...(this.dims.size
        ? { dim: [...this.dims.values()].map((d) => ({ id: d.id, a: d.a.toArray(), b: d.b.toArray(), off: d.off.toArray(), va: d.va || null, vb: d.vb || null })) }
        : {}),
    };
  }

  fromJSON(j) {
    this.clear();
    for (const [id, x, y, z] of j.v) this.verts.set(id, { id, p: new Vector3(x, y, z) });
    for (const [id, a, b, soft] of j.e) {
      this.edges.set(id, soft ? { id, a, b, soft: true } : { id, a, b });
      this.edgeIndex.set(edgeKey(a, b), id);
    }
    for (const f of j.f) {
      this.faces.set(f.id, { id: f.id, loop: [...f.loop], holes: (f.holes || []).map((h) => [...h]), mat: f.mat || null });
    }
    for (const d of j.defs || []) {
      const model = new Model();
      model.fromJSON(d.geo);
      this.defs.set(d.id, { id: d.id, name: d.name, type: d.type, meta: d.meta || null, model });
    }
    for (const i of j.inst || []) this.instances.set(i.id, { id: i.id, defId: i.defId, m: [...i.m], mat: i.mat || null, hidden: !!i.hidden, locked: !!i.locked, ...(i.kel ? { kel: i.kel } : {}), ...(i.lapis ? { lapis: i.lapis } : {}) });
    for (const g of j.guide || []) this.guides.set(g.id, { id: g.id, kind: g.kind, p: new Vector3(...g.p), dir: g.dir ? new Vector3(...g.dir) : null });
    for (const l of j.label || []) this.labels.set(l.id, { id: l.id, p: new Vector3(...l.p), q: new Vector3(...l.q), text: l.text });
    for (const d of j.dim || []) {
      this.dims.set(d.id, { id: d.id, a: new Vector3(...d.a), b: new Vector3(...d.b), off: new Vector3(...d.off), va: d.va || null, vb: d.vb || null });
    }
    this.nextId = j.n;
  }

  snapshot() {
    return JSON.stringify(this.toJSON());
  }

  restore(s) {
    this.fromJSON(JSON.parse(s));
  }

  // ---------- Ukuran (dimensi) ----------
  addDimension(a, b, off, va = null, vb = null) {
    const id = this.newId();
    this.dims.set(id, { id, a: a.clone(), b: b.clone(), off: off.clone(), va, vb });
    return id;
  }

  // titik ujung ukuran saat ini: ikut titik model bila masih ada (mis. setelah dipindah)
  dimPoints(d) {
    const a = d.va && this.verts.has(d.va) ? this.verts.get(d.va).p : d.a;
    const b = d.vb && this.verts.has(d.vb) ? this.verts.get(d.vb).p : d.b;
    return { a, b, len: a.distanceTo(b) };
  }

  // ---------- Garis bantu & label ----------
  addGuideLine(p, dir) {
    const id = this.newId();
    this.guides.set(id, { id, kind: 'line', p: p.clone(), dir: dir.clone().normalize() });
    return id;
  }

  addGuidePoint(p) {
    const id = this.newId();
    this.guides.set(id, { id, kind: 'point', p: p.clone(), dir: null });
    return id;
  }

  addLabel(p, q, text) {
    const id = this.newId();
    this.labels.set(id, { id, p: p.clone(), q: q.clone(), text });
    return id;
  }

  // ---------- Titik ----------
  findVertex(p, tol = 1e-4) {
    for (const v of this.verts.values()) if (v.p.distanceToSquared(p) < tol * tol) return v;
    return null;
  }

  addVertex(p) {
    const ex = this.findVertex(p);
    if (ex) return ex.id;
    const id = this.newId();
    this.verts.set(id, { id, p: p.clone() });
    return id;
  }

  pos(vid) {
    return this.verts.get(vid).p;
  }

  // ---------- Garis ----------
  findEdge(a, b) {
    const id = this.edgeIndex.get(edgeKey(a, b));
    return id ? this.edges.get(id) : null;
  }

  addEdge(a, b) {
    if (a === b) return null;
    const ex = this.findEdge(a, b);
    if (ex) return ex.id;
    const id = this.newId();
    this.edges.set(id, { id, a, b });
    this.edgeIndex.set(edgeKey(a, b), id);
    return id;
  }

  edgesOfVertex(vid) {
    const out = [];
    for (const e of this.edges.values()) if (e.a === vid || e.b === vid) out.push(e);
    return out;
  }

  edgeLength(eid) {
    const e = this.edges.get(eid);
    return this.pos(e.a).distanceTo(this.pos(e.b));
  }

  // Bidang yang memakai garis a-b (di loop luar maupun lubang)
  facesOfEdge(eid) {
    const e = this.edges.get(eid);
    const out = [];
    for (const f of this.faces.values()) {
      if (faceLoops(f).some((l) => loopHasEdge(l, e.a, e.b))) out.push(f);
    }
    return out;
  }

  facesOfVertex(vid) {
    const out = [];
    for (const f of this.faces.values()) if (faceLoops(f).some((l) => l.includes(vid))) out.push(f);
    return out;
  }

  removeEdge(eid) {
    if (!this.edges.has(eid)) return;
    for (const f of this.facesOfEdge(eid)) this.faces.delete(f.id);
    const e = this.edges.get(eid);
    this.edges.delete(eid);
    this.edgeIndex.delete(edgeKey(e.a, e.b));
    this.removeOrphanVerts([e.a, e.b]);
  }

  removeOrphanVerts(ids) {
    const list = ids || [...this.verts.keys()];
    for (const vid of list) {
      if (!this.verts.has(vid)) continue;
      if (this.edgesOfVertex(vid).length === 0) this.verts.delete(vid);
    }
  }

  // Pecah garis di titik p, kembalikan id titik baru
  splitEdge(eid, p) {
    const e = this.edges.get(eid);
    if (!e) return this.addVertex(p);
    const pa = this.pos(e.a);
    const pb = this.pos(e.b);
    if (pa.distanceTo(p) < 1e-4) return e.a;
    if (pb.distanceTo(p) < 1e-4) return e.b;
    const m = this.newId();
    this.verts.set(m, { id: m, p: p.clone() });
    return this.insertVertexOnEdge(eid, m);
  }

  // sisipkan titik yang sudah ada (terletak di tengah garis eid) ke garis itu dan bidang-bidangnya
  insertVertexOnEdge(eid, m) {
    const e = this.edges.get(eid);
    if (!e || e.a === m || e.b === m) return m;
    const faces = this.facesOfEdge(eid);
    for (const f of faces) {
      for (const l of faceLoops(f)) insertBetween(l, e.a, e.b, m);
    }
    this.edges.delete(eid);
    this.edgeIndex.delete(edgeKey(e.a, e.b));
    this.addEdge(e.a, m);
    this.addEdge(m, e.b);
    return m;
  }

  // apakah ruas p-q memotong/menyentuh garis lain di tengahnya (bukan hanya di ujung)
  segmentCrosses(p, q, ignore = new Set()) {
    const ab = q.clone().sub(p);
    const L2 = ab.lengthSq();
    if (L2 < 1e-12) return false;
    for (const v of this.verts.values()) {
      if (ignore.has(v.id)) continue;
      const t = v.p.clone().sub(p).dot(ab) / L2;
      if (t > 1e-6 && t < 1 - 1e-6 && p.clone().addScaledVector(ab, t).distanceTo(v.p) < 1e-4 && this.edgesOfVertex(v.id).length) return true;
    }
    for (const e of this.edges.values()) {
      if (ignore.has(e.a) || ignore.has(e.b)) continue;
      const r = segSegClosest(p, q, this.pos(e.a), this.pos(e.b));
      if (r && r.dist < 1e-4 && r.s > 1e-6 && r.s < 1 - 1e-6) return true;
    }
    return false;
  }

  // loop baru (titik sudah dibuat) perlu dibangun garis demi garis bila memotong garis lain
  // atau menempel ke geometri yang ada (sudut di garis/bidang lain, sisi berimpit)
  rectNeedsSplit(ids) {
    const own = new Set(ids);
    if (ids.some((id) => this.edgesOfVertex(id).length > 0)) return true;
    return ids.some((id, i) => this.segmentCrosses(this.pos(id), this.pos(ids[(i + 1) % ids.length]), own));
  }

  // Bangun loop tertutup lewat addEdgeSplit (dipakai bila loop memotong garis yang sudah ada)
  addLoopSplit(ids) {
    const faces = [];
    for (let i = 0; i < ids.length; i++) faces.push(...this.addEdgeSplit(ids[i], ids[(i + 1) % ids.length]).faces);
    return faces;
  }

  // Tambah garis a-b seperti menggambar di SketchUp: garis lain yang dilintasi dipecah di titik potongnya,
  // titik yang dilewati ikut tersambung, lalu tiap potongan boleh membelah/menutup bidang.
  // Hasil: { faces: [id bidang baru], chain: [a, ..., b] }
  addEdgeSplit(a, b) {
    const pa = this.pos(a).clone();
    const pb = this.pos(b).clone();
    const ab = pb.clone().sub(pa);
    const L2 = ab.lengthSq();
    if (a === b || L2 < 1e-12) return { faces: [], chain: [a] };
    const TOL = 1e-4;
    // ujung garis baru yang jatuh di tengah garis lain (mis. di titik perpotongan) ikut memecah garis itu
    for (const v of [a, b]) {
      const p = this.pos(v);
      for (const e of [...this.edges.values()]) {
        if (e.a === v || e.b === v) continue;
        const ea = this.pos(e.a);
        const eb = this.pos(e.b);
        const d = eb.clone().sub(ea);
        const l2 = d.lengthSq();
        if (l2 < 1e-12) continue;
        const t = p.clone().sub(ea).dot(d) / l2;
        if (t <= 1e-6 || t >= 1 - 1e-6) continue;
        if (ea.clone().addScaledVector(d, t).distanceTo(p) < TOL) this.insertVertexOnEdge(e.id, v);
      }
    }
    const hits = [];
    for (const v of this.verts.values()) {
      if (v.id === a || v.id === b) continue;
      const t = v.p.clone().sub(pa).dot(ab) / L2;
      if (t <= 1e-6 || t >= 1 - 1e-6) continue;
      if (pa.clone().addScaledVector(ab, t).distanceTo(v.p) < TOL && this.edgesOfVertex(v.id).length) hits.push({ t, vid: v.id, p: v.p.clone() });
    }
    for (const e of [...this.edges.values()]) {
      if (e.a === a || e.a === b || e.b === a || e.b === b) continue;
      const q = segSegClosest(pa, pb, this.pos(e.a), this.pos(e.b));
      if (!q || q.dist > TOL) continue;
      if (q.s <= 1e-6 || q.s >= 1 - 1e-6 || q.u <= 1e-6 || q.u >= 1 - 1e-6) continue;
      hits.push({ t: q.s, eid: e.id, p: q.p });
    }
    hits.sort((x, y) => x.t - y.t || (x.vid ? -1 : 1));
    const chain = [a];
    let lastP = pa;
    for (const h of hits) {
      if (h.p.distanceTo(lastP) < TOL) continue;
      const vid = h.vid || this.splitEdge(h.eid, h.p);
      if (vid === chain[chain.length - 1]) continue;
      chain.push(vid);
      lastP = this.pos(vid);
    }
    if (pb.distanceTo(lastP) < TOL && chain.length > 1) chain[chain.length - 1] = b;
    else chain.push(b);
    const faces = [];
    for (let i = 0; i < chain.length - 1; i++) {
      if (chain[i] === chain[i + 1]) continue;
      const existed = !!this.findEdge(chain[i], chain[i + 1]);
      this.addEdge(chain[i], chain[i + 1]);
      if (existed) continue;
      const f = this.afterEdgeAdded(chain[i], chain[i + 1]);
      if (f) faces.push(f);
    }
    return { faces, chain };
  }

  // ---------- Bidang ----------
  addFace(loop, holes = []) {
    if (loop.length < 3) return null;
    for (const l of [loop, ...holes]) {
      for (let i = 0; i < l.length; i++) this.addEdge(l[i], l[(i + 1) % l.length]);
    }
    // jangan buat bidang ganda dengan himpunan titik yang sama
    const key = [...loop].sort((a, b) => a - b).join(',');
    for (const f of this.faces.values()) {
      if ([...f.loop].sort((a, b) => a - b).join(',') === key) return f.id;
    }
    const id = this.newId();
    this.faces.set(id, { id, loop: [...loop], holes: holes.map((h) => [...h]) });
    return id;
  }

  removeFace(fid) {
    this.faces.delete(fid);
  }

  faceNormal(f) {
    if (typeof f === 'number') f = this.faces.get(f);
    return newell(f.loop.map((v) => this.pos(v))).normalize();
  }

  faceArea(f) {
    if (typeof f === 'number') f = this.faces.get(f);
    let a = newell(f.loop.map((v) => this.pos(v))).length() / 2;
    for (const h of f.holes) a -= newell(h.map((v) => this.pos(v))).length() / 2;
    return Math.max(0, a);
  }

  faceCenter(f) {
    if (typeof f === 'number') f = this.faces.get(f);
    const c = new Vector3();
    for (const v of f.loop) c.add(this.pos(v));
    return c.divideScalar(f.loop.length);
  }

  facePlane(f) {
    if (typeof f === 'number') f = this.faces.get(f);
    const n = this.faceNormal(f);
    const p0 = this.pos(f.loop[0]);
    return { n, d: n.dot(p0), p0 };
  }

  // Basis 2D di bidang wajah
  faceBasis(f) {
    if (typeof f === 'number') f = this.faces.get(f);
    const n = this.faceNormal(f);
    const p0 = this.pos(f.loop[0]);
    const u = this.pos(f.loop[1]).clone().sub(p0);
    u.sub(n.clone().multiplyScalar(u.dot(n))).normalize();
    const v = new Vector3().crossVectors(n, u).normalize();
    return { n, u, v, p0 };
  }

  to2D(basis, p) {
    const d = p.clone().sub(basis.p0);
    return new Vector2(d.dot(basis.u), d.dot(basis.v));
  }

  // Segitiga untuk render: [[Vector3,Vector3,Vector3], ...]
  triangulate(f) {
    if (typeof f === 'number') f = this.faces.get(f);
    const b = this.faceBasis(f);
    const contour = f.loop.map((v) => this.to2D(b, this.pos(v)));
    const holes = f.holes.map((h) => h.map((v) => this.to2D(b, this.pos(v))));
    const all3 = [...f.loop, ...f.holes.flat()].map((v) => this.pos(v));
    let tris;
    try {
      tris = ShapeUtils.triangulateShape(contour, holes);
    } catch {
      tris = [];
    }
    return tris.map((t) => t.map((i) => all3[i]));
  }

  // Apakah titik 3D (di bidang yang sama) berada di dalam wajah (di luar lubang)
  pointInFace(f, p) {
    if (typeof f === 'number') f = this.faces.get(f);
    const b = this.faceBasis(f);
    const q = this.to2D(b, p);
    if (!pointInPoly(q, f.loop.map((v) => this.to2D(b, this.pos(v))))) return false;
    for (const h of f.holes) if (pointInPoly(q, h.map((v) => this.to2D(b, this.pos(v))))) return false;
    return true;
  }

  pointOnPlaneOf(f, p, tol = 1e-4) {
    const pl = this.facePlane(f);
    return Math.abs(pl.n.dot(p) - pl.d) < tol;
  }

  coplanar(f, g) {
    const nf = this.faceNormal(f);
    const ng = this.faceNormal(g);
    if (Math.abs(Math.abs(nf.dot(ng)) - 1) > 1e-6) return false;
    return this.pointOnPlaneOf(f, this.pos(g.loop[0]));
  }

  // ---------- Operasi tingkat tinggi ----------

  // Setelah garis a-b dibuat: pecah bidang atau tutup loop menjadi bidang baru.
  // Mengembalikan id bidang baru (jika ada).
  afterEdgeAdded(a, b) {
    const split = this.trySplitFace(a, b);
    if (split) return split;
    return this.tryCloseLoop(a, b);
  }

  // garis lepas (tidak dipakai bidang mana pun)
  looseEdgeAdj(skipA, skipB) {
    const used = new Set();
    for (const f of this.faces.values()) {
      for (const l of faceLoops(f)) {
        for (let i = 0; i < l.length; i++) used.add(edgeKey(l[i], l[(i + 1) % l.length]));
      }
    }
    const adj = new Map();
    for (const e of this.edges.values()) {
      const k = edgeKey(e.a, e.b);
      if (used.has(k) || k === edgeKey(skipA, skipB)) continue;
      if (!adj.has(e.a)) adj.set(e.a, []);
      if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push(e.b);
      adj.get(e.b).push(e.a);
    }
    return adj;
  }

  // jalur garis lepas dari v sampai menyentuh loop bidang f
  pathToLoop(adj, v, f, avoid) {
    if (f.loop.includes(v)) return [v];
    const prev = new Map([[v, null]]);
    const q = [v];
    while (q.length) {
      const c = q.shift();
      for (const nb of adj.get(c) || []) {
        if (prev.has(nb) || avoid.has(nb)) continue;
        if (!this.pointOnPlaneOf(f, this.pos(nb))) continue;
        prev.set(nb, c);
        if (f.loop.includes(nb)) {
          const path = [];
          for (let x = nb; x !== null; x = prev.get(x)) path.push(x);
          return path; // [titikLoop, ..., v]
        }
        q.push(nb);
      }
    }
    return null;
  }

  trySplitFace(a, b) {
    const pa = this.pos(a);
    const pb = this.pos(b);
    const mid = pa.clone().add(pb).multiplyScalar(0.5);
    const adj = this.looseEdgeAdj(a, b);
    for (const f of [...this.faces.values()]) {
      if (!this.pointOnPlaneOf(f, pa) || !this.pointOnPlaneOf(f, pb)) continue;
      if (!this.pointInFace(f, mid)) continue;
      const pA = this.pathToLoop(adj, a, f, new Set([b]));
      if (!pA) continue;
      const pB = this.pathToLoop(adj, b, f, new Set(pA));
      if (!pB) continue;
      // jalur lengkap: x (di loop) ... a, b ... y (di loop)
      const P = [...pA, ...[...pB].reverse()];
      const x = P[0];
      const y = P[P.length - 1];
      if (x === y) continue;
      const i = f.loop.indexOf(x);
      const j = f.loop.indexOf(y);
      const n = f.loop.length;
      if (P.length === 2 && ((i + 1) % n === j || (j + 1) % n === i)) continue;
      const inner = P.slice(1, -1);
      const l1 = [...cyclicSlice(f.loop, j, i), ...inner];
      const l2 = [...cyclicSlice(f.loop, i, j), ...[...inner].reverse()];
      this.faces.delete(f.id);
      const id1 = this.newId();
      const id2 = this.newId();
      const f1 = { id: id1, loop: l1, holes: [], mat: f.mat || null };
      const f2 = { id: id2, loop: l2, holes: [], mat: f.mat || null };
      this.faces.set(id1, f1);
      this.faces.set(id2, f2);
      for (const h of f.holes) {
        if (this.pointInFace(f1, this.pos(h[0]))) f1.holes.push(h);
        else f2.holes.push(h);
      }
      return id2;
    }
    return null;
  }

  tryCloseLoop(a, b) {
    // cari jalur terpendek dari b ke a tanpa memakai garis a-b
    const adj = new Map();
    for (const e of this.edges.values()) {
      if ((e.a === a && e.b === b) || (e.a === b && e.b === a)) continue;
      if (!adj.has(e.a)) adj.set(e.a, []);
      if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push(e.b);
      adj.get(e.b).push(e.a);
    }
    const prev = new Map([[b, null]]);
    const queue = [b];
    while (queue.length) {
      const cur = queue.shift();
      if (cur === a) break;
      for (const nb of adj.get(cur) || []) {
        if (prev.has(nb)) continue;
        prev.set(nb, cur);
        queue.push(nb);
      }
    }
    if (!prev.has(a)) return null;
    const path = [];
    for (let c = a; c !== null; c = prev.get(c)) path.push(c);
    // path: a ... b  -> loop tertutup lewat garis b-a
    if (path.length < 3) return null;
    const pts = path.map((v) => this.pos(v));
    const n = newell(pts);
    if (n.length() < 1e-9) return null;
    n.normalize();
    const d = n.dot(pts[0]);
    if (pts.some((p) => Math.abs(n.dot(p) - d) > 1e-4)) return null; // tidak sebidang
    // jangan buat bidang yang menumpuk di atas bidang lain yang sudah ada
    const c = pts.reduce((s, p) => s.add(p), new Vector3()).divideScalar(pts.length);
    for (const g of this.faces.values()) {
      if (this.pointOnPlaneOf(g, c) && this.pointInFace(g, c) && path.some((v) => g.loop.includes(v))) return null;
    }
    const fid = this.addFace(path);
    this.embedFace(fid);
    return fid;
  }

  // Jika bidang baru berada di dalam bidang lain yang sebidang, jadikan lubang.
  embedFace(fid) {
    const f = this.faces.get(fid);
    if (!f) return;
    for (const g of this.faces.values()) {
      if (g.id === fid || !this.coplanar(f, g)) continue;
      if (f.loop.some((v) => g.loop.includes(v))) continue;
      if (!f.loop.every((v) => this.pointInFace(g, this.pos(v)))) continue;
      // arah lubang berlawanan dengan loop luar
      const ng = this.faceNormal(g);
      const nf = this.faceNormal(f);
      // bidang baru ikut arah bidang induknya (agar Push/Pull ke dalam = melubangi, bukan menempel di luar)
      if (nf.dot(ng) < 0) f.loop.reverse();
      g.holes.push([...f.loop].reverse());
      return;
    }
  }

  // Push/Pull bidang sejauh d (meter) searah normalnya.
  // Push/Pull. opts.keep (Ctrl) = bidang asal tetap ada; opts.stretch (Alt) = geser bidang, bidang sekitar ikut melar.
  // Mendorong ke dalam sampai bidang seberang = membuat lubang tembus.
  pushPull(fid, d, opts = {}) {
    const F = this.faces.get(fid);
    if (!F || Math.abs(d) < 1e-6) return fid;
    const n = this.faceNormal(F);
    const off = n.clone().multiplyScalar(d);
    if (opts.stretch) {
      this.moveVerts([...this.verticesOf([fid], [])], off);
      return fid;
    }
    const loops = faceLoops(F);
    // apakah bidang terhubung dengan bidang lain (bagian dari benda padat)?
    let attached = false;
    for (const l of loops) {
      for (let i = 0; i < l.length; i++) {
        const e = this.findEdge(l[i], l[(i + 1) % l.length]);
        if (e && this.facesOfEdge(e.id).some((g) => g.id !== fid)) attached = true;
      }
    }
    this._gone = [];
    const loopEdges = (l) => l.map((v, i) => [v, l[(i + 1) % l.length]]);
    // tembus: didorong ke dalam benda sampai menyentuh bidang seberang yang sejajar
    const through = attached && !opts.keep && d < 0 && !F.holes.length ? this.throughTarget(F, n, off) : null;
    if (through) {
      const capPts = F.loop.map((v) => this.pos(v).clone().add(off));
      const capIds = capPts.map((p) => this.resolvePoint(p));
      this.addLoopSplit(capIds);
      this.deleteFacesInside(capPts, n, new Set([fid]));
    }
    // didorong ke dalam benda: titik baru yang jatuh di garis lama memecah garis itu
    const inward = attached && d < 0 && !opts.keep;
    const map = new Map();
    const moved = (v) => {
      if (!map.has(v)) {
        const p = this.pos(v).clone().add(off);
        map.set(v, inward ? this.resolvePoint(p) : this.addVertex(p));
      }
      return map.get(v);
    };
    // tetangga tiap garis tepi sebelum diubah
    const nbOf = new Map();
    for (const l of loops) {
      for (let i = 0; i < l.length; i++) {
        const e0 = this.findEdge(l[i], l[(i + 1) % l.length]);
        nbOf.set(l[i] + ':' + l[(i + 1) % l.length], e0 ? this.facesOfEdge(e0.id).find((g) => g.id !== fid) || null : null);
      }
    }
    const sides = [];
    for (const l of loops) {
      for (let i = 0; i < l.length; i++) {
        const a = l[i];
        const b = l[(i + 1) % l.length];
        let q = [a, b, moved(b), moved(a)];
        // benda baru dari bidang lepas yang didorong ke bawah: sisi menghadap keluar setelah dibalik.
        // Bidang benda yang didorong ke dalam (ceruk/lubang): urutan asli sudah menghadap ke rongga.
        if (d < 0 && !attached) q = q.reverse();
        // sisi baru mewarisi material bidang tetangga
        const nb = nbOf.get(a + ':' + b);
        const nbLive = nb && this.faces.get(nb.id);
        if (inward && nbLive && this.isParallel(this.faceNormal(nbLive), off)) {
          // tetangga sebidang dengan sisi baru (lubang di tepi/pojok): bidang tetangga dipotong, bukan ditumpuk
          const pts = q.map((v) => this.pos(v).clone());
          this.addLoopSplit(q);
          this.deleteFacesInside(pts, this.faceNormal(nbLive), new Set([fid]));
          continue;
        }
        const sid = this.addFace(q);
        if (sid && nb && nb.mat) this.faces.get(sid).mat = nb.mat;
        if (sid) sides.push({ sid, a, b });
      }
    }
    this.faces.delete(fid);
    let capId = null;
    if (!through) {
      let cap = { loop: F.loop.map(moved), holes: F.holes.map((h) => h.map(moved)) };
      if (!attached && d < 0) cap = { loop: [...cap.loop].reverse(), holes: cap.holes.map((h) => [...h].reverse()) };
      capId = this.addFace(cap.loop, cap.holes);
      if (capId && F.mat) this.faces.get(capId).mat = F.mat;
    }
    if (!attached || opts.keep) {
      // bidang awal tetap ada (alas benda baru, atau Ctrl = ekstrusi baru tanpa menghapus bidang asal)
      const base = !attached && d > 0 ? { loop: [...F.loop].reverse(), holes: F.holes.map((h) => [...h].reverse()) } : F;
      this.faces.set(F.id, { id: F.id, loop: base.loop, holes: base.holes, mat: F.mat || null });
    }
    // rapikan: gabungkan bidang sisi dengan tetangga yang sebidang
    if (attached && !opts.keep) {
      const touched = new Set();
      for (const s of sides) {
        const e = this.findEdge(s.a, s.b);
        if (!e) continue;
        const fs = this.facesOfEdge(e.id);
        if (fs.length !== 2) continue;
        const [g1, g2] = fs;
        if (this.coplanar(g1, g2) && this.mergeFaces(g1.id, g2.id, s.a, s.b)) {
          touched.add(s.a);
          touched.add(s.b);
        }
      }
      for (const v of touched) this.healVertex(v);
    }
    if (attached && d < 0 && !opts.keep) {
      const cands = [...loops.flatMap(loopEdges)];
      for (const g of this._gone) for (const l of faceLoops(g)) cands.push(...loopEdges(l));
      this.dropBareEdges(cands);
    }
    this._gone = null;
    return capId || (through ? -1 : null);
  }

  // apakah bidang dengan normal nf memuat arah dir (dir sejajar bidang)
  isParallel(nf, dir) {
    return Math.abs(nf.dot(dir.clone().normalize())) < 1e-6;
  }

  // hapus bidang yang sebidang dengan poligon pts dan berada di dalamnya
  deleteFacesInside(pts, n, keep = new Set()) {
    const nn = n.clone().normalize();
    const p0 = pts[0];
    const u = pts.find((p) => p.distanceTo(p0) > 1e-9).clone().sub(p0);
    u.sub(nn.clone().multiplyScalar(u.dot(nn))).normalize();
    const basis = { n: nn, u, v: new Vector3().crossVectors(nn, u).normalize(), p0 };
    const poly = pts.map((p) => this.to2D(basis, p));
    const dPlane = nn.dot(p0);
    for (const g of [...this.faces.values()]) {
      if (keep.has(g.id)) continue;
      const ng = this.faceNormal(g);
      if (Math.abs(Math.abs(ng.dot(nn)) - 1) > 1e-6 || Math.abs(nn.dot(this.pos(g.loop[0])) - dPlane) > 1e-4) continue;
      const t = this.triangulate(g)[0];
      if (!t) continue;
      const c = t[0].clone().add(t[1]).add(t[2]).divideScalar(3);
      if (pointInPoly(this.to2D(basis, c), poly)) {
        this.faces.delete(g.id);
        if (this._gone) this._gone.push(g);
      }
    }
  }

  // hapus garis tanpa bidang di antara garis-garis kandidat (sisa potongan push/pull)
  dropBareEdges(cands) {
    for (const [a, b] of cands) {
      const e = this.findEdge(a, b);
      if (e && !this.facesOfEdge(e.id).length) {
        this.edges.delete(e.id);
        this.edgeIndex.delete(edgeKey(a, b));
      }
    }
    this.removeOrphanVerts();
  }

  // bidang seberang (sejajar, menghadap berlawanan) yang tepat disentuh bila bidang F didorong sejauh off
  throughTarget(F, n, off) {
    const pts = F.loop.map((v) => this.pos(v).clone().add(off));
    const c = pts.reduce((s, p) => s.add(p), new Vector3()).divideScalar(pts.length);
    const dPlane = n.dot(pts[0]);
    const onPlane = (g) => {
      const ng = this.faceNormal(g);
      if (Math.abs(Math.abs(ng.dot(n)) - 1) > 1e-6) return false;
      return Math.abs(n.dot(this.pos(g.loop[0])) - dPlane) < 1e-4;
    };
    const hit = [...this.faces.values()].find((g) => g.id !== F.id && onPlane(g) && this.faceNormal(g).dot(n) < 0 && (this.pointInFace(g, c) || pts.some((p) => this.pointInFace(g, p))));
    if (!hit) return null;
    const b = this.faceBasis(F);
    return { face: hit, plane: onPlane, basis: { n, u: b.u, v: b.v, p0: pts[0] } };
  }

  loop2D(pts, basis) {
    return pts.map((p) => this.to2D(basis, p));
  }

  // titik p jadi id titik: pakai titik yang ada, pecah garis bila p di tengahnya, atau titik baru
  resolvePoint(p) {
    const ex = this.findVertex(p);
    if (ex) return ex.id;
    for (const e of this.edges.values()) {
      const a = this.pos(e.a);
      const b = this.pos(e.b);
      const ab = b.clone().sub(a);
      const l2 = ab.lengthSq();
      if (l2 < 1e-12) continue;
      const t = p.clone().sub(a).dot(ab) / l2;
      if (t > 1e-6 && t < 1 - 1e-6 && a.clone().addScaledVector(ab, t).distanceTo(p) < 1e-4) return this.splitEdge(e.id, p);
    }
    return this.addVertex(p);
  }

  // Intersect Faces: garis potong antara bidang-bidang yang saling menembus ditambahkan ke model,
  // sehingga bidang terbelah dan potongannya bisa di-push/pull atau dihapus.
  // idsA vs idsB (bila idsB kosong: idsA vs semua bidang). Hasil: jumlah garis baru.
  intersectFaces(idsA, idsB = null) {
    const A = idsA.map((id) => this.faces.get(id)).filter(Boolean);
    const B = (idsB || [...this.faces.keys()]).map((id) => this.faces.get(id)).filter(Boolean);
    const segs = [];
    const seen = new Set();
    for (const f of A) {
      for (const g of B) {
        if (f.id === g.id) continue;
        const key = f.id < g.id ? f.id + ':' + g.id : g.id + ':' + f.id;
        if (seen.has(key)) continue;
        seen.add(key);
        const s = this.faceFaceSegments(f, g);
        segs.push(...s);
      }
    }
    const before = this.edges.size;
    const rantai = [];
    for (const [p, q] of segs) {
      const a = this.resolvePoint(p);
      const b = this.resolvePoint(q);
      if (a !== b) rantai.push(this.addEdgeSplit(a, b).chain);
    }
    // satu garis potong dipakai dua bidang: bidang kedua juga harus terbelah
    for (const c of rantai) {
      for (let i = 0; i + 1 < c.length; i++) {
        if (!this.findEdge(c[i], c[i + 1])) continue;
        for (let n = 0; n < 8 && this.trySplitFace(c[i], c[i + 1]); n++);
      }
    }
    return this.edges.size - before;
  }

  faceFaceSegments(f, g) {
    const nf = this.faceNormal(f);
    const ng = this.faceNormal(g);
    const dir = new Vector3().crossVectors(nf, ng);
    if (dir.lengthSq() < 1e-10) return [];
    dir.normalize();
    const df = nf.dot(this.pos(f.loop[0]));
    const dg = ng.dot(this.pos(g.loop[0]));
    const k = nf.dot(ng);
    const den = 1 - k * k;
    const p0 = nf.clone().multiplyScalar((df - dg * k) / den).add(ng.clone().multiplyScalar((dg - df * k) / den));
    const If = this.lineIntervals(f, p0, dir);
    const Ig = this.lineIntervals(g, p0, dir);
    const out = [];
    for (const [a0, a1] of If) {
      for (const [b0, b1] of Ig) {
        const t0 = Math.max(a0, b0);
        const t1 = Math.min(a1, b1);
        if (t1 - t0 > 1e-6) out.push([p0.clone().addScaledVector(dir, t0), p0.clone().addScaledVector(dir, t1)]);
      }
    }
    return out;
  }

  // bagian garis p0 + t*dir (di bidang f) yang berada di dalam bidang f: [[t0, t1], ...]
  lineIntervals(f, p0, dir) {
    const ts = [];
    for (const l of faceLoops(f)) {
      for (let i = 0; i < l.length; i++) {
        const a = this.pos(l[i]);
        const b = this.pos(l[(i + 1) % l.length]);
        const q = segSegClosest(p0.clone().addScaledVector(dir, -1e5), p0.clone().addScaledVector(dir, 1e5), a, b);
        if (q && q.dist < 1e-5) ts.push(q.p.clone().sub(p0).dot(dir));
        else if (!q) {
          // ruas sejajar garis: bila segaris, kedua ujungnya ikut
          const off = a.clone().sub(p0);
          if (off.clone().sub(dir.clone().multiplyScalar(off.dot(dir))).length() < 1e-5) ts.push(off.dot(dir), b.clone().sub(p0).dot(dir));
        }
      }
    }
    ts.sort((x, y) => x - y);
    const u = ts.filter((t, i) => i === 0 || t - ts[i - 1] > 1e-7);
    const out = [];
    for (let i = 0; i < u.length - 1; i++) {
      const m = p0.clone().addScaledVector(dir, (u[i] + u[i + 1]) / 2);
      if (this.pointInFace(f, m) || this.pointOnBoundary(f, m)) out.push([u[i], u[i + 1]]);
    }
    // gabungkan interval yang bersambung
    const merged = [];
    for (const iv of out) {
      if (merged.length && Math.abs(merged[merged.length - 1][1] - iv[0]) < 1e-7) merged[merged.length - 1][1] = iv[1];
      else merged.push([...iv]);
    }
    return merged;
  }

  pointOnBoundary(f, p) {
    for (const l of faceLoops(f)) {
      for (let i = 0; i < l.length; i++) {
        const a = this.pos(l[i]);
        const b = this.pos(l[(i + 1) % l.length]);
        const ab = b.clone().sub(a);
        const t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq()));
        if (a.clone().addScaledVector(ab, t).distanceTo(p) < 1e-5) return true;
      }
    }
    return false;
  }

  // Hapus garis seperti penghapus SketchUp: garis di antara dua bidang sebidang menyatukan keduanya,
  // garis tepi luar menghapus bidangnya.
  eraseEdge(eid) {
    const e = this.edges.get(eid);
    if (!e) return;
    const fs = this.facesOfEdge(eid);
    if (fs.length === 2 && this.coplanar(fs[0], fs[1]) && this.mergeAcross(fs[0].id, fs[1].id, e.a, e.b)) {
      this.edges.delete(eid);
      this.edgeIndex.delete(edgeKey(e.a, e.b));
      this.healVertex(e.a);
      this.healVertex(e.b);
      return;
    }
    this.removeEdge(eid);
  }

  // Satukan dua bidang yang berbagi rangkaian garis (berisi u-v). Garis rangkaian lain tetap ada sebagai garis lepas.
  mergeAcross(id1, id2, u, v) {
    const A = this.faces.get(id1);
    const B = this.faces.get(id2);
    if (!A || !B || A === B) return false;
    const la = A.loop;
    const n = la.length;
    const shared = (x, y) => loopHasEdge(B.loop, x, y);
    let i = -1;
    for (let k = 0; k < n; k++) {
      if (la[k] === u && la[(k + 1) % n] === v) i = k;
      else if (la[k] === v && la[(k + 1) % n] === u) i = k;
    }
    if (i < 0) return false; // garis ada di lubang
    let s = i;
    let t = (i + 1) % n;
    let guard = 0;
    while (shared(la[(s - 1 + n) % n], la[s]) && guard++ < n) s = (s - 1 + n) % n;
    while (shared(la[t], la[(t + 1) % n]) && guard++ < 2 * n) t = (t + 1) % n;
    if (guard >= n - 1) return false;
    const cs = la[s];
    const ce = la[t];
    const aRest = [];
    for (let k = t; ; k = (k + 1) % n) {
      aRest.push(la[k]);
      if (k === s) break;
    }
    // B berjalan berlawanan arah: ambil jalur B dari cs ke ce yang tidak lewat rangkaian bersama
    let lb = B.loop;
    const m = lb.length;
    const ib = lb.indexOf(cs);
    if (ib < 0 || lb.indexOf(ce) < 0) return false;
    const next = lb[(ib + 1) % m];
    if (shared(cs, next) && loopHasEdge(la, cs, next)) lb = [...lb].reverse();
    const jb = lb.indexOf(cs);
    const bRest = [];
    for (let k = jb; ; k = (k + 1) % m) {
      bRest.push(lb[k]);
      if (lb[k] === ce) break;
      if (bRest.length > m) return false;
    }
    const merged = [...aRest, ...bRest.slice(1, -1)];
    if (new Set(merged).size !== merged.length || merged.length < 3) return false;
    this.faces.delete(id2);
    A.loop = merged;
    A.holes = [...A.holes, ...B.holes];
    if (!A.mat && B.mat) A.mat = B.mat;
    return true;
  }

  // Gabungkan dua bidang sebidang yang berbagi garis u-v
  mergeFaces(id1, id2, u, v) {
    const A = this.faces.get(id1);
    const B = this.faces.get(id2);
    if (!A || !B) return false;
    // hanya jika berbagi tepat satu garis
    let shared = 0;
    for (let i = 0; i < A.loop.length; i++) {
      if (loopHasEdge(B.loop, A.loop[i], A.loop[(i + 1) % A.loop.length])) shared++;
    }
    if (shared !== 1) return false;
    // ikuti arah A sendiri agar sisi depan bidang gabungan tidak terbalik
    {
      const ia = A.loop.indexOf(u);
      if (A.loop[(ia + 1) % A.loop.length] !== v) [u, v] = [v, u];
    }
    let la = rotateToEdge(A.loop, u, v); // [v, ..., u] di mana A berjalan u->v
    if (!la) return false;
    let lb = B.loop;
    // B harus berjalan v->u
    const ib = lb.indexOf(u);
    if (lb[(ib + 1) % lb.length] === v) lb = [...lb].reverse();
    // putar B menjadi [u, ..., v]
    const s = lb.indexOf(u);
    lb = [...lb.slice(s), ...lb.slice(0, s)];
    if (lb[lb.length - 1] !== v) return false;
    const merged = [...la, ...lb.slice(1, lb.length - 1)];
    this.faces.delete(id2);
    A.loop = merged;
    A.holes = [...A.holes, ...B.holes];
    if (!A.mat && B.mat) A.mat = B.mat;
    const e = this.findEdge(u, v);
    if (e) {
      this.edges.delete(e.id);
      this.edgeIndex.delete(edgeKey(u, v));
    }
    return true;
  }

  // Hapus titik yang hanya menghubungkan dua garis segaris
  healVertex(vid) {
    if (!this.verts.has(vid)) return;
    const es = this.edgesOfVertex(vid);
    if (es.length !== 2) return;
    const o1 = es[0].a === vid ? es[0].b : es[0].a;
    const o2 = es[1].a === vid ? es[1].b : es[1].a;
    const p = this.pos(vid);
    const d1 = this.pos(o1).clone().sub(p).normalize();
    const d2 = this.pos(o2).clone().sub(p).normalize();
    if (d1.dot(d2) > -1 + 1e-7) return; // tidak segaris
    for (const f of this.facesOfVertex(vid)) {
      for (const l of faceLoops(f)) {
        const i = l.indexOf(vid);
        if (i >= 0 && l.length > 3) l.splice(i, 1);
      }
    }
    for (const e of es) {
      this.edges.delete(e.id);
      this.edgeIndex.delete(edgeKey(e.a, e.b));
    }
    this.verts.delete(vid);
    this.addEdge(o1, o2);
  }

  // Titik-titik tepi luar bidang yang digeser sejauh d di bidangnya (d > 0 = ke dalam, d < 0 = ke luar).
  // null bila hasilnya tidak sah (melipat atau memotong dirinya sendiri).
  offsetLoopPoints(fid, d) {
    const f = this.faces.get(fid);
    if (!f || Math.abs(d) < 1e-6) return null;
    const b = this.faceBasis(f);
    const P = f.loop.map((v) => this.to2D(b, this.pos(v)));
    const n = P.length;
    const left = (t) => new Vector2(-t.y, t.x);
    const out = [];
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n];
      const p1 = P[i];
      const p2 = P[(i + 1) % n];
      const t1 = p1.clone().sub(p0).normalize();
      const t2 = p2.clone().sub(p1).normalize();
      const a = p1.clone().add(left(t1).multiplyScalar(d));
      const c = p1.clone().add(left(t2).multiplyScalar(d));
      const cr = t1.x * t2.y - t1.y * t2.x;
      if (Math.abs(cr) < 1e-9) {
        out.push(a);
        continue;
      }
      // perpotongan a + t1*s dengan c + t2*r
      const w = c.clone().sub(a);
      const sP = (w.x * t2.y - w.y * t2.x) / cr;
      out.push(a.add(t1.multiplyScalar(sP)));
    }
    const area = (Q) => Q.reduce((s, q, i) => s + q.x * Q[(i + 1) % n].y - Q[(i + 1) % n].x * q.y, 0) / 2;
    const a0 = area(P);
    const a1 = area(out);
    if (a1 <= 1e-9 || (d > 0 && a1 >= a0)) return null;
    // tepi hasil tidak boleh saling memotong, dan setiap tepi tetap searah aslinya (tidak terbalik)
    for (let i = 0; i < n; i++) {
      const e0 = P[(i + 1) % n].clone().sub(P[i]);
      const e1 = out[(i + 1) % n].clone().sub(out[i]);
      if (e0.dot(e1) <= 0) return null;
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        if (segCross(out[i], out[(i + 1) % n], out[j], out[(j + 1) % n])) return null;
      }
    }
    if (d > 0 && !out.every((q) => pointInPoly(q, P))) return null;
    return out.map((q) => b.p0.clone().add(b.u.clone().multiplyScalar(q.x)).add(b.v.clone().multiplyScalar(q.y)));
  }

  // Buat bidang hasil offset. Ke dalam: bidang baru di dalam (bidang lama berlubang).
  // Ke luar: bidang cincin baru di sekeliling bidang lama. Mengembalikan id bidang baru atau null.
  offsetFace(fid, d) {
    const f = this.faces.get(fid);
    const pts = this.offsetLoopPoints(fid, d);
    if (!f || !pts) return null;
    const ids = pts.map((p) => this.addVertex(p));
    let nf;
    if (d > 0) {
      nf = this.addFace(ids);
      if (nf) this.embedFace(nf);
    } else {
      nf = this.addFace(ids, [[...f.loop].reverse()]);
    }
    if (nf) this.faces.get(nf).mat = f.mat || null;
    return nf || null;
  }

  // Geser sekumpulan titik
  moveVerts(vids, delta) {
    for (const v of vids) this.verts.get(v)?.p.add(delta);
  }

  // Ubah posisi sekumpulan titik dengan matriks (putar, skala, cermin)
  transformVerts(vids, M) {
    for (const v of vids) this.verts.get(v)?.p.applyMatrix4(M);
  }

  // Kalikan matriks instance dari kiri (transformasi di koordinat induk)
  transformInstance(iid, M) {
    const inst = this.instances.get(iid);
    if (inst) inst.m = M.clone().multiply(new Matrix4().fromArray(inst.m)).toArray();
  }

  // Salin bidang & garis dengan pergeseran, kembalikan {faces, edges} baru
  copyEntities(faceIds, edgeIds, delta) {
    return this.copyTransformed(faceIds, edgeIds, new Matrix4().makeTranslation(delta.x, delta.y, delta.z));
  }

  // Salin bidang & garis ke posisi hasil transformasi M
  copyTransformed(faceIds, edgeIds, M) {
    const map = new Map();
    const nv = (v) => {
      if (!map.has(v)) map.set(v, this.addVertex(this.pos(v).clone().applyMatrix4(M)));
      return map.get(v);
    };
    const newFaces = [];
    const newEdges = [];
    for (const fid of faceIds) {
      const f = this.faces.get(fid);
      if (!f) continue;
      const id = this.addFace(f.loop.map(nv), f.holes.map((h) => h.map(nv)));
      if (id) {
        this.faces.get(id).mat = f.mat || null;
        newFaces.push(id);
      }
    }
    for (const eid of edgeIds) {
      const e = this.edges.get(eid);
      if (!e) continue;
      const id = this.addEdge(nv(e.a), nv(e.b));
      if (id) newEdges.push(id);
    }
    return { faces: newFaces, edges: newEdges };
  }

  verticesOf(faceIds, edgeIds) {
    const s = new Set();
    for (const fid of faceIds) {
      const f = this.faces.get(fid);
      if (f) for (const l of faceLoops(f)) l.forEach((v) => s.add(v));
    }
    for (const eid of edgeIds) {
      const e = this.edges.get(eid);
      if (e) {
        s.add(e.a);
        s.add(e.b);
      }
    }
    return s;
  }

  // Semua entitas yang terhubung dengan entitas awal
  connected(faceIds, edgeIds) {
    const verts = this.verticesOf(faceIds, edgeIds);
    const stack = [...verts];
    while (stack.length) {
      const v = stack.pop();
      for (const e of this.edgesOfVertex(v)) {
        for (const o of [e.a, e.b]) {
          if (!verts.has(o)) {
            verts.add(o);
            stack.push(o);
          }
        }
      }
    }
    const faces = [...this.faces.values()].filter((f) => f.loop.every((v) => verts.has(v))).map((f) => f.id);
    const edges = [...this.edges.values()].filter((e) => verts.has(e.a)).map((e) => e.id);
    return { faces, edges };
  }

  // ---------- Group / Component ----------

  // Salin bidang & garis ke Model baru, digeser sejauh offset
  extract(faceIds, edgeIds, offset = new Vector3()) {
    const out = new Model();
    const map = new Map();
    const nv = (v) => {
      if (!map.has(v)) map.set(v, out.addVertex(this.pos(v).clone().add(offset)));
      return map.get(v);
    };
    for (const fid of faceIds) {
      const f = this.faces.get(fid);
      if (!f) continue;
      const id = out.addFace(f.loop.map(nv), f.holes.map((h) => h.map(nv)));
      if (id) out.faces.get(id).mat = f.mat || null;
    }
    for (const eid of edgeIds) {
      const e = this.edges.get(eid);
      if (e) out.addEdge(nv(e.a), nv(e.b));
    }
    return out;
  }

  // Tambahkan seluruh geometri model lain dengan transformasi matrix
  mergeFrom(src, matrix, matOverride = null) {
    const M = matrix instanceof Matrix4 ? matrix : new Matrix4().fromArray(matrix);
    const map = new Map();
    const nv = (v) => {
      if (!map.has(v)) map.set(v, this.addVertex(src.pos(v).clone().applyMatrix4(M)));
      return map.get(v);
    };
    const faces = [];
    const edges = [];
    for (const f of src.faces.values()) {
      const id = this.addFace(f.loop.map(nv), f.holes.map((h) => h.map(nv)));
      if (id) {
        this.faces.get(id).mat = f.mat || matOverride || null;
        faces.push(id);
      }
    }
    for (const e of src.edges.values()) edges.push(this.addEdge(nv(e.a), nv(e.b)));
    return { faces, edges };
  }

  // Jadikan pilihan sebagai grup/komponen. Mengembalikan id instance baru.
  makeDefinition(faceIds, edgeIds, instanceIds, type, name) {
    const allEdges = new Set(edgeIds);
    for (const fid of faceIds) {
      const f = this.faces.get(fid);
      if (!f) continue;
      for (const l of faceLoops(f)) {
        for (let i = 0; i < l.length; i++) {
          const e = this.findEdge(l[i], l[(i + 1) % l.length]);
          if (e) allEdges.add(e.id);
        }
      }
    }
    // titik asal komponen = pojok minimum kotak batas pilihan
    const pts = [...this.verticesOf(faceIds, [...allEdges])].map((v) => this.pos(v));
    for (const iid of instanceIds) {
      const inst = this.instances.get(iid);
      const d = inst && this.defs.get(inst.defId);
      const b = d && d.model.bounds();
      if (!b) continue;
      const M = new Matrix4().fromArray(inst.m);
      for (const c of boxCorners(b)) pts.push(c.applyMatrix4(M));
    }
    if (!pts.length) return null;
    const min = new Vector3(Infinity, Infinity, Infinity);
    for (const p of pts) min.min(p);
    const model = this.extract(faceIds, [...allEdges], min.clone().negate());
    // instance yang ikut dipilih dilebur ke dalam definisi baru
    for (const iid of instanceIds) {
      const inst = this.instances.get(iid);
      const d = inst && this.defs.get(inst.defId);
      if (!d) continue;
      const M = new Matrix4().makeTranslation(-min.x, -min.y, -min.z).multiply(new Matrix4().fromArray(inst.m));
      model.mergeFrom(d.model, M, inst.mat);
      this.instances.delete(iid);
    }
    // buang dari model induk
    for (const fid of faceIds) this.faces.delete(fid);
    for (const eid of allEdges) {
      if (!this.edges.has(eid)) continue;
      if (this.facesOfEdge(eid).length) continue; // masih dipakai bidang lain
      const e = this.edges.get(eid);
      this.edges.delete(eid);
      this.edgeIndex.delete(edgeKey(e.a, e.b));
    }
    this.removeOrphanVerts();
    this.pruneDefs();
    const defId = this.newId();
    this.defs.set(defId, { id: defId, name, type, meta: null, model });
    return this.addInstance(defId, new Matrix4().makeTranslation(min.x, min.y, min.z));
  }

  addDefinition(name, type, model, meta = null) {
    const id = this.newId();
    this.defs.set(id, { id, name, type, meta, model });
    return id;
  }

  addInstance(defId, matrix, mat = null) {
    const id = this.newId();
    const m = matrix instanceof Matrix4 ? matrix.toArray() : [...matrix];
    this.instances.set(id, { id, defId, m, mat });
    return id;
  }

  // Grup berisi komponen/grup lain ("kelompok"): anggotanya tetap instance biasa (rak tetap terhitung),
  // ditandai nomor kelompok yang sama sehingga dipilih, dipindah, disalin bersama.
  kelompok(kel) {
    if (!kel) return [];
    const out = [];
    for (const i of this.instances.values()) if (i.kel === kel) out.push(i.id);
    return out;
  }

  // salinan instance ikut membentuk kelompok baru (bukan masuk kelompok asal). pairs: [[idAsal, idBaru]]
  copyKelompok(pairs) {
    const map = new Map();
    for (const [src, dst] of pairs) {
      const s = this.instances.get(src);
      const k = s?.kel;
      const d = this.instances.get(dst);
      if (!k || !d) continue;
      if (s.hidden) d.hidden = true; // anggota yang disembunyikan tetap tersembunyi di salinannya
      if (!map.has(k)) map.set(k, this.newId());
      d.kel = map.get(k);
    }
  }

  instanceMatrix(iid) {
    return new Matrix4().fromArray(this.instances.get(iid).m);
  }

  instanceCount(defId) {
    let n = 0;
    for (const i of this.instances.values()) if (i.defId === defId) n++;
    return n;
  }

  // Kotak batas instance di koordinat induk
  instanceBounds(iid) {
    const inst = this.instances.get(iid);
    const d = inst && this.defs.get(inst.defId);
    const b = d && d.model.bounds();
    if (!b) return null;
    const M = new Matrix4().fromArray(inst.m);
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const c of boxCorners(b)) {
      c.applyMatrix4(M);
      min.min(c);
      max.max(c);
    }
    return { min, max };
  }

  // Pecah instance menjadi geometri biasa
  explode(iid) {
    const inst = this.instances.get(iid);
    if (!inst) return null;
    const d = this.defs.get(inst.defId);
    this.instances.delete(iid);
    const r = d ? this.mergeFrom(d.model, inst.m, inst.mat) : { faces: [], edges: [] };
    this.pruneDefs();
    return r;
  }

  // Putar instance di sekitar titik pusat kotak batasnya (sumbu Z)
  rotateInstance(iid, angle, center) {
    const inst = this.instances.get(iid);
    if (!inst) return;
    const c = center || (() => {
      const b = this.instanceBounds(iid);
      return b ? b.min.clone().add(b.max).multiplyScalar(0.5) : new Vector3();
    })();
    const R = new Matrix4()
      .makeTranslation(c.x, c.y, 0)
      .multiply(new Matrix4().makeRotationZ(angle))
      .multiply(new Matrix4().makeTranslation(-c.x, -c.y, 0));
    inst.m = R.multiply(new Matrix4().fromArray(inst.m)).toArray();
  }

  translateInstance(iid, delta) {
    const inst = this.instances.get(iid);
    if (!inst) return;
    inst.m = new Matrix4().makeTranslation(delta.x, delta.y, delta.z).multiply(new Matrix4().fromArray(inst.m)).toArray();
  }

  // Grup hanya punya satu instance; buat salinan definisi bila dipakai bersama
  uniquify(iid) {
    const inst = this.instances.get(iid);
    const d = inst && this.defs.get(inst.defId);
    if (!d || this.instanceCount(d.id) < 2) return false;
    const model = new Model();
    model.fromJSON(d.model.toJSON());
    inst.defId = this.addDefinition(d.type === 'group' ? d.name : d.name + ' #2', d.type, model, d.meta ? { ...d.meta } : null);
    return true;
  }

  // Grup yang tidak lagi dipakai dibuang; komponen tetap disimpan di daftar
  pruneDefs() {
    for (const d of [...this.defs.values()]) {
      if (d.type === 'group' && this.instanceCount(d.id) === 0) this.defs.delete(d.id);
    }
  }

  // Bangun banyak poligon sekaligus (untuk model baru: orang, impor OBJ/FBX). Titik dilas lewat tabel hash,
  // bidang tidak dicek ganda. polys: [{pts: [Vector3], mat}].
  // Garis di antara dua bidang bermaterial sama yang sudutnya < softAngle (derajat) dihaluskan (tidak digambar).
  addPolysFast(polys, softAngle = 0) {
    const weld = new Map();
    const q = (x) => Math.round(x * 1e5);
    const vid = (p) => {
      const k = q(p.x) + ',' + q(p.y) + ',' + q(p.z);
      let id = weld.get(k);
      if (!id) {
        id = this.newId();
        this.verts.set(id, { id, p: p.clone() });
        weld.set(k, id);
      }
      return id;
    };
    const edgeFaces = new Map();
    const faceIds = [];
    for (const poly of polys) {
      const ids = [];
      for (const p of poly.pts) {
        const id = vid(p);
        if (ids[ids.length - 1] !== id) ids.push(id);
      }
      if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
      if (new Set(ids).size < 3 || ids.length !== new Set(ids).size) continue;
      const pts = ids.map((i) => this.pos(i));
      if (newell(pts).lengthSq() < 1e-14) continue;
      const fid = this.newId();
      this.faces.set(fid, { id: fid, loop: ids, holes: [], mat: poly.mat || null });
      faceIds.push(fid);
      for (let i = 0; i < ids.length; i++) {
        const eid = this.addEdge(ids[i], ids[(i + 1) % ids.length]);
        if (!edgeFaces.has(eid)) edgeFaces.set(eid, []);
        edgeFaces.get(eid).push(fid);
      }
    }
    if (softAngle > 0) {
      const cos = Math.cos((softAngle * Math.PI) / 180);
      const nrm = new Map();
      const n = (fid) => {
        if (!nrm.has(fid)) nrm.set(fid, this.faceNormal(fid));
        return nrm.get(fid);
      };
      for (const [eid, fs] of edgeFaces) {
        if (fs.length !== 2) continue;
        const [a, b] = fs.map((id) => this.faces.get(id));
        if ((a.mat || null) !== (b.mat || null)) continue;
        if (n(a.id).dot(n(b.id)) >= cos) this.edges.get(eid).soft = true;
      }
    }
    return faceIds;
  }

  // Balik arah bidang (sisi depan ↔ belakang)
  reverseFaces(fids) {
    let n = 0;
    for (const id of fids) {
      const f = this.faces.get(id);
      if (!f) continue;
      f.loop.reverse();
      f.holes.forEach((h) => h.reverse());
      n++;
    }
    return n;
  }

  // Haluskan (sembunyikan) atau tegaskan garis
  setSoft(eids, soft) {
    let n = 0;
    for (const id of eids) {
      const e = this.edges.get(id);
      if (!e) continue;
      if (soft) e.soft = true;
      else delete e.soft;
      n++;
    }
    return n;
  }

  // Kotak padat (6 bidang) dari pojok min ke max
  addBox(min, max, mat = null) {
    const P = (x, y, z) => this.addVertex(new Vector3(x, y, z));
    const [x0, y0, z0] = [min.x, min.y, min.z];
    const [x1, y1, z1] = [max.x, max.y, max.z];
    const v = [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)];
    const quads = [
      [3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7],
    ];
    const ids = [];
    for (const q of quads) {
      const id = this.addFace(q.map((i) => v[i]));
      if (id) {
        this.faces.get(id).mat = mat;
        ids.push(id);
      }
    }
    return ids;
  }

  // kotak batas seluruh geometri termasuk instance grup/komponen
  bounds() {
    if (this.verts.size === 0 && this.instances.size === 0) return null;
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const v of this.verts.values()) {
      min.min(v.p);
      max.max(v.p);
    }
    for (const iid of this.instances.keys()) {
      const b = this.instanceBounds(iid);
      if (b) {
        min.min(b.min);
        max.max(b.max);
      }
    }
    if (!Number.isFinite(min.x)) return null;
    return { min, max };
  }
}

// ---------- utilitas ----------
function segCross(a, b, c, d) {
  const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12));
}

export function boxCorners(b) {
  const out = [];
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new Vector3(x, y, z));
  return out;
}

export function edgeKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function faceLoops(f) {
  return [f.loop, ...f.holes];
}

export function loopHasEdge(l, a, b) {
  const n = l.length;
  for (let i = 0; i < n; i++) {
    const x = l[i];
    const y = l[(i + 1) % n];
    if ((x === a && y === b) || (x === b && y === a)) return true;
  }
  return false;
}

function insertBetween(l, a, b, m) {
  const n = l.length;
  for (let i = 0; i < n; i++) {
    const x = l[i];
    const y = l[(i + 1) % n];
    if ((x === a && y === b) || (x === b && y === a)) {
      l.splice(i + 1, 0, m);
      return;
    }
  }
}

function cyclicSlice(l, i, j) {
  const out = [];
  for (let k = i; ; k = (k + 1) % l.length) {
    out.push(l[k]);
    if (k === j) break;
  }
  return out;
}

// putar loop agar berbentuk [v, ..., u] ketika loop berjalan u->v (atau v->u, dibalik)
function rotateToEdge(loop, u, v) {
  let l = loop;
  let i = l.indexOf(u);
  if (l[(i + 1) % l.length] !== v) {
    l = [...l].reverse();
    i = l.indexOf(u);
    if (l[(i + 1) % l.length] !== v) return null;
  }
  const s = (i + 1) % l.length; // posisi v
  return [...l.slice(s), ...l.slice(0, s)];
}

export function newell(pts) {
  const n = new Vector3();
  for (let i = 0; i < pts.length; i++) {
    const c = pts[i];
    const d = pts[(i + 1) % pts.length];
    n.x += (c.y - d.y) * (c.z + d.z);
    n.y += (c.z - d.z) * (c.x + d.x);
    n.z += (c.x - d.x) * (c.y + d.y);
  }
  return n;
}

export function pointInPoly(q, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// titik terdekat antar dua ruas 3D (null bila sejajar). s = posisi pada p1-p2, u = posisi pada q1-q2 (0..1)
export function segSegClosest(p1, p2, q1, q2) {
  const d1 = p2.clone().sub(p1);
  const d2 = q2.clone().sub(q1);
  const r = p1.clone().sub(q1);
  const a = d1.dot(d1);
  const e = d2.dot(d2);
  const f = d2.dot(r);
  const c = d1.dot(r);
  const b = d1.dot(d2);
  const den = a * e - b * b;
  if (a < 1e-12 || e < 1e-12 || den < 1e-12 * a * e) return null;
  let s = (b * f - c * e) / den;
  s = Math.min(1, Math.max(0, s));
  let u = (b * s + f) / e;
  if (u < 0 || u > 1) {
    u = Math.min(1, Math.max(0, u));
    s = Math.min(1, Math.max(0, (b * u - c) / a));
  }
  const x = p1.clone().addScaledVector(d1, s);
  const y = q1.clone().addScaledVector(d2, u);
  return { s, u, p: x.clone().add(y).multiplyScalar(0.5), dist: x.distanceTo(y) };
}

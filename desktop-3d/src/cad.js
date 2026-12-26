// Ekspor dan impor gambar CAD (DWG / DXF) memakai pustaka acad-ts (MIT). Satuan model: meter.
import * as A from '@node-projects/acad-ts';
import { Matrix4, Vector3 } from 'three';
import { Model } from './model.js';
import { LAPISAN_BAWAAN, lapisanInstance } from './lapisan.js';

const XYZ = (p) => new A.XYZ(p.x, p.y, p.z);

function garis(a, b, layer) {
  const l = new A.Line();
  l.startPoint = XYZ(a);
  l.endPoint = XYZ(b);
  if (layer) l.layer = layer;
  return l;
}

function teks(p, isi, tinggi, layer) {
  const t = new A.TextEntity();
  t.insertPoint = XYZ(p);
  t.height = tinggi;
  t.value = String(isi).replace(/\s*\n\s*/g, ' ');
  if (layer) t.layer = layer;
  return t;
}

const garisDef = (model) => [...model.edges.values()].filter((e) => !e.soft).map((e) => [model.pos(e.a), model.pos(e.b)]);

// matriks hanya geser + putar terhadap sumbu Z (tanpa cermin / skala) -> bisa jadi blok CAD
function sebagaiBlok(e) {
  const nol = (v) => Math.abs(v) < 1e-6;
  return nol(e[2]) && nol(e[6]) && nol(e[8]) && nol(e[9]) && nol(e[10] - 1) && nol(Math.hypot(e[0], e[1]) - 1) && e[0] * e[5] - e[1] * e[4] > 0;
}

export function dokumenCad(root, { tampak = () => true } = {}) {
  const doc = new A.CadDocument();
  doc.header.version = A.ACadVersion.AC1015;
  doc.header.insUnits = A.UnitsType.Meters;
  const layer = new Map();
  for (const l of LAPISAN_BAWAAN) {
    const L = new A.Layer(l.cad);
    L.color = new A.Color(l.aci);
    doc.layers.add(L);
    layer.set(l.id, L);
  }
  const lapis = (id) => layer.get(id) || layer.get('umum');
  const blok = new Map();
  let jumlah = 0;
  for (const inst of root.instances.values()) {
    const def = root.defs.get(inst.defId);
    if (!def || inst.hidden || !tampak(inst, def)) continue;
    const L = lapis(lapisanInstance(root, inst));
    const isi = garisDef(def.model);
    if (!isi.length) continue;
    jumlah++;
    if (sebagaiBlok(inst.m)) {
      let b = blok.get(def.id);
      if (!b) {
        const nama = `${String(def.meta?.jenis || 'BENDA').toUpperCase().replace(/[^A-Z0-9]+/g, '-')}_${def.id}`;
        b = new A.BlockRecord(nama);
        for (const [p, q] of isi) b.entities.add(garis(p, q));
        doc.blockRecords.add(b);
        blok.set(def.id, b);
      }
      const ins = new A.Insert(b);
      ins.insertPoint = new A.XYZ(inst.m[12], inst.m[13], inst.m[14]);
      ins.rotation = Math.atan2(inst.m[1], inst.m[0]);
      ins.layer = L;
      doc.entities.add(ins);
    } else {
      const M = new Matrix4().fromArray(inst.m);
      for (const [p, q] of isi) doc.entities.add(garis(p.clone().applyMatrix4(M), q.clone().applyMatrix4(M), L));
    }
  }
  for (const [p, q] of garisDef(root)) doc.entities.add(garis(p, q, lapis('umum')));
  const an = lapis('anotasi');
  for (const d of root.dims.values()) {
    const { a, b, len } = root.dimPoints(d);
    const A2 = a.clone().add(d.off);
    const B2 = b.clone().add(d.off);
    for (const [p, q] of [[a, A2], [b, B2], [A2, B2]]) doc.entities.add(garis(p, q, an));
    doc.entities.add(teks(A2.clone().add(B2).multiplyScalar(0.5), len.toFixed(3), 0.25, an));
  }
  for (const l of root.labels.values()) {
    doc.entities.add(garis(l.p, l.q, an));
    doc.entities.add(teks(l.q, l.text, 0.3, an));
  }
  return { doc, jumlah };
}

export function eksporCad(root, format, opsi) {
  const { doc, jumlah } = dokumenCad(root, opsi);
  if (format === 'dwg') return { data: A.DwgWriter.writeToBuffer(doc), jumlah };
  const bagian = [];
  A.DxfWriter.writeToStream({ write: (s) => bagian.push(s) }, doc);
  return { data: bagian.join(''), jumlah };
}

// ---------- impor ----------
const SATUAN = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1 };

export function bacaCad(nama, data) {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  const dwg = /\.dwg$/i.test(nama);
  const doc = dwg ? A.DwgReader.readFromStream(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)) : A.DxfReader.readFromStream(u8);
  const ruas = []; // [ax, ay, bx, by] dalam satuan gambar
  const tulisan = [];
  const MAKS = 250000;
  const tambah = (M, p, q) => {
    if (ruas.length >= MAKS) return;
    const a = new Vector3(p.x, p.y, 0).applyMatrix4(M);
    const b = new Vector3(q.x, q.y, 0).applyMatrix4(M);
    if (Number.isFinite(a.x + a.y + b.x + b.y)) ruas.push([a.x, a.y, b.x, b.y]);
  };
  const rantai = (M, pts, tutup) => {
    for (let i = 0; i + 1 < pts.length; i++) tambah(M, pts[i], pts[i + 1]);
    if (tutup && pts.length > 2) tambah(M, pts[pts.length - 1], pts[0]);
  };
  const busur = (c, r, a0, a1) => {
    let s = a1 - a0;
    while (s <= 1e-9) s += Math.PI * 2;
    const n = Math.max(2, Math.ceil(s / (Math.PI / 24)));
    return Array.from({ length: n + 1 }, (_, i) => ({ x: c.x + r * Math.cos(a0 + (s * i) / n), y: c.y + r * Math.sin(a0 + (s * i) / n) }));
  };
  // ruas LWPOLYLINE dengan bulge = busur
  const bulge = (a, b, k) => {
    const sudut = 4 * Math.atan(k);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 1e-12) return [a, b];
    const r = d / (2 * Math.sin(sudut / 2));
    const h = r * Math.cos(sudut / 2);
    const c = { x: (a.x + b.x) / 2 - ((b.y - a.y) / d) * h, y: (a.y + b.y) / 2 + ((b.x - a.x) / d) * h };
    const a0 = Math.atan2(a.y - c.y, a.x - c.x);
    const n = Math.max(2, Math.ceil(Math.abs(sudut) / (Math.PI / 24)));
    return Array.from({ length: n + 1 }, (_, i) => ({ x: c.x + Math.abs(r) * Math.cos(a0 + (sudut * i) / n), y: c.y + Math.abs(r) * Math.sin(a0 + (sudut * i) / n) }));
  };
  const cermin = new Matrix4().makeScale(-1, 1, 1);
  const jalan = (entities, M, dalam) => {
    for (const e of entities) {
      if (ruas.length >= MAKS) return;
      if (e.isInvisible) continue;
      const ocs = e.normal && e.normal.z < 0 ? M.clone().multiply(cermin) : M;
      if (e instanceof A.Line) tambah(M, e.startPoint, e.endPoint);
      else if (e instanceof A.Arc) rantai(ocs, busur(e.center, e.radius, e.startAngle, e.endAngle), false);
      else if (e instanceof A.Circle) rantai(ocs, busur(e.center, e.radius, 0, Math.PI * 2), false);
      else if (e instanceof A.LwPolyline) {
        const v = [...e.vertices];
        const n = e.isClosed ? v.length : v.length - 1;
        for (let i = 0; i < n; i++) {
          const a = v[i].location;
          const b = v[(i + 1) % v.length].location;
          rantai(ocs, v[i].bulge ? bulge(a, b, v[i].bulge) : [a, b], false);
        }
      } else if (e instanceof A.Polyline2D || e instanceof A.Polyline3D) rantai(M, [...e.vertices].map((v) => v.location), e.isClosed);
      else if (e instanceof A.Face3D) rantai(M, [e.firstCorner, e.secondCorner, e.thirdCorner, e.fourthCorner], true);
      else if (e instanceof A.Ellipse) {
        const u = e.majorAxisEndPoint;
        const a = Math.hypot(u.x, u.y);
        const b = a * e.radiusRatio;
        const th = Math.atan2(u.y, u.x);
        const s = (e.endParameter - e.startParameter + Math.PI * 4) % (Math.PI * 2) || Math.PI * 2;
        const n = Math.max(8, Math.ceil(s / (Math.PI / 24)));
        rantai(M, Array.from({ length: n + 1 }, (_, i) => {
          const t = e.startParameter + (s * i) / n;
          return { x: e.center.x + a * Math.cos(t) * Math.cos(th) - b * Math.sin(t) * Math.sin(th), y: e.center.y + a * Math.cos(t) * Math.sin(th) + b * Math.sin(t) * Math.cos(th) };
        }), false);
      } else if (e instanceof A.Spline) rantai(M, [...(e.fitPoints?.length ? e.fitPoints : e.controlPoints)], e.isClosed);
      else if (e instanceof A.Insert && e.block && dalam < 8) {
        const dasar = e.block.blockEntity?.basePoint || { x: 0, y: 0 };
        const kol = Math.min(200, e.columnCount || 1);
        const bar = Math.min(200, e.rowCount || 1);
        for (let i = 0; i < kol; i++) {
          for (let j = 0; j < bar; j++) {
            const T = ocs.clone()
              .multiply(new Matrix4().makeTranslation(e.insertPoint.x, e.insertPoint.y, 0))
              .multiply(new Matrix4().makeRotationZ(e.rotation || 0))
              .multiply(new Matrix4().makeTranslation(i * (e.columnSpacing || 0), j * (e.rowSpacing || 0), 0))
              .multiply(new Matrix4().makeScale(e.xScale || 1, e.yScale || 1, 1))
              .multiply(new Matrix4().makeTranslation(-dasar.x, -dasar.y, 0));
            jalan(e.block.entities, T, dalam + 1);
          }
        }
      } else if ((e instanceof A.TextEntity || e instanceof A.MText) && tulisan.length < 3000) {
        const isi = String(e.plainText ?? e.value ?? '').trim();
        if (isi) {
          const p = new Vector3(e.insertPoint.x, e.insertPoint.y, 0).applyMatrix4(M);
          tulisan.push({ x: p.x, y: p.y, teks: isi.slice(0, 80) });
        }
      }
    }
  };
  jalan(doc.entities, new Matrix4(), 0);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [ax, ay, bx, by] of ruas) {
    x0 = Math.min(x0, ax, bx);
    y0 = Math.min(y0, ay, by);
    x1 = Math.max(x1, ax, bx);
    y1 = Math.max(y1, ay, by);
  }
  const besar = Math.max(x1 - x0, y1 - y0);
  // satuan dari berkas; bila kosong ditebak dari besar gambarnya
  const skala = SATUAN[doc.header.insUnits] || (besar > 2000 ? 0.001 : besar > 500 ? 0.01 : 1);
  return { ruas, tulisan, skala, kotak: ruas.length ? { x0, y0, x1, y1 } : null, penuh: ruas.length >= MAKS };
}

// garis CAD -> model Esa (hanya garis, rata di lantai), titik berimpit dilas
export function modelCad(hasil, skala, keAsal = true) {
  const m = new Model();
  const ox = keAsal ? hasil.kotak.x0 : 0;
  const oy = keAsal ? hasil.kotak.y0 : 0;
  const titik = new Map();
  const vid = (x, y) => {
    const px = (x - ox) * skala;
    const py = (y - oy) * skala;
    const k = Math.round(px * 1000) + ',' + Math.round(py * 1000);
    let id = titik.get(k);
    if (!id) {
      id = m.newId();
      m.verts.set(id, { id, p: new Vector3(px, py, 0) });
      titik.set(k, id);
    }
    return id;
  };
  for (const [ax, ay, bx, by] of hasil.ruas) {
    const a = vid(ax, ay);
    const b = vid(bx, by);
    if (a !== b) m.addEdge(a, b);
  }
  return m;
}

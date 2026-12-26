// Pemeriksaan aturan gudang: jangkauan reach truck, jarak ke atap/lampu, ruang bebas balok,
// lebar gang, rak yang terjepit, underpass, dan rak yang menabrak kolom/dinding. Tanpa antarmuka.
import { Matrix4, Vector3 } from 'three';
import { RACK_DEFAULTS, ruangBebas } from './rack.js';

export const ATURAN_AWAL = {
  maksReach: 11, // lantai -> permukaan palet level teratas
  minAtap: 1.2, // barang teratas -> atap / lampu / rangka
  minBalok: 0.15, // atas barang -> bawah balok
  minGang: 3.3,
  minUnderpass: 6,
  batasSpacer: 1.5, // jarak antar punggung rak sampai segini dianggap row spacer (termasuk celah pilar), bukan gang
};

const EPS = 0.0015;
const nf = (v) => v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// rak di dunia: empat sudut tapak, arah panjang, ketinggian penting
function daftarRak(root) {
  const out = [];
  for (const inst of root.instances.values()) {
    const d = root.defs.get(inst.defId);
    const m = d?.meta;
    if (m?.jenis !== 'rak') continue;
    const M = new Matrix4().fromArray(inst.m);
    const P = m.panjangTotal || 0;
    const D = m.kedalaman || RACK_DEFAULTS.kedalaman;
    const sudut = [[0, 0], [P, 0], [P, D], [0, D]].map(([x, y]) => new Vector3(x, y, 0).applyMatrix4(M));
    const u = sudut[1].clone().sub(sudut[0]);
    u.z = 0;
    if (u.length() < 1e-6) continue;
    u.normalize();
    const p = { ...RACK_DEFAULTS, ...m };
    const elevasi = m.elevasi || [];
    const z0 = sudut[0].z;
    const atas = elevasi.length ? elevasi[elevasi.length - 1] : 0;
    out.push({ id: inst.id, meta: m, p, sudut, u, z0, balokAtas: z0 + atas, permukaan: z0 + atas + p.tebalPalet, puncak: z0 + atas + p.tebalPalet + p.tinggiBarang });
  }
  return out;
}

// potong poligon (dengan z) oleh tapak persegi panjang; kembalikan z terendah di dalam tapak, atau null
function zTerendahDiTapak(tri, rak) {
  const o = rak.sudut[0];
  const u = rak.u;
  const v = new Vector3(-u.y, u.x, 0);
  const P = rak.meta.panjangTotal;
  const lintang = rak.sudut[3].clone().sub(o).dot(v);
  let poly = tri.map((p) => [(p.x - o.x) * u.x + (p.y - o.y) * u.y, (p.x - o.x) * v.x + (p.y - o.y) * v.y, p.z]);
  const batas = [[0, 0, 1], [0, P, -1], [1, Math.min(0, lintang), 1], [1, Math.max(0, lintang), -1]];
  for (const [sumbu, nilai, arah] of batas) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const fa = (a[sumbu] - nilai) * arah - 0.01;
      const fb = (b[sumbu] - nilai) * arah - 0.01;
      if (fa >= 0) out.push(a);
      if (fa >= 0 !== fb >= 0) {
        const t = fa / (fa - fb);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      }
    }
    poly = out;
    if (!poly.length) return null;
  }
  return Math.min(...poly.map((q) => q[2]));
}

// semua segitiga benda yang bisa menjadi "langit-langit": atap, lampu, rangka, mezzanine, geometri lepas
function langit(root, mulaiZ) {
  const out = [];
  const cache = new Map();
  const tambah = (model, M, grup) => {
    let tris = cache.get(model);
    if (!tris) {
      tris = [];
      for (const f of model.faces.values()) for (const t of model.triangulate(f)) tris.push(t.map((i) => (i.isVector3 ? i : model.pos(i))));
      cache.set(model, tris);
    }
    for (const t of tris) {
      const w = M ? t.map((p) => p.clone().applyMatrix4(M)) : t;
      if (Math.max(w[0].z, w[1].z, w[2].z) < mulaiZ) continue;
      grup.tri.push({ p: w, x0: Math.min(w[0].x, w[1].x, w[2].x), x1: Math.max(w[0].x, w[1].x, w[2].x), y0: Math.min(w[0].y, w[1].y, w[2].y), y1: Math.max(w[0].y, w[1].y, w[2].y) });
      for (const p of w) {
        grup.x0 = Math.min(grup.x0, p.x);
        grup.x1 = Math.max(grup.x1, p.x);
        grup.y0 = Math.min(grup.y0, p.y);
        grup.y1 = Math.max(grup.y1, p.y);
      }
    }
  };
  const grupBaru = () => ({ tri: [], x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const lepas = grupBaru();
  tambah(root, null, lepas);
  if (lepas.tri.length) out.push(lepas);
  for (const inst of root.instances.values()) {
    const d = root.defs.get(inst.defId);
    const j = d?.meta?.jenis;
    if (!d || j === 'rak' || j === 'blok' || j === 'orang' || j === 'tulisan' || d.meta?.faceMe) continue;
    const g = grupBaru();
    tambah(d.model, new Matrix4().fromArray(inst.m), g);
    if (g.tri.length) out.push(g);
  }
  return out;
}

const tumpang = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

export function periksaAturan(root, aturan = {}) {
  const A = { ...ATURAN_AWAL, ...aturan };
  const raks = daftarRak(root);
  const hasil = [];
  const kumpul = new Map(); // kunci -> {teks, ids}
  const tambah = (kunci, teks, ...ids) => {
    let g = kumpul.get(kunci);
    if (!g) kumpul.set(kunci, (g = { kunci, teks, ids: new Set() }));
    for (const id of ids) g.ids.add(id);
  };

  for (const r of raks) {
    const { meta, p } = r;
    const elevasi = meta.elevasi || [];
    if (!elevasi.length) continue;
    if (r.permukaan > A.maksReach + EPS) tambah(`reach:${r.permukaan.toFixed(2)}`, `Palet level teratas ${nf(r.permukaan)} m dari lantai, melewati jangkauan reach truck ${nf(A.maksReach)} m`, r.id);
    const bebas = ruangBebas(elevasi, p).filter((x) => x !== null);
    const min = bebas.length ? Math.min(...bebas) : Infinity;
    if (min < A.minBalok - EPS) tambah(`balok:${min.toFixed(2)}`, `Ruang di atas barang ke balok hanya ${nf(min)} m (minimal ${nf(A.minBalok)} m)`, r.id);
    if (meta.bayUnderpass?.length) {
      const t = +p.tinggiUnderpass || 0;
      // lorong pintu darurat / pejalan kaki: rendah dan terlalu sempit untuk forklift
      const pejalan = t >= 2.1 - EPS && t <= 3 + EPS && p.panjangBay < A.minGang;
      if (!pejalan && t < A.minUnderpass - EPS) tambah(`under:${t.toFixed(2)}`, `Underpass tinggi bebas ${nf(t)} m (minimal ${nf(A.minUnderpass)} m)`, r.id);
    }
  }

  // jarak barang teratas ke atap / lampu
  if (raks.length) {
    const grup = langit(root, Math.min(...raks.map((r) => r.balokAtas)));
    for (const r of raks) {
      if (!(r.meta.elevasi || []).length) continue;
      const xs = r.sudut.map((s) => s.x);
      const ys = r.sudut.map((s) => s.y);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const y0 = Math.min(...ys);
      const y1 = Math.max(...ys);
      let rendah = Infinity;
      for (const g of grup) {
        if (g.x1 < x0 || g.x0 > x1 || g.y1 < y0 || g.y0 > y1) continue;
        for (const t of g.tri) {
          if (t.x1 < x0 || t.x0 > x1 || t.y1 < y0 || t.y0 > y1) continue;
          const z = zTerendahDiTapak(t.p, r);
          if (z !== null && z > r.balokAtas + 0.05 && z < rendah) rendah = z;
        }
      }
      const sisa = rendah - r.puncak;
      if (sisa < A.minAtap - EPS) tambah(`atap:${sisa.toFixed(1)}`, `Barang teratas ke atap/lampu hanya ${nf(sisa)} m (minimal ${nf(A.minAtap)} m)`, r.id);
    }
  }

  // lebar gang antar rak sejajar
  const sisi = new Map(); // id -> sisi (+/-) yang sudah tertutup rak lain
  const tutup = (id, arah) => sisi.set(id, (sisi.get(id) || 0) | arah);
  for (let i = 0; i < raks.length; i++) {
    const a = raks[i];
    const v = new Vector3(-a.u.y, a.u.x, 0);
    const rentang = (r, s) => {
      const k = r.sudut.map((q) => (q.x - a.sudut[0].x) * s.x + (q.y - a.sudut[0].y) * s.y);
      return [Math.min(...k), Math.max(...k)];
    };
    const au = rentang(a, a.u);
    const av = rentang(a, v);
    for (let j = i + 1; j < raks.length; j++) {
      const b = raks[j];
      if (Math.abs(a.u.x * b.u.y - a.u.y * b.u.x) > 0.02) continue;
      const bu = rentang(b, a.u);
      if (tumpang(au[0], au[1], bu[0], bu[1]) < 0.5) continue;
      const bv = rentang(b, v);
      const jarak = -tumpang(av[0], av[1], bv[0], bv[1]);
      if (jarak > -0.02 && jarak < A.minGang - EPS) {
        const diDepan = bv[0] + bv[1] > av[0] + av[1]; // b di sisi +v dari a
        const searah = a.u.dot(b.u) > 0;
        tutup(a.id, diDepan ? 1 : 2);
        tutup(b.id, diDepan === searah ? 2 : 1);
      }
      if (jarak < -0.02) tambah('tabrak-rak', 'Ada rak yang saling menembus', a.id, b.id);
      else if (jarak > A.batasSpacer + EPS && jarak < A.minGang - EPS) tambah(`gang:${jarak.toFixed(2)}`, `Gang antar rak ${nf(jarak)} m, kurang dari ${nf(A.minGang)} m`, a.id, b.id);
    }
  }

  for (const [id, m] of sisi) if (m === 3) tambah('jepit', `Rak terjepit: kedua sisinya tidak punya gang selebar ${nf(A.minGang)} m`, id);

  // rak menabrak kolom / dinding / office, dan marka gang yang terlalu sempit
  const halang = [];
  for (const inst of root.instances.values()) {
    const m = root.defs.get(inst.defId)?.meta;
    if (!m) continue;
    if (m.jenis === 'gang' && m.lebar < A.minGang - EPS) tambah(`marka:${m.lebar.toFixed(2)}`, `Marka gang ${nf(m.lebar)} m, kurang dari ${nf(A.minGang)} m`, inst.id);
    const pilar = m.jenis === 'kolom' || (m.jenis === 'barang' && String(m.barang).startsWith('pilar'));
    if (pilar || m.jenis === 'dinding' || m.jenis === 'office') {
      const b = root.instanceBounds(inst.id);
      if (b) halang.push({ id: inst.id, b, nama: pilar ? 'kolom' : m.jenis });
    }
  }
  for (const r of raks) {
    const xs = r.sudut.map((s) => s.x);
    const ys = r.sudut.map((s) => s.y);
    const tegak = Math.abs(r.u.x) < 0.02 || Math.abs(r.u.y) < 0.02;
    for (const h of halang) {
      if (!tegak) break;
      if (h.b.max.z <= r.z0 + 0.05 || h.b.min.z >= r.puncak) continue;
      if (tumpang(Math.min(...xs), Math.max(...xs), h.b.min.x, h.b.max.x) > 0.02 && tumpang(Math.min(...ys), Math.max(...ys), h.b.min.y, h.b.max.y) > 0.02) tambah(`tabrak:${h.nama}`, `Rak menabrak ${h.nama}`, r.id, h.id);
    }
  }

  for (const g of kumpul.values()) {
    const ids = [...g.ids];
    hasil.push({ jenis: g.kunci.split(':')[0], teks: g.teks, ids });
  }
  return hasil;
}

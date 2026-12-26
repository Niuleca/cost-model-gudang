// Pembuat bagian bangunan gudang: lantai, dinding, atap, mezzanine, office, loading dock, ramp,
// dan penanda lantai (area, gang, jalur pejalan kaki, arsir). Satuan meter, Z ke atas.
// Setiap fungsi mengembalikan {model, meta, nama} dalam koordinat lokalnya sendiri.
import { Vector3 } from 'three';
import { Model } from './model.js';
import { balok } from './muatan.js';

const V = (x, y, z = 0) => new Vector3(x, y, z);
export const fmt = (v) => (Math.round(v * 100) / 100).toLocaleString('id-ID');

// garis: [[a, b]] batang kecil yang cukup digambar sebagai garis tipis
function jadi(P, meta, nama, garis = []) {
  const model = new Model();
  model.addPolysFast(P);
  const titik = new Map();
  const vid = (p) => {
    const k = `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;
    if (!titik.has(k)) {
      const id = model.newId();
      model.verts.set(id, { id, p: p.clone() });
      titik.set(k, id);
    }
    return titik.get(k);
  };
  for (const [a, b] of garis) model.addEdge(vid(a), vid(b));
  return { model, meta, nama };
}

// balok miring: batang berpenampang w (mendatar) x h dari titik a ke b
export function batang(P, a, b, w, h, mat) {
  const d = b.clone().sub(a).normalize();
  const atas = Math.abs(d.z) > 0.999 ? V(0, 1, 0) : V(0, 0, 1);
  const s = new Vector3().crossVectors(d, atas).normalize().multiplyScalar(w / 2);
  const t = new Vector3().crossVectors(s, d).normalize().multiplyScalar(h / 2);
  const ujung = (p) => [p.clone().sub(s).sub(t), p.clone().add(s).sub(t), p.clone().add(s).add(t), p.clone().sub(s).add(t)];
  const A = ujung(a);
  const B = ujung(b);
  P.push({ pts: [A[3], A[2], A[1], A[0]], mat }, { pts: B, mat });
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    P.push({ pts: [A[i], A[j], B[j], B[i]], mat });
  }
}

export function buatLantai({ panjang, lebar, tebal = 0.15, mat = 'lantai-epoksi-abu' }) {
  const P = [];
  balok(P, 0, 0, -tebal, panjang, lebar, 0, mat);
  return jadi(P, { jenis: 'lantai', panjang, lebar, luas: panjang * lebar }, `Lantai ${fmt(panjang)}×${fmt(lebar)} m`);
}

// dinding sepanjang sumbu X lokal; bukaan: [{dari, lebar, tinggi, ambang}]
export function potonganDinding(P, { panjang, tinggi, tebal, mat, bukaan = [] }) {
  const y0 = -tebal / 2;
  const y1 = tebal / 2;
  const urut = bukaan
    .map((b) => ({ a: Math.max(0, b.dari), b: Math.min(panjang, b.dari + b.lebar), z0: Math.max(0, b.ambang || 0), z1: Math.min(tinggi, (b.ambang || 0) + b.tinggi) }))
    .filter((o) => o.b - o.a > 0.01)
    .sort((p, q) => p.a - q.a);
  let x = 0;
  for (const o of urut) {
    if (o.a < x) continue;
    if (o.a - x > 0.001) balok(P, x, y0, 0, o.a, y1, tinggi, mat);
    if (o.z0 > 0.001) balok(P, o.a, y0, 0, o.b, y1, o.z0, mat);
    if (tinggi - o.z1 > 0.001) balok(P, o.a, y0, o.z1, o.b, y1, tinggi, mat);
    x = o.b;
  }
  if (panjang - x > 0.001) balok(P, x, y0, 0, panjang, y1, tinggi, mat);
}

export function buatDinding({ panjang, tinggi = 8, tebal = 0.2, mat = 'dinding-panel', bukaan = [] }) {
  const P = [];
  potonganDinding(P, { panjang, tinggi, tebal, mat, bukaan });
  return jadi(P, { jenis: 'dinding', panjang, tinggi, tebal, mat, bukaan }, `Dinding ${fmt(panjang)} m · tinggi ${fmt(tinggi)} m`);
}

// atap pelana: bubungan sejajar X, bentang searah Y. Rangka kuda-kuda + gording + penutup tembus pandang.
export function buatAtap({ panjang, lebar, talang = 9, kemiringan = 10, jarakKuda = 6, penutup = true }) {
  const naik = (lebar / 2) * Math.tan((kemiringan * Math.PI) / 180);
  const bubungan = talang + naik;
  const P = [];
  const G = []; // batang pengisi & gording: garis tipis agar rangka tetap terlihat ringan
  const n = Math.max(1, Math.round(panjang / jarakKuda));
  const bagi = Math.max(2, Math.round(lebar / 2 / 3));
  const zAtas = (y) => talang + naik * (1 - Math.abs(y - lebar / 2) / (lebar / 2));
  const T = 0.12;
  for (let i = 0; i <= n; i++) {
    const x = Math.min(panjang - T / 2, Math.max(T / 2, (panjang * i) / n));
    batang(P, V(x, 0, talang), V(x, lebar, talang), T, T, 'baja');
    batang(P, V(x, 0, talang), V(x, lebar / 2, bubungan), T, T, 'baja');
    batang(P, V(x, lebar / 2, bubungan), V(x, lebar, talang), T, T, 'baja');
    G.push([V(x, lebar / 2, talang), V(x, lebar / 2, bubungan)]);
    for (let k = 1; k < bagi; k++) {
      for (const y of [(lebar / 2) * (k / bagi), lebar - (lebar / 2) * (k / bagi)]) {
        G.push([V(x, y, talang), V(x, y, zAtas(y))]);
        const dalam = y < lebar / 2 ? y + lebar / 2 / bagi : y - lebar / 2 / bagi;
        G.push([V(x, y, talang), V(x, dalam, zAtas(dalam))]);
      }
    }
  }
  const gording = Math.max(2, Math.round(lebar / 2 / 1.8));
  for (let k = 0; k <= gording; k++) {
    const y = (lebar / 2) * (k / gording);
    for (const yy of k === gording ? [y] : [y, lebar - y]) G.push([V(0, yy, zAtas(yy) + T / 2 + 0.04), V(panjang, yy, zAtas(yy) + T / 2 + 0.04)]);
  }
  if (penutup) {
    const o = T / 2 + 0.1;
    P.push({ pts: [V(0, 0, talang + o), V(panjang, 0, talang + o), V(panjang, lebar / 2, bubungan + o), V(0, lebar / 2, bubungan + o)], mat: 'atap-tembus' });
    P.push({ pts: [V(0, lebar / 2, bubungan + o), V(panjang, lebar / 2, bubungan + o), V(panjang, lebar, talang + o), V(0, lebar, talang + o)], mat: 'atap-tembus' });
  }
  // tinggi bebas = sisi bawah batang bawah kuda-kuda
  return jadi(P, { jenis: 'atap', panjang, lebar, talang, bubungan, tinggiBebas: talang - T / 2 }, `Atap ${fmt(panjang)}×${fmt(lebar)} m · talang ${fmt(talang)} m`, G);
}

export function buatMezzanine({ panjang, lebar, tinggi = 4, tebal = 0.15, jarakKolom = 4, pagar = true, tangga = true, lebarTangga = 1.2 }) {
  const P = [];
  const k = 0.15;
  const nx = Math.max(1, Math.ceil(panjang / jarakKolom));
  const ny = Math.max(1, Math.ceil(lebar / jarakKolom));
  const bawah = tinggi - tebal;
  const hb = 0.25;
  for (let i = 0; i <= nx; i++) {
    const x = Math.min(panjang - k, (panjang * i) / nx);
    for (let j = 0; j <= ny; j++) {
      const y = Math.min(lebar - k, (lebar * j) / ny);
      balok(P, x, y, 0, x + k, y + k, bawah - hb, 'baja');
    }
    balok(P, x + 0.02, 0, bawah - hb, x + k - 0.02, lebar, bawah, 'baja');
  }
  for (let j = 0; j <= ny; j++) {
    const y = Math.min(lebar - k, (lebar * j) / ny);
    balok(P, 0, y + 0.02, bawah - hb + 0.001, panjang, y + k - 0.02, bawah - 0.001, 'baja');
  }
  balok(P, 0, 0, bawah, panjang, lebar, tinggi, 'beton');
  // tangga di luar sisi depan (y < 0), naik searah +X dan tiba di ujung kanan
  const anak = Math.ceil(tinggi / 0.18);
  const naik = tinggi / anak;
  const maju = 0.27;
  const panjangTangga = anak * maju;
  if (tangga) {
    const x0 = Math.max(0, panjang - panjangTangga);
    for (let i = 0; i < anak; i++) balok(P, x0 + i * maju, -lebarTangga, (i + 1) * naik - 0.05, x0 + (i + 1) * maju, 0, (i + 1) * naik, 'baja');
    for (const y of [-lebarTangga, -0.05]) {
      batang(P, V(x0, y + 0.025, 0.02), V(x0 + panjangTangga, y + 0.025, tinggi - 0.1), 0.05, 0.2, 'baja');
    }
    batang(P, V(x0, -lebarTangga + 0.025, 1), V(x0 + panjangTangga, -lebarTangga + 0.025, tinggi + 1), 0.05, 0.05, 'marka-kuning');
  }
  if (pagar) {
    const H = 1.1;
    const celah = tangga ? [Math.max(0, panjang - lebarTangga), panjang] : null;
    const sisi = [[V(0, 0.03), V(panjang, 0.03), true], [V(panjang - 0.03, 0), V(panjang - 0.03, lebar)], [V(panjang, lebar - 0.03), V(0, lebar - 0.03)], [V(0.03, lebar), V(0.03, 0)]];
    for (const [a, b, depan] of sisi) {
      const bagian = depan && celah ? [[a, V(celah[0], a.y)]] : [[a, b]];
      for (const [p, q] of bagian) {
        const L = p.distanceTo(q);
        if (L < 0.2) continue;
        const m = Math.max(1, Math.round(L / 1.5));
        for (let i = 0; i <= m; i++) {
          const c = p.clone().lerp(q, i / m);
          batang(P, V(c.x, c.y, tinggi), V(c.x, c.y, tinggi + H), 0.05, 0.05, 'marka-kuning');
        }
        for (const z of [H * 0.5, H]) batang(P, V(p.x, p.y, tinggi + z), V(q.x, q.y, tinggi + z), 0.05, 0.05, 'marka-kuning');
      }
    }
  }
  return jadi(P, { jenis: 'mezzanine', panjang, lebar, tinggi, luas: panjang * lebar }, `Mezzanine ${fmt(panjang)}×${fmt(lebar)} m · lantai ${fmt(tinggi)} m`);
}

// ruang kantor: empat dinding berjendela + pintu depan. Meja dipasang terpisah sebagai komponen.
export function buatOffice({ panjang, lebar, tinggi = 2.7 }) {
  const P = [];
  const t = 0.1;
  balok(P, 0, 0, 0, panjang, lebar, 0.02, 'keramik');
  const jendela = (L, lewati = []) => {
    const out = [];
    for (let x = 0.6; x + 1.2 <= L - 0.5; x += 2) if (!lewati.some((r) => x < r[1] && x + 1.2 > r[0])) out.push({ dari: x, lebar: 1.2, tinggi: 1.1, ambang: 0.9 });
    return out;
  };
  const sisi = [
    { asal: [0, t / 2], L: panjang, x: true, bukaan: [{ dari: 0.3, lebar: 0.95, tinggi: 2.1 }, ...jendela(panjang, [[0, 1.55]])] },
    { asal: [0, lebar - t / 2], L: panjang, x: true, bukaan: [] },
    { asal: [t / 2, t], L: lebar - 2 * t, x: false, bukaan: jendela(lebar - 2 * t) },
    { asal: [panjang - t / 2, t], L: lebar - 2 * t, x: false, bukaan: jendela(lebar - 2 * t) },
  ];
  for (const s of sisi) {
    const Q = [];
    potonganDinding(Q, { panjang: s.L, tinggi, tebal: t, mat: 'putih', bukaan: s.bukaan });
    for (const q of Q) P.push({ mat: q.mat, pts: (s.x ? q.pts : [...q.pts].reverse()).map((p) => (s.x ? V(s.asal[0] + p.x, s.asal[1] + p.y, p.z) : V(s.asal[0] + p.y, s.asal[1] + p.x, p.z))) });
    for (const b of s.bukaan) {
      if (!b.ambang) continue;
      const Qk = [];
      balok(Qk, b.dari, -0.008, b.ambang, b.dari + b.lebar, 0.008, b.ambang + b.tinggi, 'kaca');
      for (const q of Qk) P.push({ mat: q.mat, pts: (s.x ? q.pts : [...q.pts].reverse()).map((p) => (s.x ? V(s.asal[0] + p.x, s.asal[1] + p.y, p.z) : V(s.asal[0] + p.y, s.asal[1] + p.x, p.z))) });
    }
  }
  return jadi(P, { jenis: 'office', panjang, lebar, tinggi, luas: panjang * lebar }, `Office ${fmt(panjang)}×${fmt(lebar)} m`);
}

// posisi meja (lokal office): berderet menghadap dinding belakang
export function posisiMeja(panjang, lebar, n, p = 1.2, l = 1.2) {
  const out = [];
  const perBaris = Math.max(1, Math.floor((panjang - 0.4) / (p + 0.3)));
  for (let i = 0; i < n; i++) {
    const baris = Math.floor(i / perBaris);
    const kolom = i % perBaris;
    const y = lebar - 0.2 - l / 2 - baris * (l + 0.6);
    if (y - l / 2 < 0.2) break;
    out.push([0.25 + p / 2 + kolom * (p + 0.3), y]);
  }
  return out;
}

// satu pintu loading dock: x sepanjang dinding (tengah pintu = 0), +y = ke luar gedung
export function buatDock({ lebar = 3, tinggi = 3.5, leveler = true, kanopi = true, bumper = true }) {
  const P = [];
  const t = 0.26; // lebih tebal dari dinding agar kusennya terlihat dari kedua sisi
  balok(P, -lebar / 2 - t, -t / 2, 0, -lebar / 2, t / 2, tinggi + t, 'marka-kuning');
  balok(P, lebar / 2, -t / 2, 0, lebar / 2 + t, t / 2, tinggi + t, 'marka-kuning');
  balok(P, -lebar / 2, -t / 2, tinggi, lebar / 2, t / 2, tinggi + t, 'marka-kuning');
  const n = Math.round(tinggi / 0.35);
  for (let i = 0; i < n; i++) balok(P, -lebar / 2, -0.04, (tinggi * i) / n + 0.008, lebar / 2, 0.02, (tinggi * (i + 1)) / n, 'abu-muda');
  if (leveler) {
    balok(P, -lebar / 2 + 0.3, -2, 0.002, lebar / 2 - 0.3, -t / 2 - 0.02, 0.03, 'abu-tua');
    balok(P, -lebar / 2 + 0.35, t / 2, -0.05, lebar / 2 - 0.35, 0.45, 0.01, 'baja');
  }
  if (bumper) for (const s of [-1, 1]) balok(P, s * (lebar / 2 - 0.25) - 0.12, t / 2, -0.55, s * (lebar / 2 - 0.25) + 0.12, t / 2 + 0.12, -0.05, 'hitam');
  if (kanopi) {
    balok(P, -lebar / 2 - 0.4, t / 2, tinggi + t + 0.15, lebar / 2 + 0.4, 1.8, tinggi + t + 0.25, 'atap-spandek');
    for (const s of [-1, 1]) batang(P, V(s * (lebar / 2 + 0.3), t / 2, tinggi + t + 0.8), V(s * (lebar / 2 + 0.3), 1.6, tinggi + t + 0.22), 0.05, 0.05, 'baja');
  }
  return jadi(P, { jenis: 'dock', lebar, tinggi }, `Loading dock ${fmt(lebar)}×${fmt(tinggi)} m`);
}

// ramp: naik searah +X
export function buatRamp({ panjang, lebar = 2, naik = 1 }) {
  const P = [];
  const y = lebar / 2;
  const a = [V(0, -y, 0), V(panjang, -y, 0), V(panjang, -y, naik)];
  const b = [V(0, y, 0), V(panjang, y, 0), V(panjang, y, naik)];
  P.push({ pts: a, mat: 'beton' }, { pts: [b[2], b[1], b[0]], mat: 'beton' });
  P.push({ pts: [a[0], a[2], b[2], b[0]], mat: 'beton' });
  P.push({ pts: [a[1], b[1], b[2], a[2]], mat: 'beton' });
  P.push({ pts: [b[0], b[1], a[1], a[0]], mat: 'beton' });
  return jadi(P, { jenis: 'ramp', panjang, lebar, naik, kemiringan: naik / panjang }, `Ramp ${fmt(panjang)} m · naik ${fmt(naik)} m (1:${fmt(panjang / naik)})`);
}

// ---------- penanda lantai ----------
const Z_TANDA = 0.006;
const pita = (P, pts, mat, z = Z_TANDA) => P.push({ pts: pts.map((p) => V(p.x, p.y, z)), mat });

// geser polyline sejauh d ke kiri (arah jalan), sudut disambung miring
export function offsetGaris(pts, d) {
  const n = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const u = V(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y).normalize();
    n.push(V(-u.y, u.x));
  }
  return pts.map((p, i) => {
    const a = n[Math.max(0, i - 1)];
    const b = n[Math.min(n.length - 1, i)];
    const m = a.clone().add(b).normalize();
    const k = Math.max(0.3, m.dot(a));
    return V(p.x + (m.x * d) / k, p.y + (m.y * d) / k);
  });
}

// jalur selebar `w` mengikuti polyline, sebagai petak per ruas
function lajur(P, pts, d0, d1, mat, z) {
  const a = offsetGaris(pts, d0);
  const b = offsetGaris(pts, d1);
  for (let i = 0; i + 1 < pts.length; i++) pita(P, [a[i], a[i + 1], b[i + 1], b[i]], mat, z);
}

export function panjangGaris(pts) {
  let L = 0;
  for (let i = 0; i + 1 < pts.length; i++) L += pts[i].distanceTo(pts[i + 1]);
  return L;
}

export function buatJalur(pts, { lebar = 1.2 } = {}) {
  const P = [];
  lajur(P, pts, -lebar / 2 + 0.08, lebar / 2 - 0.08, 'hijau', Z_TANDA);
  lajur(P, pts, lebar / 2 - 0.08, lebar / 2, 'putih', Z_TANDA);
  lajur(P, pts, -lebar / 2, -lebar / 2 + 0.08, 'putih', Z_TANDA);
  return jadi(P, { jenis: 'jalur', lebar, panjang: panjangGaris(pts) }, `Jalur pejalan kaki ${fmt(lebar)} m`);
}

export function buatGang(pts, { lebar = 3.3 } = {}) {
  const P = [];
  lajur(P, pts, lebar / 2 - 0.1, lebar / 2, 'marka-kuning', Z_TANDA);
  lajur(P, pts, -lebar / 2, -lebar / 2 + 0.1, 'marka-kuning', Z_TANDA);
  return jadi(P, { jenis: 'gang', lebar, panjang: panjangGaris(pts) }, `Gang ${fmt(lebar)} m`);
}

const kotak = (p, l, t, mat, P) => {
  const z = Z_TANDA;
  pita(P, [V(0, 0), V(p, 0), V(p, t), V(0, t)], mat, z);
  pita(P, [V(0, l - t), V(p, l - t), V(p, l), V(0, l)], mat, z);
  pita(P, [V(0, t), V(t, t), V(t, l - t), V(0, l - t)], mat, z);
  pita(P, [V(p - t, t), V(p, t), V(p, l - t), V(p - t, l - t)], mat, z);
};

export function buatArea({ panjang, lebar, nama = 'Area', warna = 'biru' }) {
  const P = [];
  const t = Math.min(0.1, panjang / 6, lebar / 6);
  kotak(panjang, lebar, t, warna, P);
  return jadi(P, { jenis: 'area', panjang, lebar, namaArea: nama, luas: panjang * lebar }, `${nama} · ${fmt(panjang * lebar)} m²`);
}

// potong poligon oleh setengah bidang f(p) >= 0
function potong(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) out.push(a.clone().lerp(b, fa / (fa - fb)));
  }
  return out;
}

export function buatArsir({ panjang, lebar, jarak = 0.6, garis = 0.15, warna = 'marka-kuning' }) {
  const P = [];
  const t = Math.min(0.1, panjang / 6, lebar / 6);
  kotak(panjang, lebar, t, warna, P);
  const r = [V(t, t), V(panjang - t, t), V(panjang - t, lebar - t), V(t, lebar - t)];
  for (let c = -lebar + jarak / 2; c < panjang; c += jarak) {
    let s = potong(r, (p) => p.x - p.y - c);
    s = potong(s, (p) => c + garis - (p.x - p.y));
    if (s.length >= 3) pita(P, s, warna);
  }
  return jadi(P, { jenis: 'arsir', panjang, lebar, luas: panjang * lebar }, `Area arsir ${fmt(panjang)}×${fmt(lebar)} m`);
}

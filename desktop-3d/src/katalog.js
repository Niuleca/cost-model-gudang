// Pustaka komponen gudang. Semua ukuran meter (skala 1:1), bisa diubah per barang.
// Koordinat barang: X = panjang, Y = lebar, Z = tinggi; titik asal = tengah alas di lantai.
// Kendaraan menghadap +X; perabot & peralatan menghadap −Y. Gaya low-poly Esa (tanpa merek).
import { Vector3 } from 'three';
import { Model } from './model.js';
import { Builder, buildPerson, buildLamp } from './people.js';
import { kursiKantor, mejaLaci, laptop, komputerPC } from './bentuk.js';

export const KATEGORI = [
  'Racking', 'Material Handling', 'Kendaraan & Kontainer', 'Furnitur & Kantor', 'Bangunan & Pintu',
  'Listrik & Pencahayaan', 'IT & Keamanan', 'Pendingin & Ventilasi', 'Safety', 'Utilitas', 'Orang', 'Lainnya',
];

// ---------- bantuan bentuk ----------
const V = (x, y, z) => new Vector3(x, y, z);
const HITAM = '#24262a', ABU = '#8a9098', TUA = '#4a5058', PUTIH = '#f1f2ee', KUNING = '#f2b51d', ORANYE = '#e5641c', MERAH = '#c8362e', BIRU = '#1f5fa8', HIJAU = '#2f9e6e', KACA = '#9fc6dc', KAYU = '#c49a62', KREM = '#d8c7a6', KARTON = '#d2b48c';

function alat(B) {
  const box = (x0, y0, z0, x1, y1, z1, c) => B.box(V(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), V(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)), c);
  const tab = (a, b, r, c, n = 10) => B.limb(V(...a), V(...b), r, r, c, n, 0);
  // roda: sumbu sejajar Y
  const roda = (x, y, r, tebal = r * 0.6, c = HITAM) => {
    tab([x, y - tebal / 2, r], [x, y + tebal / 2, r], r, c, 12);
    const luar = y < 0 ? -1 : 1;
    const o = y + (luar * tebal) / 2;
    tab([x, o, r], [x, o + luar * 0.008, r], r * 0.64, '#c9ced4', 12);
    tab([x, o + luar * 0.008, r], [x, o + luar * 0.014, r], r * 0.52, ABU, 12);
    if (r > 0.25) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      tab([x + Math.cos(a) * r * 0.36, o + luar * 0.014, r + Math.sin(a) * r * 0.36], [x + Math.cos(a) * r * 0.36, o + luar * 0.02, r + Math.sin(a) * r * 0.36], r * 0.08, HITAM, 6);
    }
    tab([x, o + luar * 0.014, r], [x, o + luar * (r > 0.25 ? 0.05 : 0.018), r], r * 0.18, '#b6bcc3', 8);
  };
  return { box, tab, roda };
}

function truk(B, p, l, t, { kabin = 0.22, warnaKabin = BIRU, box = PUTIH, sumbu = 2, wing = false, tanpaBak = false } = {}) {
  const { box: k, roda } = alat(B);
  const awal = B.parts.length;
  p -= 0.07; // bumper depan ikut dalam panjang total
  const geser = () => {
    for (const part of B.parts.slice(awal)) for (const q of part.polys) for (const v of q.pts) v.x -= 0.035;
  };
  const r = Math.min(0.54, t * 0.16);
  const pk = Math.max(1.3, p * kabin);
  const xk = p / 2 - pk; // batas belakang kabin
  const alas = r * 1.6;
  const tk = Math.min(t * 0.86, 2.9);
  // sasis
  k(-p / 2 + 0.1, -l * 0.3, r, p / 2 - 0.15, l * 0.3, alas, TUA);
  // kabin: profil miring di depan
  const profil = (prof, hw, c) => B.loft([[-hw, 0.05], [-hw + 0.06, 0], [hw - 0.06, 0], [hw, 0.05]].map(([y, m]) => {
    const tx = prof.reduce((a, q) => a + q[0], 0) / prof.length;
    const tz = prof.reduce((a, q) => a + q[1], 0) / prof.length;
    return prof.map(([x, z]) => V(x - Math.sign(x - tx) * m, y, z - Math.sign(z - tz) * m));
  }), c);
  const bahu = tk * 0.6;
  profil([[xk + 0.05, alas * 0.8], [p / 2, alas * 0.8], [p / 2, bahu], [xk + 0.05, bahu]], l * 0.47, warnaKabin);
  profil([[xk + 0.05, bahu], [p / 2 - 0.01, bahu], [p / 2 - pk * 0.14, tk], [xk + 0.05, tk]], l * 0.455, warnaKabin);
  // kaca depan miring
  const kacaX = (z) => p / 2 - 0.01 - ((z - bahu) / (tk - bahu)) * (pk * 0.14 - 0.01) + 0.012;
  B.parts.push({ polys: [{ mat: KACA, pts: [V(kacaX(bahu + 0.08), -l * 0.4, bahu + 0.08), V(kacaX(bahu + 0.08), l * 0.4, bahu + 0.08), V(kacaX(tk - 0.14), l * 0.4, tk - 0.14), V(kacaX(tk - 0.14), -l * 0.4, tk - 0.14)] }] });
  for (const s of [-1, 1]) {
    const y = s * l * 0.458;
    k(xk + 0.25, y, bahu + 0.06, p / 2 - pk * 0.24, y + s * 0.006, tk - 0.16, KACA); // jendela pintu
    for (const x of [xk + 0.18, p / 2 - pk * 0.18]) k(x, s * l * 0.47, alas, x + 0.012, s * l * 0.474, bahu, TUA); // garis pintu
    k(xk + 0.3, s * l * 0.47, bahu - 0.16, xk + 0.46, s * l * 0.49, bahu - 0.11, HITAM); // gagang
    k(p / 2 - 0.12, s * l * 0.5, bahu + 0.02, p / 2 - 0.04, s * (l * 0.5 + 0.14), bahu + 0.42, HITAM); // spion
    k(p / 2 - 0.1, s * l * 0.46, bahu + 0.18, p / 2 - 0.06, s * l * 0.5, bahu + 0.23, HITAM);
    k(p / 2 + 0.001, s * l * 0.28, alas * 0.95, p / 2 + 0.02, s * l * 0.42, alas * 0.95 + 0.14, '#cfe4f5'); // lampu
  }
  k(p / 2, -l * 0.47, alas * 0.55, p / 2 + 0.06, l * 0.47, alas * 0.85, TUA); // bumper
  for (let i = 0; i < 3; i++) k(p / 2 + 0.001, -l * 0.24, alas * 1.05 + i * 0.09, p / 2 + 0.015, l * 0.24, alas * 1.05 + i * 0.09 + 0.045, HITAM); // gril
  if (tk > 2.2) profil([[xk + 0.1, tk], [p / 2 - pk * 0.3, tk], [p / 2 - pk * 0.55, Math.min(t * 0.98, tk + 0.4)], [xk + 0.1, Math.min(t * 0.98, tk + 0.4)]], l * 0.38, warnaKabin); // spoiler atap
  if (tanpaBak) {
    for (const x of [p / 2 - pk * 0.55, -p / 2 + 0.6]) for (const s of [-1, 1]) roda(x, s * (l / 2 - r * 0.45), 0.52, 0.34);
    return geser();
  }
  // bak boks
  const x1 = xk - 0.1;
  k(-p / 2, -l / 2, alas, x1, l / 2, t, box);
  if (wing) for (const s of [-1, 1]) k(-p / 2 + 0.05, s * (l / 2), t * 0.62, x1 - 0.05, s * (l / 2 + 0.012), t * 0.65, ORANYE);
  k(-p / 2 - 0.012, -0.02, alas + 0.05, -p / 2, 0.02, t - 0.05, TUA);
  // roda
  const xs = [p / 2 - pk * 0.55];
  for (let i = 0; i < sumbu - 1; i++) xs.push(-p / 2 + p * 0.18 + i * r * 2.3);
  for (const x of xs) for (const s of [-1, 1]) roda(x, s * (l / 2 - r * 0.45), r, r * 0.6);
  geser();
}

function kontainer(B, p, l, t, warna, z0 = 0) {
  const { box } = alat(B);
  box(-p / 2, -l / 2, z0, p / 2, l / 2, z0 + t, warna);
  const n = Math.floor(p / 0.6);
  for (let i = 1; i < n; i++) {
    const x = -p / 2 + (p * i) / n;
    for (const s of [-1, 1]) box(x - 0.06, s * (l / 2), z0 + 0.15, x + 0.06, s * (l / 2 + 0.015), z0 + t - 0.15, warna);
  }
  for (const y of [-l / 4, -0.08, 0.08, l / 4]) box(-p / 2 - 0.02, y - 0.015, z0 + 0.1, -p / 2, y + 0.015, z0 + t - 0.1, ABU);
}

function trailer(B, p, l, t, panjangPeti) {
  const { box, roda } = alat(B);
  const r = 0.52;
  const depan = p / 2;
  // kepala
  box(depan - 2.3, -l * 0.48, 0.85, depan, l * 0.48, 3.0, MERAH);
  box(depan, -l * 0.42, 1.9, depan + 0.012, l * 0.42, 2.75, KACA);
  box(depan - 4.2, -l * 0.28, r, depan - 0.2, l * 0.28, 1.1, TUA);
  // sasis gandeng & peti
  box(-p / 2, -l * 0.36, 1.05, depan - 2.6, l * 0.36, 1.35, TUA);
  const B2 = new Builder();
  kontainer(B2, panjangPeti, l * 0.976, Math.min(2.591, t - 1.36), BIRU, 1.36);
  const geser = -p / 2 + panjangPeti / 2 + 0.05;
  for (const part of B2.parts) {
    for (const q of part.polys) for (const v of q.pts) v.x += geser;
    B.parts.push(part);
  }
  for (const x of [depan - 1.1, depan - 3.0, depan - 4.3, -p / 2 + 1.1, -p / 2 + 2.45, -p / 2 + 3.8]) for (const s of [-1, 1]) roda(x, s * (l / 2 - 0.25), r, 0.34);
}

function meja(B, p, l, t, { warna = KREM, laci = false } = {}) {
  const { box } = alat(B);
  box(-p / 2, -l / 2, t - 0.03, p / 2, l / 2, t, warna);
  for (const x of [-p / 2 + 0.04, p / 2 - 0.08]) for (const y of [-l / 2 + 0.04, l / 2 - 0.08]) box(x, y, 0, x + 0.04, y + 0.04, t - 0.03, TUA);
  if (laci) box(p / 2 - 0.45, -l / 2 + 0.05, t - 0.5, p / 2 - 0.09, l / 2 - 0.1, t - 0.03, ABU);
}

function pintu(B, p, l, t, daun, gagang = ABU) {
  const { box } = alat(B);
  box(-p / 2, -l / 2, 0, -p / 2 + 0.06, l / 2, t, TUA);
  box(p / 2 - 0.06, -l / 2, 0, p / 2, l / 2, t, TUA);
  box(-p / 2 + 0.06, -l / 2, t - 0.06, p / 2 - 0.06, l / 2, t, TUA);
  box(-p / 2 + 0.06, -0.025, 0.005, p / 2 - 0.06, 0.025, t - 0.06, daun);
  box(p / 2 - 0.2, -0.07, t * 0.46, p / 2 - 0.12, -0.025, t * 0.49, gagang);
}

// ---------- daftar barang ----------
// d = [panjang X, lebar Y, tinggi Z]; watt & jam = perkiraan listrik; pasang = tinggi pasang dari lantai;
// rab: false = tidak dimasukkan RAB secara bawaan (biasanya sewa / bukan belanja gudang)
const item = (id, nama, kat, d, make, extra = {}) => ({ id, nama, kat, d, make, ...extra });

export const KATALOG = [
  item('rak-selective', 'Rak pallet selective', 'Racking', [2.88, 1.1, 5.3], null, { rak: true }),
  item('pelindung-rak', 'Support bar / pelindung tiang rak', 'Racking', [0.16, 0.16, 0.4], (B, p, l, t) => {
    const { box } = alat(B);
    box(-p / 2, -l / 2, 0, p / 2, -l / 2 + 0.02, t, KUNING);
    box(-p / 2, -l / 2, 0, -p / 2 + 0.02, l / 2, t, KUNING);
    box(p / 2 - 0.02, -l / 2, 0, p / 2, l / 2, t, KUNING);
  }),
  item('guard-rail', 'Guard rail / pagar pengaman', 'Racking', [2, 0.12, 0.5], (B, p, l, t) => {
    const { box } = alat(B);
    for (const x of [-p / 2, p / 2 - 0.1]) box(x, -l / 2, 0, x + 0.1, l / 2, t, KUNING);
    for (const z of [t * 0.45, t - 0.1]) box(-p / 2 + 0.1, -0.025, z, p / 2 - 0.1, 0.025, z + 0.08, KUNING);
  }),
  item('palet', 'Palet kayu 1200×1000', 'Racking', [1.2, 1, 0.15], (B, p, l, t) => {
    const { box } = alat(B);
    for (let i = 0; i < 5; i++) box(-p / 2, -l / 2 + (i * (l - 0.14)) / 4, t - 0.025, p / 2, -l / 2 + (i * (l - 0.14)) / 4 + 0.14, t, KAYU);
    for (const x of [-p / 2, -0.07, p / 2 - 0.14]) for (const y of [-l / 2, -0.07, l / 2 - 0.14]) box(x, y, 0.025, x + 0.14, y + 0.14, t - 0.025, KAYU);
    for (const y of [-l / 2, -0.07, l / 2 - 0.14]) box(-p / 2, y, 0, p / 2, y + 0.14, 0.025, KAYU);
  }),

  item('forklift-cb', 'Forklift counter balance 2,5 t', 'Material Handling', [3.6, 1.17, 2.15], (B, p, l, t) => {
    const { box, tab, roda } = alat(B);
    const xm = p / 2 - 1.15; // posisi tiang
    box(-p / 2, -l * 0.48, 0.18, -p / 2 + 0.55, l * 0.48, t * 0.62, TUA); // bobot imbang
    box(-p / 2 + 0.55, -l * 0.48, 0.3, xm - 0.1, l * 0.48, t * 0.45, KUNING);
    box(-p / 2 + 0.7, -0.22, t * 0.45, -p / 2 + 1.15, 0.22, t * 0.55, HITAM); // jok
    box(-p / 2 + 0.7, -0.22, t * 0.55, -p / 2 + 0.8, 0.22, t * 0.72, HITAM);
    tab([xm - 0.45, 0, t * 0.45], [xm - 0.62, 0, t * 0.66], 0.025, HITAM, 6);
    for (const s of [-1, 1]) {
      tab([-p / 2 + 0.6, s * l * 0.42, t * 0.45], [-p / 2 + 0.6, s * l * 0.42, t - 0.05], 0.03, HITAM, 6);
      tab([xm - 0.25, s * l * 0.42, t * 0.45], [xm - 0.45, s * l * 0.42, t - 0.05], 0.03, HITAM, 6);
      box(xm, s * l * 0.3 - 0.04, 0.08, xm + 0.1, s * l * 0.3 + 0.04, t, TUA); // tiang angkat
      box(xm + 0.1, s * 0.24 - 0.06, 0.03, p / 2, s * 0.24 + 0.06, 0.08, HITAM); // garpu
      box(xm + 0.1, s * 0.24 - 0.06, 0.08, xm + 0.15, s * 0.24 + 0.06, 1.0, HITAM);
      roda(xm - 0.2, s * (l / 2 - 0.12), 0.34, 0.24);
      roda(-p / 2 + 0.45, s * (l / 2 - 0.14), 0.24, 0.2);
    }
    box(-p / 2 + 0.55, -l * 0.45, t - 0.05, xm - 0.4, l * 0.45, t, HITAM); // atap pelindung
    box(xm + 0.1, -l * 0.4, 0.55, xm + 0.14, l * 0.4, 0.65, TUA);
    box(xm, -l * 0.34, t - 0.08, xm + 0.1, l * 0.34, t, TUA);
  }),
  item('reach-truck', 'Reach truck', 'Material Handling', [2.45, 1.27, 2.4], (B, p, l, t) => {
    const { box, roda } = alat(B);
    const xm = p / 2 - 1.15;
    box(-p / 2, -l * 0.48, 0.12, -p / 2 + 0.75, l * 0.48, t * 0.55, ORANYE);
    box(-p / 2 + 0.75, -l * 0.48, 0.12, xm - 0.15, -l * 0.18, t * 0.5, ORANYE);
    box(-p / 2 + 0.7, l * 0.05, 0.55, -p / 2 + 1.0, l * 0.4, 0.75, HITAM);
    for (const s of [-1, 1]) {
      box(xm - 0.15, s * (l / 2 - 0.14), 0.08, p / 2 - 0.1, s * (l / 2 - 0.02), 0.22, TUA); // kaki depan
      box(xm, s * l * 0.28 - 0.035, 0.12, xm + 0.1, s * l * 0.28 + 0.035, t, TUA);
      box(xm + 0.1, s * 0.22 - 0.05, 0.03, p / 2, s * 0.22 + 0.05, 0.08, HITAM);
      box(xm + 0.1, s * 0.22 - 0.05, 0.08, xm + 0.14, s * 0.22 + 0.05, 0.95, HITAM);
      roda(p / 2 - 0.2, s * (l / 2 - 0.08), 0.15, 0.1);
      box(-p / 2 + 0.1, s * l * 0.42 - 0.02, t * 0.55, -p / 2 + 0.14, s * l * 0.42 + 0.02, t - 0.05, HITAM);
      box(xm - 0.3, s * l * 0.42 - 0.02, t * 0.5, xm - 0.26, s * l * 0.42 + 0.02, t - 0.05, HITAM);
    }
    roda(-p / 2 + 0.35, 0, 0.18, 0.14);
    box(-p / 2 + 0.05, -l * 0.46, t - 0.05, xm - 0.2, l * 0.46, t, HITAM);
    box(xm, -l * 0.3, t - 0.08, xm + 0.1, l * 0.3, t, TUA);
  }),
  item('pallet-mover', 'Pallet mover elektrik', 'Material Handling', [1.75, 0.72, 1.35], (B, p, l, t) => {
    const { box, tab, roda } = alat(B);
    const x0 = -p / 2 + 0.55;
    box(-p / 2 + 0.2, -l / 2, 0.08, x0, l / 2, 0.75, ORANYE);
    for (const s of [-1, 1]) box(x0, s * (l / 2 - 0.17), 0.06, p / 2, s * (l / 2), 0.09, TUA);
    tab([-p / 2 + 0.3, 0, 0.72], [-p / 2 + 0.06, 0, t], 0.035, HITAM, 6);
    box(-p / 2, -0.2, t - 0.08, -p / 2 + 0.12, 0.2, t, HITAM);
    roda(-p / 2 + 0.38, 0, 0.13, 0.1);
    for (const s of [-1, 1]) roda(p / 2 - 0.15, s * (l / 2 - 0.085), 0.042, 0.08);
  }, { watt: 500, jam: 6 }),
  item('hand-pallet', 'Hand pallet (handlift) 2,5 t', 'Material Handling', [1.55, 0.55, 1.2], (B, p, l, t) => {
    const { box, tab, roda } = alat(B);
    const x0 = -p / 2 + 0.4;
    for (const s of [-1, 1]) box(x0, s * (l / 2 - 0.16), 0.05, p / 2, s * (l / 2), 0.085, MERAH);
    box(x0 - 0.1, -l / 2, 0.05, x0 + 0.04, l / 2, 0.3, MERAH);
    tab([x0 - 0.08, 0, 0.25], [-p / 2 + 0.05, 0, t - 0.04], 0.025, MERAH, 6);
    tab([-p / 2 + 0.05, -0.17, t - 0.02], [-p / 2 + 0.05, 0.17, t - 0.02], 0.02, HITAM, 6);
    roda(x0 - 0.1, 0, 0.09, 0.18);
    for (const s of [-1, 1]) roda(p / 2 - 0.12, s * (l / 2 - 0.08), 0.04, 0.09);
  }),
  item('charger-forklift', 'Charger baterai forklift', 'Material Handling', [0.6, 0.45, 1.2], (B, p, l, t) => {
    const { box, tab } = alat(B);
    box(-p / 2, -l / 2, 0.08, p / 2, l / 2, t, ABU);
    box(-p / 2 + 0.06, -l / 2 - 0.008, t * 0.72, p / 2 - 0.06, -l / 2, t * 0.88, HITAM);
    box(-0.12, -l / 2 - 0.015, t * 0.6, -0.08, -l / 2 - 0.008, t * 0.64, HIJAU);
    for (let i = 0; i < 4; i++) box(-p / 2 + 0.08, -l / 2 - 0.006, 0.2 + i * 0.07, p / 2 - 0.08, -l / 2, 0.23 + i * 0.07, TUA);
    for (const x of [-p / 2, p / 2 - 0.08]) box(x, -l / 2, 0, x + 0.08, l / 2, 0.08, HITAM);
    tab([p / 2 - 0.05, -l / 2, 0.5], [p / 2 + 0.02, -l / 2 - 0.2, 0.05], 0.02, ORANYE, 6);
  }, { watt: 8000, jam: 6 }),
  item('trolley', 'Trolley barang', 'Material Handling', [0.9, 0.6, 0.9], (B, p, l, t) => {
    const { box, roda } = alat(B);
    box(-p / 2, -l / 2, 0.18, p / 2, l / 2, 0.22, BIRU);
    for (const s of [-1, 1]) box(-p / 2, s * (l / 2 - 0.04), 0.22, -p / 2 + 0.03, s * (l / 2), t, TUA);
    box(-p / 2, -l / 2, t - 0.03, -p / 2 + 0.03, l / 2, t, TUA);
    for (const x of [-p / 2 + 0.12, p / 2 - 0.12]) for (const s of [-1, 1]) roda(x, s * (l / 2 - 0.08), 0.08, 0.05);
  }),
  item('conveyor', 'Roller conveyor 3 m', 'Material Handling', [3, 0.6, 0.75], (B, p, l, t) => {
    const { box, tab } = alat(B);
    for (const s of [-1, 1]) box(-p / 2, s * (l / 2 - 0.04), t - 0.12, p / 2, s * (l / 2), t, ABU);
    for (let x = -p / 2 + 0.08; x < p / 2 - 0.05; x += 0.15) tab([x, -l / 2 + 0.04, t - 0.05], [x, l / 2 - 0.04, t - 0.05], 0.025, TUA, 8);
    for (const x of [-p / 2 + 0.1, 0, p / 2 - 0.14]) for (const s of [-1, 1]) box(x, s * (l / 2 - 0.04), 0, x + 0.04, s * (l / 2), t - 0.12, TUA);
  }, { watt: 750, jam: 8 }),
  item('timbangan', 'Timbangan lantai 1,5×1,5 m', 'Material Handling', [1.5, 1.5, 0.1], (B, p, l, t) => {
    const { box, tab } = alat(B);
    box(-p / 2, -l / 2, 0, p / 2, l / 2, t, ABU);
    tab([p / 2 - 0.05, l / 2 - 0.05, 0.1], [p / 2 - 0.05, l / 2 - 0.05, 1.1], 0.03, TUA, 6);
    box(p / 2 - 0.2, l / 2 - 0.09, 1.05, p / 2, l / 2 - 0.03, 1.2, HITAM);
  }, { watt: 20, jam: 8 }),
  item('dock-leveler', 'Dock leveler', 'Material Handling', [2.5, 2, 0.12], (B, p, l, t) => {
    const { box } = alat(B);
    box(-p / 2, -l / 2, 0, p / 2 - 0.35, l / 2, t, ABU);
    box(p / 2 - 0.35, -l / 2 + 0.05, 0, p / 2, l / 2 - 0.05, t * 0.5, TUA);
    for (const s of [-1, 1]) box(-p / 2, s * (l / 2 - 0.08), t, p / 2 - 0.35, s * (l / 2), t + 0.004, KUNING);
  }, { watt: 1500, jam: 1 }),

  item('trailer-datar', 'Truk trailer bak datar (flatbed)', 'Kendaraan & Kontainer', [16.5, 2.75, 3.15], (B) => {
    const p = 16.5, l = 2.5;
    const { box, roda } = alat(B);
    const depan = p / 2;
    const B2 = new Builder();
    truk(B2, 4.2, l * 0.98, 3.2, { kabin: 0.55, warnaKabin: PUTIH, tanpaBak: true });
    for (const part of B2.parts) {
      for (const q of part.polys) for (const v of q.pts) v.x += depan - 2.1;
      B.parts.push(part);
    }
    box(depan - 5.2, -l * 0.2, 0.75, depan - 2.2, l * 0.2, 1.05, HITAM);
    box(-p / 2, -l / 2, 1.3, depan - 2.6, l / 2, 1.38, '#6d6352');
    for (const s of [-1, 1]) box(-p / 2, s * (l / 2 - 0.08), 1.2, depan - 2.6, s * (l / 2 + 0.01), 1.42, KUNING);
    box(-p / 2, -l * 0.22, 0.95, depan - 2.6, l * 0.22, 1.2, HITAM);
    box(depan - 2.68, -l / 2, 1.38, depan - 2.6, l / 2, 2.5, KUNING);
    for (const s of [-1, 1]) {
      for (const x of [-p / 2 + 1.1, -p / 2 + 2.45, -p / 2 + 3.8]) roda(x, s * (l / 2 - 0.24), 0.52, 0.34);
      box(depan - 6.6, s * 0.75, 0.15, depan - 6.45, s * 0.95, 1.2, ABU);
    }
  }, { rab: false }),
  item('mobil', 'Mobil penumpang (MPV)', 'Kendaraan & Kontainer', [4.4, 1.73, 1.7], (B, p, l, t) => {
    const { box, roda } = alat(B);
    box(-p / 2, -l / 2, 0.3, p / 2, l / 2, t * 0.58, ABU);
    box(-p / 2 + 0.1, -l * 0.46, t * 0.58, p / 2 - 1.3, l * 0.46, t - 0.06, KACA);
    box(-p / 2 + 0.15, -l * 0.44, t - 0.06, p / 2 - 1.45, l * 0.44, t, ABU);
    for (const x of [p / 2 - 0.8, -p / 2 + 0.75]) for (const s of [-1, 1]) roda(x, s * (l / 2 - 0.08), 0.32, 0.2);
  }, { rab: false }),
  item('motor', 'Sepeda motor', 'Kendaraan & Kontainer', [1.95, 0.7, 1.1], (B, p, l, t) => {
    const { box, tab, roda } = alat(B);
    roda(p / 2 - 0.29, 0, 0.29, 0.09);
    roda(-p / 2 + 0.29, 0, 0.29, 0.11);
    box(-0.55, -0.16, 0.35, 0.3, 0.16, 0.65, MERAH);
    box(-0.65, -0.14, 0.65, 0.1, 0.14, 0.77, HITAM);
    tab([p / 2 - 0.29, 0, 0.29], [p / 2 - 0.5, 0, t - 0.05], 0.035, TUA, 6);
    tab([p / 2 - 0.5, -l / 2, t - 0.04], [p / 2 - 0.5, l / 2, t - 0.04], 0.02, HITAM, 6);
    box(p / 2 - 0.55, -0.14, 0.6, p / 2 - 0.4, 0.14, t - 0.08, MERAH);
  }, { rab: false }),
  item('blindvan', 'Blindvan', 'Kendaraan & Kontainer', [4.2, 1.66, 1.9], (B, p, l, t) => {
    const { box, roda } = alat(B);
    box(-p / 2, -l / 2, 0.3, p / 2 - 0.55, l / 2, t, PUTIH);
    box(p / 2 - 0.55, -l / 2, 0.3, p / 2, l / 2, t * 0.58, PUTIH);
    box(p / 2 - 0.55, -l * 0.45, t * 0.58, p / 2 - 0.35, l * 0.45, t * 0.9, KACA);
    for (const x of [p / 2 - 0.65, -p / 2 + 0.7]) for (const s of [-1, 1]) roda(x, s * (l / 2 - 0.08), 0.3, 0.18);
  }, { rab: false }),
  item('l300', 'Pickup boks L300', 'Kendaraan & Kontainer', [4.2, 1.7, 2.35], (B, p, l, t) => truk(B, p, l, t, { kabin: 0.33, warnaKabin: TUA }), { rab: false }),
  item('cde', 'Truk CDE boks', 'Kendaraan & Kontainer', [4.8, 1.85, 2.5], (B, p, l, t) => truk(B, p, l, t, { kabin: 0.3, warnaKabin: KUNING }), { rab: false }),
  item('cdd', 'Truk CDD boks', 'Kendaraan & Kontainer', [6.9, 2.1, 3], (B, p, l, t) => truk(B, p, l, t, { kabin: 0.24, warnaKabin: KUNING }), { rab: false }),
  item('fuso', 'Truk Fuso boks', 'Kendaraan & Kontainer', [8.5, 2.45, 3.5], (B, p, l, t) => truk(B, p, l, t, { kabin: 0.23, warnaKabin: ORANYE }), { rab: false }),
  item('tronton', 'Truk Tronton boks', 'Kendaraan & Kontainer', [11.5, 2.5, 3.9], (B, p, l, t) => truk(B, p, l, t, { kabin: 0.19, warnaKabin: HIJAU, sumbu: 3 }), { rab: false }),
  item('wingbox', 'Truk Wingbox', 'Kendaraan & Kontainer', [12, 2.5, 4], (B, p, l, t) => truk(B, p, l, t, { kabin: 0.19, warnaKabin: BIRU, sumbu: 3, wing: true }), { rab: false }),
  item('kontainer-20', 'Kontainer 20 ft (ISO)', 'Kendaraan & Kontainer', [6.058, 2.438, 2.591], (B, p, l, t) => kontainer(B, p, l, t, MERAH), { rab: false }),
  item('kontainer-40', 'Kontainer 40 ft (ISO)', 'Kendaraan & Kontainer', [12.192, 2.438, 2.591], (B, p, l, t) => kontainer(B, p, l, t, BIRU), { rab: false }),
  item('trailer-20', 'Truk trailer + kontainer 20 ft', 'Kendaraan & Kontainer', [11, 2.5, 3.95], (B, p, l, t) => trailer(B, p, l, t, 6.058), { rab: false }),
  item('trailer-40', 'Truk trailer + kontainer 40 ft', 'Kendaraan & Kontainer', [16.2, 2.5, 3.95], (B, p, l, t) => trailer(B, p, l, t, 12.192), { rab: false }),

  item('meja-kerja', 'Meja kerja berlaci', 'Furnitur & Kantor', [1.2, 0.6, 0.75], (B, p, l, t) => mejaLaci(B, p, l, t)),
  item('meja-manajer', 'Meja manajer 2 sisi laci', 'Furnitur & Kantor', [1.8, 0.7, 0.75], (B, p, l, t) => mejaLaci(B, p, l, t)),
  item('kursi-kerja', 'Kursi kerja', 'Furnitur & Kantor', [0.6, 0.6, 0.95], (B, p, l, t) => kursiKantor(B, 0, 0, t * 0.5, t)),
  item('workstation', 'Workstation: meja + kursi + PC', 'Furnitur & Kantor', [1.2, 1.2, 1.18], (B, p, l, t) => {
    mejaLaci(B, p, 0.6, 0.75, { y: 0.3 });
    komputerPC(B, -0.08, 0.32, 0.75, { cpu: p >= 1.1 });
    kursiKantor(B, -0.1, -0.3, 0.47, 0.95, -1);
  }, { watt: 180, jam: 10 }),
  item('meja-meeting', 'Meja meeting + 8 kursi', 'Furnitur & Kantor', [3, 2.3, 0.95], (B, p, l, t) => {
    meja(B, p * 0.85, l * 0.5, Math.min(0.75, t));
    for (const x of [-p * 0.28, 0, p * 0.28]) for (const s of [-1, 1]) kursiKantor(B, x, s * (l / 2 - 0.29), 0.47, t, s);
    for (const s of [-1, 1]) {
      const B2 = new Builder();
      kursiKantor(B2, 0, 0, 0.47, t, 1);
      // diputar 90° ke ujung meja
      for (const part of B2.parts) {
        for (const q of part.polys) for (const v of q.pts) v.set(s * (p / 2 - 0.29) + v.y * s, -v.x * s, v.z);
        B.parts.push(part);
      }
    }
  }),
  item('meja-packing', 'Meja packing', 'Furnitur & Kantor', [2, 0.9, 1.6], (B, p, l, t) => {
    const { box, tab } = alat(B);
    meja(B, p, l, 0.9, { warna: KAYU });
    box(-p / 2 + 0.05, -l / 2 + 0.1, 0.3, p / 2 - 0.05, l / 2 - 0.1, 0.33, ABU);
    for (const x of [-p / 2 + 0.04, p / 2 - 0.08]) box(x, l / 2 - 0.08, 0.9, x + 0.04, l / 2 - 0.04, t, TUA);
    box(-p / 2 + 0.04, l / 2 - 0.3, t - 0.03, p / 2 - 0.04, l / 2 - 0.02, t, ABU);
    tab([-p / 2 + 0.2, l / 2 - 0.06, 1.3], [p / 2 - 0.2, l / 2 - 0.06, 1.3], 0.09, KARTON, 10);
    box(-0.35, -0.2, 0.9, 0.05, 0.15, 1.15, KARTON);
  }),
  item('lemari-arsip', 'Lemari arsip', 'Furnitur & Kantor', [0.9, 0.45, 1.85], (B, p, l, t) => {
    const { box } = alat(B);
    box(-p / 2, -l / 2, 0, p / 2, l / 2, t, ABU);
    box(-0.004, -l / 2 - 0.004, 0.05, 0.004, -l / 2, t - 0.05, TUA);
    for (const x of [-0.06, 0.04]) box(x, -l / 2 - 0.02, t * 0.5, x + 0.02, -l / 2, t * 0.6, HITAM);
  }),
  item('loker', 'Loker karyawan 12 pintu', 'Furnitur & Kantor', [0.9, 0.45, 1.8], (B, p, l, t) => {
    const { box } = alat(B);
    box(-p / 2, -l / 2, 0.08, p / 2, l / 2, t, ABU);
    box(-p / 2 + 0.03, -l / 2 + 0.03, 0, p / 2 - 0.03, l / 2 - 0.03, 0.08, TUA);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) box(-p / 2 + (i * p) / 3 + 0.02, -l / 2 - 0.006, 0.1 + (j * (t - 0.12)) / 4, -p / 2 + ((i + 1) * p) / 3 - 0.02, -l / 2, 0.08 + ((j + 1) * (t - 0.12)) / 4, BIRU);
  }),
  item('whiteboard', 'Papan informasi / whiteboard', 'Furnitur & Kantor', [1.8, 0.5, 1.8], (B, p, l, t) => {
    const { box } = alat(B);
    box(-p / 2, -0.02, 0.8, p / 2, 0.02, t, ABU);
    box(-p / 2 + 0.04, -0.028, 0.84, p / 2 - 0.04, -0.02, t - 0.04, PUTIH);
    for (const x of [-p / 2, p / 2 - 0.04]) {
      box(x, -0.02, 0, x + 0.04, 0.02, 0.8, TUA);
      box(x, -l / 2, 0, x + 0.04, l / 2, 0.04, TUA);
    }
  }),

  item('gate-gudang', 'Gate gudang (rolling door)', 'Bangunan & Pintu', [4, 0.3, 4.5], (B, p, l, t) => {
    const { box } = alat(B);
    for (const s of [-1, 1]) box(s * (p / 2), -l / 4, 0, s * (p / 2 - 0.12), l / 4, t - 0.4, TUA);
    box(-p / 2, -l / 2, t - 0.4, p / 2, l / 2, t, TUA);
    for (let z = 0.01; z < t - 0.45; z += 0.15) box(-p / 2 + 0.12, -0.02, z, p / 2 - 0.12, 0.02, Math.min(z + 0.14, t - 0.4), ABU);
  }, { watt: 750, jam: 1 }),
  item('pintu-darurat', 'Pintu darurat (emergency exit)', 'Bangunan & Pintu', [1.1, 0.15, 2.2], (B, p, l, t) => {
    const { box } = alat(B);
    pintu(B, p, l, t, HIJAU);
    box(-p / 2 + 0.15, -0.07, t * 0.46, p / 2 - 0.15, -0.04, t * 0.5, MERAH);
    box(-0.22, -0.035, t * 0.75, 0.22, -0.025, t * 0.83, PUTIH);
  }),
  item('pintu', 'Pintu', 'Bangunan & Pintu', [0.95, 0.15, 2.15], (B, p, l, t) => pintu(B, p, l, t, KAYU)),
  item('jendela', 'Jendela', 'Bangunan & Pintu', [1.2, 0.15, 1.2], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    for (const x of [-p / 2, -0.025, p / 2 - 0.05]) box(x, -l / 2, z, x + 0.05, l / 2, z + t, TUA);
    for (const zz of [z, z + t - 0.05]) box(-p / 2 + 0.05, -l / 2, zz, p / 2 - 0.05, l / 2, zz + 0.05, TUA);
    box(-p / 2 + 0.05, -0.008, z + 0.05, p / 2 - 0.05, 0.008, z + t - 0.05, KACA);
  }, { pasang: 1 }),

  item('panel-box', 'Panel box listrik', 'Listrik & Pencahayaan', [0.8, 0.35, 1.2], (B, p, l, t) => {
    const { box, tab } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2, z + t, KREM);
    box(-p / 2 + 0.04, -l / 2 - 0.006, z + 0.04, p / 2 - 0.04, -l / 2, z + t - 0.04, ABU);
    for (const [i, c] of [MERAH, KUNING, HIJAU].entries()) box(-0.1 + i * 0.08, -l / 2 - 0.02, z + t - 0.16, -0.06 + i * 0.08, -l / 2 - 0.006, z + t - 0.12, c);
    box(p / 2 - 0.12, -l / 2 - 0.025, z + t * 0.45, p / 2 - 0.08, -l / 2 - 0.006, z + t * 0.55, HITAM);
    tab([0, 0, z + t], [0, 0, z + t + 0.4], 0.03, ABU, 8);
  }, { pasang: 0.8 }),
  item('lampu-highbay', 'Lampu high-bay gudang', 'Listrik & Pencahayaan', [0.46, 0.46, 0.62], null, { lampu: 'highbay', pasang: 9, watt: 150, jam: 10 }),
  item('lampu-panel', 'Lampu panel 60×60 (kantor)', 'Listrik & Pencahayaan', [0.6, 0.6, 0.04], null, { lampu: 'panel', pasang: 3, watt: 36, jam: 10 }),
  item('lampu-tl', 'Lampu batten 120 cm', 'Listrik & Pencahayaan', [1.24, 0.09, 0.07], null, { lampu: 'tabung', pasang: 4, watt: 36, jam: 10 }),
  item('stop-kontak', 'Stop kontak industri', 'Listrik & Pencahayaan', [0.14, 0.1, 0.2], (B, p, l, t) => {
    const { box, tab } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2, z + t, BIRU);
    tab([0, -l / 2, z + t / 2], [0, -l / 2 - 0.03, z + t / 2], 0.045, TUA, 10);
  }, { pasang: 1.2 }),

  item('cctv', 'CCTV bullet', 'IT & Keamanan', [0.14, 0.3, 0.16], (B, p, l, t) => {
    const { box, tab } = alat(B);
    const z = B.pasang;
    box(-p / 2, l / 2 - 0.02, z, p / 2, l / 2, z + t, PUTIH);
    box(-0.015, 0, z + t * 0.6, 0.015, l / 2 - 0.02, z + t * 0.75, ABU);
    tab([0, 0.06, z + 0.055], [0, -l / 2, z + 0.035], 0.05, PUTIH, 12);
    tab([0, -l / 2, z + 0.035], [0, -l / 2 - 0.008, z + 0.033], 0.032, HITAM, 12);
  }, { pasang: 4, watt: 12, jam: 24 }),
  item('cctv-dome', 'CCTV dome', 'IT & Keamanan', [0.14, 0.14, 0.11], (B, p, l, t) => {
    const z = B.pasang;
    B.loft([B.ring(V(0, 0, z + t), V(0, 0, 1), p / 2, l / 2, 14), B.ring(V(0, 0, z + t * 0.6), V(0, 0, 1), p / 2, l / 2, 14)], PUTIH);
    B.blob(V(0, 0, z + t * 0.6), p * 0.34, l * 0.34, t * 0.6, HITAM, [-85, -55, -25, 0], 12);
  }, { pasang: 3.5, watt: 10, jam: 24 }),
  item('nvr', 'NVR / DVR + rak server kecil', 'IT & Keamanan', [0.6, 0.6, 1], (B, p, l, t) => {
    const { box } = alat(B);
    box(-p / 2, -l / 2, 0, p / 2, l / 2, t, HITAM);
    for (let i = 0; i < 5; i++) box(-p / 2 + 0.05, -l / 2 - 0.006, 0.15 + i * 0.15, p / 2 - 0.05, -l / 2, 0.24 + i * 0.15, TUA);
  }, { watt: 250, jam: 24 }),
  item('wifi', 'WiFi access point', 'IT & Keamanan', [0.22, 0.22, 0.05], (B, p, l, t) => {
    const z = B.pasang;
    B.loft([B.ring(V(0, 0, z + t), V(0, 0, 1), p / 2, l / 2, 16), B.ring(V(0, 0, z), V(0, 0, 1), p * 0.42, l * 0.42, 16)], PUTIH);
    alat(B).box(-0.03, -0.006, z - 0.003, 0.03, 0.006, z, BIRU);
  }, { pasang: 5, watt: 20, jam: 24 }),
  item('komputer', 'Monitor PC + CPU + keyboard', 'IT & Keamanan', [0.8, 0.38, 0.43], (B) => komputerPC(B, -0.11, 0, B.pasang), { pasang: 0.75, watt: 150, jam: 10 }),
  item('monitor', 'Monitor PC', 'IT & Keamanan', [0.56, 0.36, 0.43], (B) => komputerPC(B, 0, -0.02, B.pasang, { cpu: false }), { pasang: 0.75, watt: 30, jam: 10 }),
  item('laptop', 'Laptop', 'IT & Keamanan', [0.34, 0.31, 0.24], (B) => laptop(B, 0, -0.03, B.pasang), { pasang: 0.75, watt: 65, jam: 9 }),
  item('tv', 'TV dinding 55 inci', 'IT & Keamanan', [1.24, 0.07, 0.72], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2 - 0.03, z + t, '#15171b');
    box(-p / 2 + 0.015, -l / 2 - 0.003, z + 0.02, p / 2 - 0.015, -l / 2, z + t - 0.015, '#2d5a86');
    box(-0.2, l / 2 - 0.03, z + t * 0.3, 0.2, l / 2, z + t * 0.7, '#3a3f47');
    box(p / 2 - 0.08, -l / 2 - 0.004, z + 0.006, p / 2 - 0.05, -l / 2, z + 0.014, '#c8362e');
  }, { pasang: 1.5, watt: 120, jam: 10 }),
  item('server', 'Rak server 42U', 'IT & Keamanan', [0.6, 1, 2], (B, p, l, t) => {
    const { box } = alat(B);
    box(-p / 2, -l / 2, 0.05, -p / 2 + 0.04, l / 2, t, '#1b1d22');
    box(p / 2 - 0.04, -l / 2, 0.05, p / 2, l / 2, t, '#1b1d22');
    box(-p / 2 + 0.04, l / 2 - 0.03, 0.05, p / 2 - 0.04, l / 2, t, '#2b2f36');
    box(-p / 2, -l / 2, t - 0.05, p / 2, l / 2, t, '#1b1d22');
    box(-p / 2, -l / 2, 0.05, p / 2, l / 2, 0.11, '#1b1d22');
    for (const x of [-p / 2 + 0.05, p / 2 - 0.11]) for (const y of [-l / 2 + 0.05, l / 2 - 0.11]) box(x, y, 0, x + 0.06, y + 0.06, 0.05, '#111111');
    const n = Math.max(3, Math.floor((t - 0.3) / 0.14));
    for (let i = 0; i < n; i++) {
      const z = 0.16 + i * ((t - 0.3) / n);
      box(-p / 2 + 0.05, -l / 2 + 0.05, z, p / 2 - 0.05, l / 2 - 0.1, z + 0.09, i % 3 === 2 ? '#3a3f47' : '#c3c7ce');
      for (let j = 0; j < 4; j++) box(-p / 2 + 0.09 + j * 0.035, -l / 2 + 0.045, z + 0.035, -p / 2 + 0.105 + j * 0.035, -l / 2 + 0.05, z + 0.05, j === 3 ? '#f2b51d' : '#35c46a');
      box(0.02, -l / 2 + 0.047, z + 0.03, p / 2 - 0.09, -l / 2 + 0.05, z + 0.06, '#1b1d22');
    }
  }, { watt: 1500, jam: 24 }),
  item('printer-label', 'Printer label barcode', 'IT & Keamanan', [0.27, 0.33, 0.25], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2, z + t * 0.8, TUA);
    box(-p / 2 + 0.02, -l / 2 + 0.08, z + t * 0.8, p / 2 - 0.02, l / 2 - 0.02, z + t, HITAM);
    box(-0.05, -l / 2 - 0.04, z + 0.09, 0.05, -l / 2, z + 0.092, PUTIH);
  }, { pasang: 0.75, watt: 80, jam: 8 }),
  item('rf-scanner', 'RF scanner / handheld', 'IT & Keamanan', [0.08, 0.18, 0.16], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z + t * 0.6, p / 2, l / 2, z + t, HITAM);
    box(-0.02, 0.01, z, 0.02, 0.05, z + t * 0.6, TUA);
    box(-p * 0.35, -l * 0.3, z + t, p * 0.35, l * 0.2, z + t + 0.004, KACA);
  }, { pasang: 0.75, watt: 10, jam: 8 }),
  item('proyektor', 'Proyektor (gantung)', 'IT & Keamanan', [0.35, 0.28, 0.13], (B, p, l, t) => {
    const { box, tab } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2, z + t, PUTIH);
    tab([p * 0.2, -l / 2, z + t / 2], [p * 0.2, -l / 2 - 0.03, z + t / 2], 0.045, HITAM, 12);
    tab([0, 0, z + t], [0, 0, z + t + 0.3], 0.02, ABU, 6);
  }, { pasang: 2.5, watt: 300, jam: 3 }),
  item('layar-proyektor', 'Layar proyektor', 'IT & Keamanan', [2.4, 0.1, 1.5], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z + t - 0.08, p / 2, l / 2, z + t, TUA);
    box(-p / 2 + 0.05, -0.005, z, p / 2 - 0.05, 0.005, z + t - 0.08, PUTIH);
  }, { pasang: 1 }),

  item('fan-dinding', 'Kipas dinding industri', 'Pendingin & Ventilasi', [0.65, 0.3, 0.65], (B, p, l, t) => {
    const { box, tab } = alat(B);
    const z = B.pasang;
    const c = z + t / 2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, b = ((i + 1) / 16) * Math.PI * 2;
      tab([Math.cos(a) * p * 0.47, -l / 2, c + Math.sin(a) * t * 0.47], [Math.cos(b) * p * 0.47, -l / 2, c + Math.sin(b) * t * 0.47], 0.012, TUA, 5);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      tab([0, -l / 2 + 0.03, c], [Math.cos(a) * p * 0.38, -l / 2 + 0.03, c + Math.sin(a) * t * 0.38], 0.04, ABU, 6);
    }
    tab([0, -l / 2 + 0.02, c], [0, l / 2 - 0.05, c], 0.08, HITAM, 10);
    box(-0.08, l / 2 - 0.05, c - 0.12, 0.08, l / 2, c + 0.12, HITAM);
  }, { pasang: 3, watt: 200, jam: 10 }),
  item('fan-berdiri', 'Kipas berdiri industri', 'Pendingin & Ventilasi', [0.65, 0.65, 1.6], (B, p, l, t) => {
    const { tab } = alat(B);
    const c = t - p / 2;
    B.loft([B.ring(V(0, 0, 0), V(0, 0, 1), p * 0.4, l * 0.4, 14), B.ring(V(0, 0, 0.05), V(0, 0, 1), p * 0.4, l * 0.4, 14)], HITAM);
    tab([0, 0.08, 0.05], [0, 0.08, c], 0.035, ABU, 8);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, b = ((i + 1) / 16) * Math.PI * 2;
      tab([Math.cos(a) * p * 0.48, -0.08, c + Math.sin(a) * p * 0.48], [Math.cos(b) * p * 0.48, -0.08, c + Math.sin(b) * p * 0.48], 0.012, TUA, 5);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      tab([0, -0.05, c], [Math.cos(a) * p * 0.4, -0.05, c + Math.sin(a) * p * 0.4], 0.04, ABU, 6);
    }
    tab([0, -0.07, c], [0, 0.14, c], 0.08, HITAM, 10);
  }, { watt: 220, jam: 10 }),
  item('ac-indoor', 'AC split indoor (2 PK)', 'Pendingin & Ventilasi', [1.05, 0.23, 0.33], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z + 0.05, p / 2, l / 2, z + t, PUTIH);
    box(-p / 2 + 0.02, -l / 2 + 0.04, z, p / 2 - 0.02, l / 2, z + 0.05, PUTIH);
    box(-p / 2 + 0.08, -l / 2 - 0.003, z + 0.07, p / 2 - 0.08, -l / 2, z + 0.1, TUA);
  }, { pasang: 2.5, watt: 1500, jam: 10 }),
  item('ac-outdoor', 'AC split outdoor', 'Pendingin & Ventilasi', [0.85, 0.32, 0.65], (B, p, l, t) => {
    const { box, tab } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2, z + t, KREM);
    tab([-p * 0.14, -l / 2, z + t / 2], [-p * 0.14, -l / 2 - 0.012, z + t / 2], t * 0.4, TUA, 18);
    tab([-p * 0.14, -l / 2 - 0.012, z + t / 2], [-p * 0.14, -l / 2 - 0.018, z + t / 2], t * 0.09, HITAM, 8);
  }, { pasang: 0.2 }),
  item('ac-standing', 'AC standing (5 PK)', 'Pendingin & Ventilasi', [0.55, 0.38, 1.85], (B, p, l, t) => {
    const { box } = alat(B);
    box(-p / 2, -l / 2, 0, p / 2, l / 2, t, PUTIH);
    for (let i = 0; i < 6; i++) box(-p / 2 + 0.06, -l / 2 - 0.006, t * 0.66 + i * 0.07, p / 2 - 0.06, -l / 2, t * 0.66 + i * 0.07 + 0.03, TUA);
    box(-0.08, -l / 2 - 0.004, t * 0.52, 0.08, -l / 2, t * 0.58, HITAM);
  }, { watt: 4500, jam: 10 }),
  item('turbine', 'Turbine ventilator atap', 'Pendingin & Ventilasi', [0.6, 0.6, 0.55], (B, p, l, t) => {
    const z = B.pasang;
    const Z = V(0, 0, 1);
    B.loft([B.ring(V(0, 0, z), Z, p * 0.3, l * 0.3, 12), B.ring(V(0, 0, z + t * 0.3), Z, p * 0.3, l * 0.3, 12)], ABU);
    B.blob(V(0, 0, z + t * 0.62), p / 2, l / 2, t * 0.38, ABU, [-60, -20, 20, 60], 16);
  }, { pasang: 10 }),

  item('apar', 'APAR 6 kg', 'Safety', [0.2, 0.2, 0.55], (B, p, l, t) => {
    const { box, tab } = alat(B);
    const z = B.pasang;
    tab([0, 0, z], [0, 0, z + t * 0.82], p * 0.42, MERAH, 14);
    tab([0, 0, z + t * 0.82], [0, 0, z + t * 0.92], p * 0.15, TUA, 8);
    box(-p * 0.35, -0.015, z + t * 0.92, p * 0.25, 0.015, z + t, HITAM);
    tab([p * 0.2, 0, z + t * 0.9], [p * 0.46, 0, z + t * 0.4], 0.014, HITAM, 6);
    box(-p * 0.25, -p * 0.43, z + t * 0.35, p * 0.25, -p * 0.4, z + t * 0.6, PUTIH);
  }, { pasang: 0.9 }),
  item('hydrant', 'Box hydrant', 'Safety', [0.66, 0.2, 0.95], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2, z + t, MERAH);
    box(-p / 2 + 0.07, -l / 2 - 0.004, z + 0.15, p / 2 - 0.07, -l / 2, z + t - 0.25, KACA);
    box(-0.2, -l / 2 - 0.004, z + t - 0.18, 0.2, -l / 2, z + t - 0.08, PUTIH);
  }, { pasang: 0.5 }),
  item('rambu-exit', 'Rambu EXIT', 'Safety', [0.4, 0.05, 0.2], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2, z + t, HIJAU);
    box(-p * 0.35, -l / 2 - 0.003, z + t * 0.3, p * 0.35, -l / 2, z + t * 0.7, PUTIH);
  }, { pasang: 2.4, watt: 5, jam: 24 }),
  item('p3k', 'Kotak P3K', 'Safety', [0.4, 0.15, 0.3], (B, p, l, t) => {
    const { box } = alat(B);
    const z = B.pasang;
    box(-p / 2, -l / 2, z, p / 2, l / 2, z + t, PUTIH);
    box(-0.025, -l / 2 - 0.004, z + 0.06, 0.025, -l / 2, z + t - 0.06, HIJAU);
    box(-0.09, -l / 2 - 0.004, z + t / 2 - 0.025, 0.09, -l / 2, z + t / 2 + 0.025, HIJAU);
  }, { pasang: 1.3 }),
  item('smoke', 'Smoke detector', 'Safety', [0.12, 0.12, 0.05], (B, p, l, t) => {
    const z = B.pasang;
    B.loft([B.ring(V(0, 0, z + t), V(0, 0, 1), p / 2, l / 2, 14), B.ring(V(0, 0, z), V(0, 0, 1), p * 0.3, l * 0.3, 14)], PUTIH);
  }, { pasang: 8 }),

  item('tempat-sampah', 'Tempat sampah industri 660 L', 'Utilitas', [1.26, 0.78, 1.2], (B, p, l, t) => {
    const { box, roda } = alat(B);
    box(-p / 2 + 0.05, -l / 2 + 0.03, 0.2, p / 2 - 0.05, l / 2 - 0.03, t - 0.08, HIJAU);
    box(-p / 2, -l / 2, t - 0.08, p / 2, l / 2, t, TUA);
    for (const x of [-p / 2 + 0.15, p / 2 - 0.15]) for (const s of [-1, 1]) roda(x, s * (l / 2 - 0.1), 0.1, 0.05);
  }),
  item('galon', 'Galon air 19 L', 'Utilitas', [0.27, 0.27, 0.49], (B, p, l, t) => {
    const Z = V(0, 0, 1);
    B.loft([B.ring(V(0, 0, 0), Z, p / 2, l / 2, 14), B.ring(V(0, 0, t * 0.74), Z, p / 2, l / 2, 14), B.ring(V(0, 0, t * 0.9), Z, p * 0.16, l * 0.16, 14), B.ring(V(0, 0, t), Z, p * 0.16, l * 0.16, 14)], '#7fc3e8');
  }),
  item('dispenser', 'Dispenser + galon', 'Utilitas', [0.34, 0.36, 1.4], (B, p, l, t) => {
    const { box } = alat(B);
    const h = t - 0.42;
    const Z = V(0, 0, 1);
    box(-p / 2, -l / 2, 0, p / 2, l / 2, h, PUTIH);
    box(-p * 0.3, -l / 2 - 0.004, h - 0.3, p * 0.3, -l / 2, h - 0.08, TUA);
    for (const [x, c] of [[-0.05, BIRU], [0.05, MERAH]]) box(x - 0.015, -l / 2 - 0.035, h - 0.14, x + 0.015, -l / 2, h - 0.11, c);
    B.loft([B.ring(V(0, 0, h), Z, 0.05, 0.05, 14), B.ring(V(0, 0, h + 0.07), Z, 0.135, 0.135, 14), B.ring(V(0, 0, t), Z, 0.135, 0.135, 14)], '#7fc3e8');
  }, { watt: 400, jam: 10 }),
  item('pompa', 'Pompa air / hydrant pump', 'Utilitas', [0.9, 0.45, 0.6], (B, p, l, t) => {
    const { box, tab } = alat(B);
    box(-p / 2, -l / 2, 0, p / 2, l / 2, 0.06, TUA);
    tab([-p / 2 + 0.08, 0, t * 0.5], [0.05, 0, t * 0.5], t * 0.28, BIRU, 14);
    tab([0.05, 0, t * 0.5], [p / 2 - 0.15, 0, t * 0.5], t * 0.36, MERAH, 14);
    tab([p / 2 - 0.2, 0, t * 0.5], [p / 2 - 0.2, 0, t], 0.06, ABU, 10);
  }, { watt: 2200, jam: 1 }),
  item('genset', 'Genset (silent)', 'Utilitas', [3, 1.2, 1.8], (B, p, l, t) => {
    const { box, tab } = alat(B);
    box(-p / 2, -l / 2, 0.15, p / 2, l / 2, t - 0.1, KUNING);
    box(-p / 2, -l / 2, 0, p / 2, l / 2, 0.15, TUA);
    for (let i = 0; i < 8; i++) box(-p / 2 + 0.15 + i * 0.12, -l / 2 - 0.006, 0.5, -p / 2 + 0.2 + i * 0.12, -l / 2, t - 0.5, HITAM);
    box(p / 2 - 0.7, -l / 2 - 0.006, 0.8, p / 2 - 0.2, -l / 2, 1.3, ABU);
    tab([p / 2 - 0.4, 0, t - 0.1], [p / 2 - 0.4, 0, t], 0.1, TUA, 10);
  }),

  ...[
    ['orang-checker', 'Checker dengan RF scanner', 'pekerja', 'scan', 'pria'],
    ['orang-checker-w', 'Checker wanita dengan RF scanner', 'pekerja', 'scan', 'wanita'],
    ['orang-pekerja', 'Pekerja gudang (APD)', 'pekerja', 'berdiri', 'pria'],
    ['orang-pekerja-w', 'Pekerja gudang wanita (APD)', 'pekerja', 'berdiri', 'wanita'],
    ['orang-jalan', 'Pekerja berjalan (APD)', 'pekerja', 'berjalan', 'pria'],
    ['orang-supervisor', 'Supervisor lapangan', 'supervisor', 'inspeksi', 'pria'],
    ['orang-safety', 'Safety officer', 'safety', 'mencatat', 'wanita'],
    ['orang-staf', 'Staf kantor mengetik (meja + laptop)', 'staf', 'mengetik', 'pria'],
    ['orang-staf-w', 'Staf kantor wanita mengetik', 'staf', 'mengetik', 'wanita'],
    ['orang-laptop', 'Karyawan membawa laptop', 'staf', 'bawa-laptop', 'wanita'],
    ['orang-manajer', 'Manajer', 'manajer', 'berdiri', 'pria'],
  ].map(([id, nama, peran, pose, gender]) => item(id, nama, 'Orang', pose === 'mengetik' ? [1.3, 1.5, 1.35] : [0.6, 0.6, gender === 'wanita' ? 1.65 : 1.73], null, { orang: { peran, pose, gender }, rab: false })),
];

export const BARANG = new Map(KATALOG.map((i) => [i.id, i]));

// Buat model satu barang. ukuran = [p, l, t] (m); pasang = tinggi pasang dari lantai.
export function buildBarang(id, opts = {}) {
  const it = BARANG.get(id);
  if (!it || it.rak) throw new Error('Barang tidak dikenal: ' + id);
  const d = (opts.ukuran || it.d).map((v, i) => (Number.isFinite(+v) && +v > 0.005 ? +v : it.d[i]));
  const pasang = it.pasang === undefined ? 0 : Math.max(0, Number.isFinite(+opts.pasang) ? +opts.pasang : it.pasang);
  const dasar = {
    jenis: 'barang', barang: id, kategori: it.kat, namaBarang: it.nama, ukuran: d, watt: it.watt || 0, jam: it.jam || 0,
    ...(it.pasang !== undefined ? { pasang } : {}), rab: it.rab !== false, harga: 0, link: '', label: true, pegangan: 'tengah', snap: 'kotak',
  };
  const nama = `${it.nama} · ${d.map(fmt).join('×')} m`;
  if (it.orang) {
    const r = buildPerson({ ...it.orang, tinggi: opts.tinggi || (it.orang.gender === 'wanita' ? 1.6 : 1.7), gaya: '3d', seed: opts.seed || 7, polos: true });
    return { model: r.model, meta: { ...r.meta, barang: id, kategori: it.kat, namaBarang: it.nama, rab: false, watt: 0, jam: 0, harga: 0, link: '', label: false }, nama: it.nama };
  }
  if (it.lampu) {
    const lumen = { highbay: 20000, panel: 3600, tabung: 4000 }[it.lampu];
    const r = buildLamp({ jenis: it.lampu, tinggi: pasang, lumen });
    const { jenis, ...sisa } = dasar;
    return { model: r.model, meta: { ...sisa, ...r.meta, barang: id, pasang }, nama: `${it.nama} · tinggi ${fmt(pasang)} m` };
  }
  const B = new Builder();
  B.pasang = pasang;
  it.make(B, ...d);
  const model = new Model();
  model.addPolysFast(B.polys(), 40);
  return { model, meta: dasar, nama };
}

function fmt(v) {
  return (Math.round(v * 1000) / 1000).toLocaleString('id-ID');
}

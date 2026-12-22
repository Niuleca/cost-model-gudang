// Forklift, reach truck, pallet mover, hand pallet. Panjang X (garpu ke +X), lebar Y, tinggi Z; meter. Tanpa merek.
import { Vector3, Quaternion } from 'three';

const V = (x, y, z) => new Vector3(x, y, z);
const GELAP = '#3f4247', RANGKA = '#57595e', HITAM = '#232427', ABU = '#a9adb3', PERAK = '#d9dce0', MERAH = '#d3261f';

function alat(B) {
  const box = (x0, y0, z0, x1, y1, z1, c) => B.box(V(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), V(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)), c);
  // pipa mengikuti titik-titik; tiap ruas diarahkan sendiri agar lengkungan tetap benar
  const pipa = (titik, r, c, n = 12) => {
    const pts = titik.map((p) => V(...p));
    // kerangka penampang diteruskan dari titik ke titik supaya pipa tidak terpelintir
    let sumbu = null, u = null;
    const cincin = pts.map((p, i) => {
      const masuk = i ? p.clone().sub(pts[i - 1]).normalize() : null;
      const keluar = i < pts.length - 1 ? pts[i + 1].clone().sub(p).normalize() : null;
      const arah = (masuk && keluar ? masuk.add(keluar) : masuk || keluar).normalize();
      if (!u) u = V(0, 1, 0).cross(arah).lengthSq() > 0.01 ? V(0, 1, 0).cross(arah).normalize() : V(1, 0, 0).cross(arah).normalize();
      else u.applyQuaternion(new Quaternion().setFromUnitVectors(sumbu, arah));
      sumbu = arah;
      const w = arah.clone().cross(u).normalize();
      return Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2;
        return p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r);
      });
    });
    for (let i = 0; i + 1 < pts.length; i++) B.loft([cincin[i], cincin[i + 1]], c, i === 0, i === pts.length - 2);
  };
  // prisma dari profil samping (x,z) selebar y0..y1
  const sisi = (profil, y0, y1, c) => B.loft([profil.map(([x, z]) => V(x, y0, z)), profil.map(([x, z]) => V(x, y1, z))], c);
  // prisma dari bentuk denah (x,y) setinggi z0..z1
  const denah = (bentuk, z0, z1, c) => B.loft([bentuk.map(([x, y]) => V(x, y, z0)), bentuk.map(([x, y]) => V(x, y, z1))], c);
  const tab = (a, b, r, c, n = 18) => B.limb(V(...a), V(...b), r, r, c, n, 0);
  const roda = (x, y, r, w, velg = PERAK, ban = '#46484d') => {
    tab([x, y - w / 2, r], [x, y + w / 2, r], r, ban, 24);
    for (const s of [-1, 1]) {
      const o = y + (s * w) / 2;
      tab([x, o, r], [x, o + s * 0.008, r], r * 0.6, velg, 20);
      tab([x, o + s * 0.008, r], [x, o + s * 0.05, r], r * 0.22, PERAK, 12);
    }
  };
  return { box, pipa, sisi, denah, tab, roda };
}

export function forklift(B, p, l, t) {
  const { box, pipa, sisi, denah, tab, roda } = alat(B);
  const KUNING = '#f7bd2b', JINGGA = '#e07b12';
  const hp = p / 2, hl = l / 2;
  const xm = hp - 1.12; // muka tiang angkat
  const belakang = -hp;
  const rd = 0.33, rb = 0.25;
  const xd = xm - 0.34, xb = belakang + 0.46;
  // bobot imbang membulat di belakang
  const bulat = [[belakang + 0.55, -hl], [belakang + 0.3, -hl]];
  for (let i = 1; i < 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * Math.PI;
    bulat.push([belakang + 0.3 - Math.cos(a) * 0.3, Math.sin(a) * hl]);
  }
  bulat.push([belakang + 0.3, hl], [belakang + 0.55, hl]);
  denah(bulat, 0.54, 0.9, KUNING);
  denah(bulat, 0.9, 1.04, JINGGA);
  box(belakang + 0.12, -hl + 0.06, 0.18, belakang + 0.55, hl - 0.06, 0.54, KUNING);
  // badan samping & lengkung roda
  for (const s of [-1, 1]) {
    sisi([[belakang + 0.55, 0.14], [xd - rd - 0.04, 0.14], [xd - rd - 0.04, 0.72], [belakang + 0.55, 0.72]], s * (hl - 0.14), s * hl, KUNING);
    box(xd - rd - 0.04, s * (hl - 0.3), 0.68, xd + rd, s * hl, 0.75, JINGGA);
  }
  box(belakang + 0.55, -hl + 0.14, 0.2, xm - 0.08, hl - 0.14, 0.6, GELAP);
  // kap mesin, jok, dasbor, setir, tuas
  sisi([[belakang + 0.5, 0.6], [belakang + 1.3, 0.6], [belakang + 1.22, 0.92], [belakang + 0.62, 0.98]], -hl + 0.15, hl - 0.15, RANGKA);
  box(belakang + 0.68, -0.25, 0.96, belakang + 1.08, 0.25, 1.07, GELAP);
  sisi([[belakang + 0.6, 1.0], [belakang + 0.72, 1.02], [belakang + 0.62, 1.55], [belakang + 0.52, 1.52]], -0.24, 0.24, GELAP);
  sisi([[xm - 0.45, 0.6], [xm - 0.08, 0.6], [xm - 0.08, 1.08], [xm - 0.3, 1.13]], -hl + 0.15, hl - 0.15, GELAP);
  const setir = V(xm - 0.55, 0, 1.3);
  pipa([[xm - 0.32, 0, 1.05], [setir.x + 0.03, 0, setir.z - 0.04]], 0.022, ABU, 10);
  const lingkar = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    lingkar.push([setir.x + Math.cos(a) * 0.14, Math.sin(a) * 0.17, setir.z - Math.cos(a) * 0.08]);
  }
  pipa(lingkar, 0.018, HITAM, 8);
  pipa([[setir.x, -0.16, setir.z], [setir.x, 0.16, setir.z]], 0.01, HITAM, 8);
  for (let i = 0; i < 3; i++) {
    pipa([[xm - 0.24, -0.34 + i * 0.07, 1.1], [xm - 0.2, -0.34 + i * 0.07, 1.27]], 0.008, HITAM, 8);
    tab([xm - 0.2, -0.36 + i * 0.07, 1.28], [xm - 0.2, -0.32 + i * 0.07, 1.28], 0.018, HITAM, 8);
  }
  // atap pelindung: empat pipa lengkung + bilah
  const yr = hl - 0.09;
  for (const s of [-1, 1]) {
    pipa([[xm - 0.12, s * yr, 0.7], [xm - 0.34, s * yr, t - 0.24], [xm - 0.42, s * yr, t - 0.09], [xm - 0.56, s * yr, t - 0.03], [belakang + 0.48, s * yr, t - 0.03], [belakang + 0.4, s * yr, t - 0.14], [belakang + 0.36, s * yr, 1.0]], 0.032, RANGKA, 10);
  }
  for (const x of [xm - 0.5, belakang + 0.46]) pipa([[x, -yr, t - 0.03], [x, yr, t - 0.03]], 0.026, RANGKA, 10);
  for (let i = 1; i < 6; i++) {
    const x = belakang + 0.46 + (i / 6) * (xm - 0.96 - belakang);
    box(x - 0.025, -yr, t - 0.035, x + 0.025, yr, t - 0.012, RANGKA);
  }
  // tiang angkat: dua rel + silinder + palang
  for (const s of [-1, 1]) {
    box(xm, s * 0.3, 0.06, xm + 0.09, s * 0.36, t, RANGKA);
    box(xm + 0.09, s * 0.23, 0.14, xm + 0.14, s * 0.29, t - 0.06, GELAP);
    tab([xm + 0.04, s * 0.18, 0.2], [xm + 0.04, s * 0.18, t * 0.62], 0.032, RANGKA, 10);
    tab([xm + 0.04, s * 0.18, t * 0.62], [xm + 0.04, s * 0.18, t - 0.1], 0.02, PERAK, 10);
  }
  for (const z of [0.3, t * 0.55, t - 0.09]) box(xm, -0.3, z, xm + 0.06, 0.3, z + 0.08, RANGKA);
  // sandaran beban berkisi + papan garpu
  const xc = xm + 0.14;
  for (const z of [0.18, 0.42]) box(xc, -0.5, z, xc + 0.05, 0.5, z + 0.1, GELAP);
  for (let i = 0; i < 6; i++) {
    const y = -0.45 + i * 0.18;
    box(xc + 0.01, y - 0.014, 0.52, xc + 0.035, y + 0.014, 1.22, RANGKA);
  }
  box(xc, -0.48, 1.2, xc + 0.045, 0.48, 1.25, RANGKA);
  for (const s of [-1, 1]) {
    box(xc + 0.05, s * 0.2, 0.1, xc + 0.1, s * 0.31, 0.62, HITAM);
    sisi([[xc + 0.05, 0.04], [hp - 0.16, 0.04], [hp, 0.045], [hp, 0.052], [hp - 0.16, 0.09], [xc + 0.05, 0.1]], s * 0.2, s * 0.31, HITAM);
    roda(xd, s * (hl - 0.13), rd, 0.24, MERAH);
    roda(xb, s * (hl - 0.13), rb, 0.2, MERAH);
  }
}

export function reachTruck(B, p, l, t) {
  const { box, pipa, sisi, denah, tab, roda } = alat(B);
  const KUNING = '#f4e21a';
  const hp = p / 2, hl = l / 2;
  const xm = hp - 1.15;
  const xk = -hp;
  const atap = Math.min(2.2, t - 0.15);
  // dasar hitam membulat + kaki depan beroda
  denah([[xk, -hl + 0.22], [xk + 0.2, -hl], [xm - 0.02, -hl], [xm - 0.02, hl], [xk + 0.2, hl], [xk, hl - 0.22]], 0.09, 0.34, '#2e3034');
  for (const s of [-1, 1]) {
    sisi([[xm - 0.02, 0.06], [hp - 0.3, 0.06], [hp - 0.3, 0.22], [xm - 0.02, 0.34]], s * (hl - 0.17), s * hl, '#2e3034');
    box(hp - 0.34, s * (hl - 0.21), 0.1, hp - 0.14, s * (hl - 0.175), 0.24, '#2e3034');
    tab([hp - 0.17, s * (hl - 0.17), 0.17], [hp - 0.17, s * (hl + 0.012), 0.17], 0.17, '#cbb27c', 24);
    tab([hp - 0.17, s * (hl + 0.012), 0.17], [hp - 0.17, s * (hl + 0.02), 0.17], 0.07, PERAK, 14);
  }
  roda(xk + 0.3, 0, 0.17, 0.14);
  // kabin operator kuning dengan sisi terbuka
  denah([[xk + 0.04, -hl + 0.2], [xk + 0.22, -hl + 0.04], [xk + 0.46, -hl + 0.04], [xk + 0.46, hl - 0.04], [xk + 0.22, hl - 0.04], [xk + 0.04, hl - 0.2]], 0.34, 1.16, KUNING);
  sisi([[xm - 0.42, 0.34], [xm - 0.03, 0.34], [xm - 0.03, 1.28], [xm - 0.3, 1.32]], -hl + 0.04, hl - 0.04, KUNING);
  box(xk + 0.46, -hl + 0.04, 0.34, xm - 0.42, -hl + 0.12, 0.72, KUNING);
  box(xk + 0.46, -hl + 0.12, 0.34, xm - 0.42, hl - 0.04, 0.4, HITAM);
  // jok, setir kecil, panel
  box(xk + 0.46, -0.2, 0.72, xk + 0.78, 0.22, 0.84, GELAP);
  sisi([[xk + 0.4, 0.86], [xk + 0.52, 0.88], [xk + 0.44, 1.42], [xk + 0.34, 1.4]], -0.18, 0.2, GELAP);
  pipa([[xm - 0.38, 0.22, 1.28], [xm - 0.55, 0.22, 1.38]], 0.025, HITAM, 8);
  tab([xm - 0.55, 0.22, 1.37], [xm - 0.57, 0.22, 1.41], 0.1, HITAM, 16);
  box(xm - 0.34, -0.42, 1.3, xm - 0.2, -0.1, 1.42, HITAM);
  // atap pelindung
  const yr = hl - 0.1;
  for (const s of [-1, 1]) {
    pipa([[xk + 0.14, s * yr, 1.14], [xk + 0.16, s * yr, atap - 0.14], [xk + 0.28, s * yr, atap - 0.03], [xm - 0.28, s * yr, atap - 0.03], [xm - 0.14, s * yr, atap - 0.16], [xm - 0.12, s * yr, 1.26]], 0.04, '#46484d', 10);
  }
  sisi([[xk + 0.2, atap - 0.04], [xm - 0.18, atap - 0.04], [xm - 0.24, atap + 0.04], [xk + 0.26, atap + 0.04]], -yr, yr, '#46484d');
  // tiang angkat tinggi
  for (const s of [-1, 1]) {
    box(xm, s * 0.27, 0.2, xm + 0.1, s * 0.34, t, KUNING);
    box(xm + 0.1, s * 0.21, 0.26, xm + 0.15, s * 0.27, t - 0.03, KUNING);
    tab([xm + 0.04, s * 0.15, 0.25], [xm + 0.04, s * 0.15, t * 0.7], 0.028, PERAK, 10);
  }
  for (const z of [t * 0.45, t * 0.72, t - 0.09]) box(xm, -0.27, z, xm + 0.06, 0.27, z + 0.08, KUNING);
  box(xm - 0.02, -0.34, t - 0.55, xm + 0.1, 0.34, t - 0.3, KUNING);
  // papan garpu + garpu
  const xc = xm + 0.15;
  for (const z of [0.2, 0.55]) box(xc, -0.38, z, xc + 0.05, 0.38, z + 0.11, HITAM);
  for (const s of [-1, 1]) {
    box(xc, s * 0.33, 0.12, xc + 0.04, s * 0.38, 0.98, HITAM);
    box(xc + 0.05, s * 0.18, 0.06, xc + 0.1, s * 0.3, 0.68, HITAM);
    sisi([[xc + 0.05, 0.02], [hp - 0.14, 0.02], [hp, 0.025], [hp, 0.032], [hp - 0.14, 0.07], [xc + 0.05, 0.08]], s * 0.18, s * 0.3, HITAM);
  }
}

export function palletMover(B, p, l, t) {
  const { box, pipa, sisi, tab, roda } = alat(B);
  const BADAN = '#3b3e44', KUNING = '#f5bd12';
  const hp = p / 2, hl = l / 2;
  const x0 = -hp + 0.42; // muka belakang badan
  const x1 = x0 + 0.36; // pangkal garpu
  const tb = t * 0.56; // tinggi badan
  // badan baterai & penutup kuning
  box(x0 + 0.16, -hl, 0.07, x1, hl, tb - 0.1, BADAN);
  box(x0 + 0.16, -hl - 0.004, tb - 0.1, x1 + 0.004, hl + 0.004, tb, KUNING);
  sisi([[x0, 0.14], [x0 + 0.16, 0.14], [x0 + 0.16, tb], [x0 + 0.05, tb], [x0, tb - 0.07]], -hl + 0.02, hl - 0.02, KUNING);
  box(x0 - 0.006, -0.09, tb * 0.5, x0, 0.09, tb * 0.66, HITAM);
  box(x0 + 0.04, -hl + 0.06, tb, x1 - 0.05, hl - 0.06, tb + 0.035, HITAM);
  // garpu
  for (const s of [-1, 1]) {
    const luar = s * (hl - 0.02), dalam = s * (hl - 0.19);
    sisi([[x1, 0.055], [hp - 0.09, 0.055], [hp, 0.07], [hp - 0.05, 0.105], [x1, 0.14]], dalam, luar, BADAN);
    box(x1, dalam, 0.14, x1 + 0.05, luar, 0.28, BADAN);
    for (const x of [hp - 0.2, hp - 0.34]) tab([x, dalam + s * 0.02, 0.045], [x, luar - s * 0.02, 0.045], 0.045, HITAM, 12);
    roda(x0 + 0.2, s * (hl - 0.1), 0.06, 0.07);
  }
  roda(x0 + 0.1, 0, 0.11, 0.09);
  // pijakan lipat
  box(-hp, -0.2, 0.14, x0, 0.2, 0.19, HITAM);
  box(-hp + 0.04, -0.17, 0.19, x0 - 0.04, 0.17, 0.198, '#4a4038');
  box(x0 - 0.08, -0.12, 0.05, x0, 0.12, 0.14, BADAN);
  // pegangan samping
  for (const s of [-1, 1]) {
    pipa([[x0 + 0.08, s * (hl - 0.06), tb - 0.12], [x0 - 0.12, s * (hl - 0.02), tb + 0.02], [x0 - 0.3, s * (hl - 0.02), tb + 0.04]], 0.022, HITAM, 10);
    pipa([[x0 - 0.2, s * (hl - 0.02), tb + 0.033], [x0 - 0.4, s * (hl - 0.02), tb + 0.045]], 0.038, HITAM, 12);
  }
  // tuas kemudi dengan gagang melingkar
  const xa = x0 + 0.1;
  pipa([[xa + 0.08, 0, tb], [xa, 0, tb + 0.1], [xa - 0.08, 0, t - 0.28]], 0.042, '#54575d', 12);
  sisi([[xa - 0.14, t - 0.3], [xa - 0.04, t - 0.28], [xa - 0.1, t - 0.1], [xa - 0.22, t - 0.08]], -0.07, 0.07, BADAN);
  pipa([[xa - 0.1, -0.07, t - 0.24], [xa - 0.22, -0.17, t - 0.16], [xa - 0.26, -0.17, t - 0.04], [xa - 0.2, -0.08, t - 0.02], [xa - 0.2, 0.08, t - 0.02], [xa - 0.26, 0.17, t - 0.04], [xa - 0.22, 0.17, t - 0.16], [xa - 0.1, 0.07, t - 0.24]], 0.022, HITAM, 10);
  box(xa - 0.2, -0.05, t - 0.09, xa - 0.12, 0.05, t - 0.02, '#c8362e');
  tab([xa - 0.17, -0.02, t - 0.02], [xa - 0.17, -0.02, t], 0.018, '#2f9e6e', 10);
}

export function handPallet(B, p, l, t) {
  const { box, pipa, sisi, tab } = alat(B);
  const KUNING = '#eeb01c';
  const hp = p / 2, hl = l / 2;
  const x0 = -hp + 0.38; // belakang rangka
  // garpu berujung runcing dengan rol
  for (const s of [-1, 1]) {
    const luar = s * hl, dalam = s * (hl - 0.16);
    sisi([[x0, 0.04], [hp - 0.1, 0.04], [hp, 0.045], [hp, 0.055], [hp - 0.1, 0.085], [x0, 0.085]], dalam, luar, KUNING);
    const ya = s * (hl - 0.115), yb = s * (hl - 0.045);
    box(hp - 0.24, ya, 0.085, hp - 0.14, yb, 0.087, '#55585e');
    for (const x of [hp - 0.215, hp - 0.165]) tab([x, ya, 0.072], [x, yb, 0.072], 0.022, ABU, 10);
    tab([hp - 0.19, ya, 0.04], [hp - 0.19, yb, 0.04], 0.04, '#6b6e74', 14);
  }
  // rangka belakang miring
  for (const s of [-1, 1]) sisi([[x0, 0.04], [x0 + 0.14, 0.04], [x0 + 0.07, 0.34], [x0, 0.34]], s * (hl - 0.07), s * hl, KUNING);
  box(x0, -hl, 0.04, x0 + 0.04, hl, 0.16, KUNING);
  box(x0, -hl + 0.07, 0.29, x0 + 0.07, hl - 0.07, 0.34, KUNING);
  sisi([[x0 - 0.08, 0.3], [x0 + 0.04, 0.3], [x0 + 0.02, 0.36], [x0 - 0.08, 0.36]], -0.07, 0.07, KUNING);
  // pompa hidrolik
  const xp = x0 - 0.07;
  tab([xp, 0, 0.16], [xp, 0, 0.3], 0.052, PERAK, 18);
  tab([xp, 0, 0.3], [xp, 0, 0.38], 0.022, ABU, 12);
  box(xp - 0.08, -0.07, 0.12, xp + 0.04, 0.07, 0.17, HITAM);
  // roda kemudi ganda
  const xr = x0 - 0.12;
  for (const s of [-1, 1]) {
    tab([xr, s * 0.035, 0.09], [xr, s * 0.085, 0.09], 0.09, '#55575c', 26);
    tab([xr, s * 0.085, 0.09], [xr, s * 0.092, 0.09], 0.062, PERAK, 20);
    tab([xr, s * 0.092, 0.09], [xr, s * 0.108, 0.09], 0.018, ABU, 10);
  }
  tab([xr, -0.035, 0.09], [xr, 0.035, 0.09], 0.025, HITAM, 10);
  // tuas & gagang lingkar
  const atas = t - 0.26;
  pipa([[xr - 0.01, 0, 0.16], [-hp + 0.09, 0, atas]], 0.026, HITAM, 12);
  const xh = -hp + 0.09;
  pipa([[xh, 0, atas], [xh - 0.035, -0.12, atas + 0.07], [xh - 0.06, -0.15, t - 0.07], [xh - 0.07, -0.12, t - 0.025], [xh - 0.07, 0.12, t - 0.025], [xh - 0.06, 0.15, t - 0.07], [xh - 0.035, 0.12, atas + 0.07], [xh, 0, atas]], 0.022, HITAM, 12);
  pipa([[xh, 0, atas], [xh - 0.065, 0, t - 0.04]], 0.012, HITAM, 8);
  pipa([[xh - 0.01, 0.02, atas + 0.06], [xh + 0.06, 0.03, atas + 0.1]], 0.008, HITAM, 8);
}

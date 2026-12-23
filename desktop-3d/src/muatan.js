// Bentuk palet dan muatannya sebagai daftar poligon {pts, mat}. Satuan meter.
// Kardus digambar sebagai petak di permukaan luar saja, supaya rak besar tetap ringan.
import { Vector3 } from 'three';

export const JENIS_MUATAN = [
  { value: 'campur', label: 'Campuran (kardus, strap, wrapping)' },
  { value: 'kardus', label: 'Kardus bersusun' },
  { value: 'strap', label: 'Kardus diikat strap + label fragile' },
  { value: 'wrap', label: 'Dibungkus plastik wrapping' },
  { value: 'polos', label: 'Polos (paling ringan)' },
];

export const JENIS_PALET = [
  { value: 'kayu', label: 'Kayu' },
  { value: 'plastik', label: 'Plastik (biru)' },
];
export const matPalet = (jenis) => (jenis === 'plastik' ? 'palet-plastik' : 'palet-kayu');

const V = (x, y, z) => new Vector3(x, y, z);
const T = 0.0015; // jarak tempelan (lakban, label) dari permukaan

export function balok(P, x0, y0, z0, x1, y1, z1, mat) {
  const v = [V(x0, y0, z0), V(x1, y0, z0), V(x1, y1, z0), V(x0, y1, z0), V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)];
  for (const q of [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]) P.push({ pts: q.map((i) => v[i].clone()), mat });
}

// palet: 3 papan bawah, 8 kaki, 5 papan atas; celah garpu menghadap depan. Bidang tersembunyi tidak dibuat.
export function palet(P, x0, y0, z0, w, d, h, mat = 'palet-kayu') {
  const tp = Math.min(0.024, h * 0.17);
  const bx = Math.min(0.14, w * 0.18);
  const by = Math.min(0.13, d * 0.18);
  const xs = [x0, x0 + (w - bx) / 2, x0 + w - bx];
  const ys = [y0, y0 + (d - by) / 2, y0 + d - by];
  xs.forEach((x, i) => {
    balok(P, x, y0, z0, x + bx, y0 + d, z0 + tp, mat);
    ys.forEach((y, j) => {
      if (i !== 1 || j !== 1) tegak(P, x, y, z0 + tp, x + bx, y + by, z0 + h - tp, mat);
    });
  });
  const n = 5;
  const lebar = d / (n + (n - 1) * 0.2);
  for (let i = 0; i < n; i++) {
    const y = y0 + i * lebar * 1.2;
    balok(P, x0, y, z0 + h - tp, x0 + w, i === n - 1 ? y0 + d : y + lebar, z0 + h, mat);
  }
}

// empat sisi tegak sebuah balok
function tegak(P, x0, y0, z0, x1, y1, z1, mat) {
  const q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  q.forEach(([ax, ay], i) => {
    const [bx, by] = q[(i + 1) % 4];
    P.push({ pts: [V(ax, ay, z0), V(bx, by, z0), V(bx, by, z1), V(ax, ay, z1)], mat });
  });
}

const rata = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
const selang = (n) => (n < 2 ? [0, 1] : [0, ...Array.from({ length: n }, (_, i) => (i + 0.5) / n), 1]);

// permukaan kardus: lima sisi tumpukan dibagi petak; lapis ganjil digeser setengah
function kardus(P, b, nx, ny, nz, ikat) {
  const [x0, y0, z0, x1, y1, z1] = b;
  const depan = []; // petak sisi depan & belakang untuk ditempeli
  const hz = (z1 - z0) / nz;
  for (let k = 0; k < nz; k++) {
    const za = z0 + k * hz;
    const zb = za + hz;
    const sx = ikat && k % 2 ? selang(nx) : rata(nx);
    const sy = ikat && k % 2 ? selang(ny) : rata(ny);
    for (let i = 0; i + 1 < sx.length; i++) {
      const a = x0 + sx[i] * (x1 - x0);
      const c = x0 + sx[i + 1] * (x1 - x0);
      P.push({ pts: [V(a, y0, za), V(c, y0, za), V(c, y0, zb), V(a, y0, zb)], mat: 'muatan' });
      P.push({ pts: [V(c, y1, za), V(a, y1, za), V(a, y1, zb), V(c, y1, zb)], mat: 'muatan' });
      depan.push({ a, c, za, zb, y: y0, s: -1 }, { a, c, za, zb, y: y1, s: 1 });
    }
    for (let i = 0; i + 1 < sy.length; i++) {
      const a = y0 + sy[i] * (y1 - y0);
      const c = y0 + sy[i + 1] * (y1 - y0);
      P.push({ pts: [V(x0, c, za), V(x0, a, za), V(x0, a, zb), V(x0, c, zb)], mat: 'muatan' });
      P.push({ pts: [V(x1, a, za), V(x1, c, za), V(x1, c, zb), V(x1, a, zb)], mat: 'muatan' });
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const a = x0 + (i * (x1 - x0)) / nx;
      const c = x0 + ((i + 1) * (x1 - x0)) / nx;
      const e = y0 + (j * (y1 - y0)) / ny;
      const f = y0 + ((j + 1) * (y1 - y0)) / ny;
      P.push({ pts: [V(a, e, z1), V(c, e, z1), V(c, f, z1), V(a, f, z1)], mat: 'muatan' });
    }
  }
  return depan;
}

// persegi tempelan pada sisi depan/belakang (s = arah keluar)
function tempel(P, f, xa, za, xb, zb, mat, lapis = 1) {
  const y = f.y + f.s * T * lapis;
  const q = [V(xa, y, za), V(xb, y, za), V(xb, y, zb), V(xa, y, zb)];
  P.push({ pts: f.s < 0 ? q : q.reverse(), mat });
}

function lakbanAtas(P, b, nx, ny) {
  const [x0, y0, , x1, y1, z1] = b;
  for (let i = 0; i < nx; i++) {
    const cx = x0 + ((i + 0.5) * (x1 - x0)) / nx;
    const l = Math.min(0.03, (x1 - x0) / nx / 6);
    for (let j = 0; j < ny; j++) {
      const a = y0 + (j * (y1 - y0)) / ny;
      const c = y0 + ((j + 1) * (y1 - y0)) / ny;
      P.push({ pts: [V(cx - l, a, z1 + T), V(cx + l, a, z1 + T), V(cx + l, c, z1 + T), V(cx - l, c, z1 + T)], mat: 'muatan-lakban' });
    }
  }
}

export function muatan(P, jenis, x0, y0, z0, x1, y1, z1) {
  const b = [x0, y0, z0, x1, y1, z1];
  const w = x1 - x0;
  const d = y1 - y0;
  const h = z1 - z0;
  const n = (v, s, maks = 8) => Math.max(1, Math.min(maks, Math.round(v / s)));
  if (jenis === 'polos') return balok(P, ...b, 'muatan');
  if (jenis === 'kardus') {
    const nx = n(w, 0.48);
    const ny = n(d, 0.42);
    for (const f of kardus(P, b, nx, ny, n(h, 0.31), true)) {
      const cx = (f.a + f.c) / 2;
      const tz = f.zb - f.za;
      tempel(P, f, cx - 0.03, f.zb - Math.min(0.07, tz * 0.3), cx + 0.03, f.zb, 'muatan-lakban');
      if (f.c - f.a < 0.3) continue;
      for (let i = 0; i < 3; i++) tempel(P, f, f.a + 0.04 + i * 0.055, f.za + 0.04, f.a + 0.085 + i * 0.055, f.za + 0.095, 'muatan-label');
    }
    return lakbanAtas(P, b, nx, ny);
  }
  const nx = n(w, 0.55);
  const ny = n(d, 0.55);
  const nz = n(h, 0.6, 4);
  const depan = kardus(P, b, nx, ny, nz, false);
  if (jenis === 'strap') {
    for (const f of depan) {
      const cx = (f.a + f.c) / 2;
      const cz = (f.za + f.zb) / 2;
      const lw = Math.min(0.09, (f.c - f.a) * 0.22);
      const lh = Math.min(0.12, (f.zb - f.za) * 0.3);
      tempel(P, f, cx - lw, cz - lh, cx + lw, cz + lh, 'muatan-fragile');
      tempel(P, f, cx - lw * 0.7, cz - lh * 0.6, cx + lw * 0.7, cz + lh * 0.25, 'muatan-putih', 2);
      tempel(P, f, cx - 0.03, f.zb - 0.07, cx + 0.03, f.zb, 'muatan-lakban');
    }
    lakbanAtas(P, b, nx, ny);
    for (const t of [0.14, 0.86]) {
      const a = x0 + w * t - 0.009;
      const c = a + 0.018;
      tempel(P, { y: y0, s: -1 }, a, z0, c, z1, 'hitam', 3);
      tempel(P, { y: y1, s: 1 }, a, z0, c, z1, 'hitam', 3);
      P.push({ pts: [V(a, y0, z1 + 3 * T), V(c, y0, z1 + 3 * T), V(c, y1, z1 + 3 * T), V(a, y1, z1 + 3 * T)], mat: 'hitam' });
    }
    return;
  }
  // wrapping: siku karton di keempat sudut + selimut plastik bening
  const o = 0.008;
  for (const [x, sx] of [[x0, 1], [x1, -1]]) {
    for (const [y, sy] of [[y0, -1], [y1, 1]]) {
      tempel(P, { y, s: sy }, x, z0, x + sx * 0.045, z1, 'muatan-putih', 2);
      const xs = x - sx * 2 * T;
      P.push({ pts: [V(xs, y, z0), V(xs, y - sy * 0.045, z0), V(xs, y - sy * 0.045, z1), V(xs, y, z1)], mat: 'muatan-putih' });
    }
  }
  const [a, e, c, f] = [x0 - o, y0 - o, x1 + o, y1 + o];
  const za = z0 - 0.04;
  const zb = z1 - 0.02;
  for (const q of [[[a, e], [c, e]], [[c, e], [c, f]], [[c, f], [a, f]], [[a, f], [a, e]]]) {
    const [[px, py], [qx, qy]] = q;
    P.push({ pts: [V(px, py, za), V(qx, qy, za), V(qx, qy, zb), V(px, py, zb)], mat: 'plastik-wrap' });
  }
}

export const jenisKe = (jenis, i) => (jenis === 'campur' || !jenis ? ['kardus', 'strap', 'wrap'][i % 3] : jenis);

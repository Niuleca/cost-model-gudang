// Bentuk furnitur & elektronik yang dipakai bersama oleh pustaka dan pose orang.
// Semua meter, Z ke atas, muka menghadap −Y. B = Builder (people.js).
import { Vector3 } from 'three';

const V = (x, y, z) => new Vector3(x, y, z);
export const kotak = (B, x0, y0, z0, x1, y1, z1, c) => B.box(V(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), V(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)), c);
export const batang = (B, a, b, r, c, n = 8) => B.limb(V(...a), V(...b), r, r, c, n, 0);

// kursi kerja beroda; arah = +1 sandaran di +Y
export function kursiKantor(B, x = 0, y = 0, dudukan = 0.47, tinggi = 0.95, arah = 1) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + 0.3;
    const px = x + Math.cos(a) * 0.29, py = y + Math.sin(a) * 0.29;
    B.limb(V(x, y, 0.11), V(px, py, 0.07), 0.026, 0.017, '#b9bec6', 6, 0.2);
    const t = V(-Math.sin(a) * 0.022, Math.cos(a) * 0.022, 0);
    B.limb(V(px, py, 0.032).sub(t), V(px, py, 0.032).add(t), 0.032, 0.032, '#222428', 10, 0);
  }
  batang(B, [x, y, 0.09], [x, y, 0.24], 0.033, '#8a9098');
  batang(B, [x, y, 0.24], [x, y, dudukan - 0.06], 0.02, '#d5d9de');
  const bantal = (z0, z1, rx, ry) => B.loft([[z0, 0.9], [z0 + 0.015, 1], [z1 - 0.015, 1], [z1, 0.9]].map(([z, s]) => B.ring(V(x, y, z), V(0, 0, 1), rx * s, ry * s, 14)), '#2a2c31');
  bantal(dudukan - 0.06, dudukan, 0.25, 0.24);
  const h = Math.max(0.25, tinggi - dudukan);
  B.loft([[0.12, 0.18], [0.3, 0.22], [0.8, 0.2], [1, 0.13]].map(([f, rx]) => B.ring(V(x, y + arah * (0.23 + f * 0.04), dudukan + f * h), V(0, 0, 1), rx, 0.028, 14)), '#2a2c31');
  batang(B, [x, y + arah * 0.15, dudukan - 0.04], [x, y + arah * 0.25, dudukan + h * 0.4], 0.016, '#8a9098');
  for (const s of [-1, 1]) {
    batang(B, [x + s * 0.26, y, dudukan - 0.04], [x + s * 0.27, y, dudukan + 0.17], 0.014, '#b9bec6', 6);
    kotak(B, x + s * 0.24, y - 0.13, dudukan + 0.17, x + s * 0.3, y + 0.14, dudukan + 0.2, '#3a3d44');
  }
}

// meja berlaci: laci di kanan, atau kedua sisi bila lebar
export function mejaLaci(B, p, l, t, { x = 0, y = 0, warna = '#c4ae8e', atas = '#efd9b0' } = {}) {
  const k = (x0, y0, z0, x1, y1, z1, c) => kotak(B, x + x0, y + y0, z0, x + x1, y + y1, z1, c);
  const hp = p / 2, hl = l / 2;
  k(-hp, -hl, t - 0.03, hp, hl, t, atas);
  const lebar = Math.min(0.45, p * 0.32);
  const duaSisi = p >= 1.5;
  k(-hp + 0.04 + (duaSisi ? lebar : 0.02), hl - 0.06, t * 0.25, hp - 0.02 - lebar, hl - 0.04, t - 0.03, warna);
  const laci = (x0, x1, n) => {
    k(x0, -hl + 0.04, 0, x1, hl - 0.02, t - 0.03, warna);
    const h = (t - 0.09) / n;
    for (let i = 0; i < n; i++) {
      const z0 = 0.04 + i * h;
      k(x0 + 0.012, -hl + 0.025, z0 + 0.008, x1 - 0.012, -hl + 0.04, z0 + h - 0.008, atas);
      const cx = (x0 + x1) / 2;
      k(cx - (x1 - x0) * 0.24, -hl + 0.008, z0 + h - 0.05, cx + (x1 - x0) * 0.24, -hl + 0.025, z0 + h - 0.036, '#2b2b2d');
    }
  };
  laci(hp - 0.02 - lebar, hp - 0.02, 4);
  if (duaSisi) laci(-hp + 0.02, -hp + 0.02 + lebar, 4);
  else k(-hp + 0.02, -hl + 0.05, 0, -hp + 0.04, hl - 0.02, t - 0.03, warna);
}

export function laptop(B, x = 0, y = 0, z = 0.75) {
  kotak(B, x - 0.17, y - 0.12, z, x + 0.17, y + 0.12, z + 0.016, '#b7bcc4');
  kotak(B, x - 0.14, y - 0.03, z + 0.016, x + 0.14, y + 0.09, z + 0.017, '#2b2f36');
  kotak(B, x - 0.045, y - 0.1, z + 0.016, x + 0.045, y - 0.045, z + 0.017, '#8a9098');
  const up = V(0, 0.28, 1).normalize(), n = V(0, -1, 0.28).normalize(), X = V(1, 0, 0);
  const c = V(x, y + 0.12, z + 0.016).addScaledVector(up, 0.115);
  B.obox(c, X, up, n, 0.17, 0.115, 0.004, '#3a3f47');
  B.obox(c.clone().addScaledVector(n, 0.005), X, up, n, 0.16, 0.105, 0.001, '#4a78b0');
}

// monitor, keyboard, mouse di atas meja setinggi z; CPU di sampingnya
export function komputerPC(B, x = 0, y = 0, z = 0.75, { cpu = true } = {}) {
  kotak(B, x - 0.11, y + 0.04, z, x + 0.11, y + 0.19, z + 0.012, '#2b2f36');
  kotak(B, x - 0.025, y + 0.12, z, x + 0.025, y + 0.15, z + 0.14, '#3a3f47');
  kotak(B, x - 0.28, y + 0.09, z + 0.1, x + 0.28, y + 0.12, z + 0.43, '#1d2129');
  kotak(B, x - 0.265, y + 0.087, z + 0.115, x + 0.265, y + 0.09, z + 0.415, '#4a78b0');
  kotak(B, x - 0.2, y - 0.17, z, x + 0.16, y - 0.04, z + 0.018, '#2b2f36');
  for (let i = 0; i < 4; i++) kotak(B, x - 0.19, y - 0.16 + i * 0.03, z + 0.018, x + 0.15, y - 0.14 + i * 0.03, z + 0.022, '#5a606a');
  kotak(B, x + 0.2, y - 0.14, z, x + 0.26, y - 0.05, z + 0.028, '#2b2f36');
  if (cpu) {
    kotak(B, x + 0.33, y - 0.02, z, x + 0.5, y + 0.19, z + 0.36, '#2b2f36');
    kotak(B, x + 0.35, y - 0.023, z + 0.28, x + 0.48, y - 0.02, z + 0.31, '#8a9098');
    kotak(B, x + 0.36, y - 0.025, z + 0.06, x + 0.37, y - 0.023, z + 0.07, '#35c46a');
  }
}

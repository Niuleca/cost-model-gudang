// Komponen manusia (pekerja gudang & staf kantor) dan lampu, dibuat prosedural dengan gaya low-poly Esa.
// Satuan meter, Z = atas. Orang menghadap −Y; titik asal = tengah telapak kaki (di lantai).
import { Vector3 } from 'three';
import { Model } from './model.js';
import TUBUH from './data/tubuh.js';
import { posekan, WILAYAH } from './tubuh.js';
import { kursiKantor, mejaLaci, laptop } from './bentuk.js';

// ---------------- pilihan ----------------
export const PERAN = [
  { id: 'pekerja', nama: 'Pekerja gudang (APD lengkap)', pose: ['berdiri', 'berjalan', 'clipboard', 'menunjuk'] },
  { id: 'supervisor', nama: 'Supervisor / engineer lapangan', pose: ['inspeksi', 'diskusi', 'menunjuk', 'clipboard', 'berjalan', 'berdiri'] },
  { id: 'safety', nama: 'Safety officer', pose: ['mencatat', 'diskusi', 'tablet', 'berjalan', 'berdiri'] },
  { id: 'staf', nama: 'Staf kantor (kemeja rapi)', pose: ['mengetik', 'duduk', 'berjalan', 'bawa-laptop', 'diskusi', 'berdiri'] },
  { id: 'manajer', nama: 'Manajer / eksekutif', pose: ['presentasi', 'berdiri', 'berkas', 'menyambut', 'diskusi', 'berjalan'] },
];

export const POSE = {
  berdiri: 'Berdiri',
  berjalan: 'Berjalan',
  clipboard: 'Memegang clipboard',
  menunjuk: 'Menunjuk',
  inspeksi: 'Inspeksi (tangan di pinggang)',
  diskusi: 'Diskusi / koordinasi',
  mencatat: 'Mencatat di clipboard',
  tablet: 'Memegang tablet',
  duduk: 'Duduk (rapat)',
  mengetik: 'Duduk mengetik di meja',
  'bawa-laptop': 'Berjalan membawa laptop',
  presentasi: 'Presentasi',
  berkas: 'Memegang berkas',
  menyambut: 'Menyambut tamu',
  scan: 'Scan barang dengan RF scanner',
};

const WARNA = {
  kulit: ['#f0cba8', '#e0ac85', '#c68c63', '#9a6644', '#74482e'],
  rambut: ['#1b1411', '#2e2119', '#4a3324', '#6b4a2f', '#26221f'],
  rompi: ['#c5ee2a', '#ff7a1a', '#ffd21a'],
  helmPekerja: ['#ffd21a', '#ff8a1e', '#f4f4f0', '#2f6fc0', '#3c9a5f'],
  helmSupervisor: ['#f4f4f0', '#f4f4f0', '#2f6fc0'],
  helmSafety: ['#d63a2f', '#3c9a5f', '#f4f4f0'],
  kemejaKerja: ['#2f4a6d', '#3e4a3c', '#5a5f66', '#1f3a68', '#6b4f3a'],
  celanaKerja: ['#262e38', '#383d45', '#2c3a52', '#4b4436'],
  kemejaRapi: ['#ffffff', '#cfe0f5', '#e8ddd0', '#d7e7d5', '#f1dbe0', '#a9c4e4'],
  celanaRapi: ['#2b3240', '#3a3f47', '#c9b48a', '#4f5d6b', '#5a4a42'],
  jas: ['#2a3140', '#3a3e46', '#1d2638', '#4a4038', '#5b6270'],
  dasi: ['#7a1f2b', '#1f3a68', '#3c5a3a', '#5a2d5e', '#2b2b2b'],
  blus: ['#ffffff', '#f1dbe0', '#dfe7f2', '#ece3cc', '#d9ecf0'],
  rok: ['#2b3240', '#3a3f47', '#5a4a42', '#7a6a5a'],
  sepatuRapi: ['#1c1c1c', '#3b2a1f', '#2a2420'],
  boots: ['#2a2420', '#3d2b1f', '#1f1f1f'],
  siluet: ['#4d5a70', '#5b6b85', '#3e4656'],
};

// pembangkit acak dengan benih, agar variasi bisa diulang dari berkas
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  r.pick = (arr) => arr[Math.floor(r() * arr.length) % arr.length];
  return r;
}

// ---------------- pembangun poligon ----------------
export class Builder {
  constructor() {
    this.parts = []; // [{polys: [{pts, mat}]}]
  }
  add(polys) {
    // arahkan normal keluar (dari titik tengah bagian)
    const all = polys.flatMap((p) => p.pts);
    const c = all.reduce((a, p) => a.add(p), new Vector3()).divideScalar(all.length || 1);
    for (const p of polys) {
      const n = normalOf(p.pts);
      const pc = p.pts.reduce((a, q) => a.add(q), new Vector3()).divideScalar(p.pts.length);
      if (n.dot(pc.sub(c)) < 0) p.pts.reverse();
    }
    this.parts.push({ polys });
  }
  // cincin elips tegak lurus sumbu
  ring(center, axis, rx, ry, n = 8, rot = 0) {
    const a = axis.clone().normalize();
    let ref = Math.abs(a.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const u = ref.sub(a.clone().multiplyScalar(ref.dot(a))).normalize();
    const v = new Vector3().crossVectors(a, u).normalize();
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = rot + (i / n) * Math.PI * 2;
      out.push(center.clone().addScaledVector(u, Math.cos(t) * rx).addScaledVector(v, Math.sin(t) * ry));
    }
    return out;
  }
  // permukaan di antara cincin-cincin berurutan; tutup di ujung bila diminta
  loft(rings, mat, capStart = true, capEnd = true) {
    const polys = [];
    for (let i = 0; i + 1 < rings.length; i++) {
      const A = rings[i];
      const B = rings[i + 1];
      const n = A.length;
      for (let j = 0; j < n; j++) {
        const q = [A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]];
        if (planar(q)) polys.push({ pts: q.map((p) => p.clone()), mat });
        else {
          polys.push({ pts: [q[0], q[1], q[2]].map((p) => p.clone()), mat });
          polys.push({ pts: [q[0], q[2], q[3]].map((p) => p.clone()), mat });
        }
      }
    }
    if (capStart) polys.push({ pts: rings[0].map((p) => p.clone()), mat });
    if (capEnd) polys.push({ pts: rings[rings.length - 1].map((p) => p.clone()), mat });
    this.add(polys);
  }
  // tabung dari a ke b (ujung sedikit diperpanjang agar sambungan tertutup)
  limb(a, b, r1, r2, mat, n = 8, ext = 0.5) {
    const ax = b.clone().sub(a).normalize();
    const a2 = a.clone().addScaledVector(ax, -r1 * ext);
    const b2 = b.clone().addScaledVector(ax, r2 * ext);
    this.loft([this.ring(a2, ax, r1, r1, n), this.ring(b2, ax, r2, r2, n)], mat);
  }
  // balok berorientasi bebas: pusat c, sumbu satuan ux/uy/uz, setengah ukuran
  obox(c, ux, uy, uz, hx, hy, hz, mat) {
    const P = (sx, sy, sz) => c.clone().addScaledVector(ux, sx * hx).addScaledVector(uy, sy * hy).addScaledVector(uz, sz * hz);
    const v = [P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)];
    const quads = [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]];
    this.add(quads.map((q) => ({ pts: q.map((i) => v[i].clone()), mat })));
  }
  box(min, max, mat) {
    const c = min.clone().add(max).multiplyScalar(0.5);
    const h = max.clone().sub(min).multiplyScalar(0.5);
    this.obox(c, X, Y, Z, h.x, h.y, h.z, mat);
  }
  // elipsoid low-poly
  blob(c, rx, ry, rz, mat, lats = [-75, -40, 0, 35, 70], n = 8) {
    const rings = lats.map((d) => {
      const t = (d * Math.PI) / 180;
      return this.ring(c.clone().add(new Vector3(0, 0, rz * Math.sin(t))), Z, rx * Math.cos(t), ry * Math.cos(t), n);
    });
    this.loft(rings, mat);
  }
  polys() {
    return this.parts.flatMap((p) => p.polys);
  }
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

function normalOf(pts) {
  const n = new Vector3();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n.normalize();
}

function planar(q) {
  const n = new Vector3().subVectors(q[1], q[0]).cross(new Vector3().subVectors(q[2], q[0]));
  const len = n.length();
  if (len < 1e-12) return false;
  return Math.abs(n.dot(new Vector3().subVectors(q[3], q[0]))) / len < 2e-5;
}

// ---------------- pose ----------------
// vektor arah dalam kerangka tubuh: o = ke samping luar, f = ke depan, u = ke atas
const ARM = {
  gantung: [[0.12, 0.02, -1], [0.08, 0.12, -1]],
  ayunDepan: [[0.1, 0.32, -1], [0.05, 0.6, -1]],
  ayunBelakang: [[0.1, -0.3, -1], [0.1, -0.15, -1]],
  pegangPapan: [[0.15, 0.15, -1], [-0.3, 1, 0.12]],
  tabletKiri: [[0.12, 0.25, -1], [-0.32, 1, 0.22]],
  menulis: [[0.08, 0.3, -1], [-0.55, 1, 0.3]],
  tunjuk: [[0.15, 1, 0.22], [0.15, 1, 0.26]],
  presentasi: [[0.9, 0.45, 0.15], [0.85, 0.65, 0.4]],
  gestur: [[0.15, 0.25, -1], [0.05, 0.8, 0.6]],
  pinggang: [[0.75, -0.15, -0.62], [-0.65, 0.2, -0.6]],
  genggamDepan: [[0.05, 0.22, -1], [-0.65, 0.55, -0.35]],
  ketik: [[0.12, 0.55, -1], [-0.12, 1, 0]],
  pangkuan: [[0.1, 0.35, -1], [-0.2, 1, -0.15]],
  bawaLaptop: [[0.32, 0.05, -1], [0.05, 1, 0.05]],
  berkas: [[0.1, 0.15, -1], [-0.55, 0.6, 0.55]],
};

const LEG = {
  tegak: [[0.02, 0, -1], [0, 0, -1]],
  santai: [[0.05, 0.08, -1], [0, -0.06, -1]],
  langkahDepan: [[0.02, 0.42, -1], [0, 0.22, -1]],
  langkahBelakang: [[0.02, -0.32, -1], [0, -0.62, -1]],
  duduk: [[0.09, 1, 0], [0.03, 0.08, -1]],
};

function poseSpec(pose) {
  // [lengan kanan, lengan kiri, kaki kanan, kaki kiri, barang, duduk]
  switch (pose) {
    case 'berjalan':
      return { arms: ['ayunBelakang', 'ayunDepan'], legs: ['langkahDepan', 'langkahBelakang'] };
    case 'clipboard':
      return { arms: ['gantung', 'pegangPapan'], legs: ['tegak', 'santai'], item: 'clipboard' };
    case 'scan':
      return { arms: ['ketik', 'gantung'], legs: ['tegak', 'santai'], item: 'scanner' };
    case 'menunjuk':
      return { arms: ['tunjuk', 'gantung'], legs: ['tegak', 'santai'] };
    case 'inspeksi':
      return { arms: ['pinggang', 'pegangPapan'], legs: ['santai', 'tegak'], item: 'clipboard' };
    case 'diskusi':
      return { arms: ['gestur', 'gantung'], legs: ['tegak', 'santai'] };
    case 'mencatat':
      return { arms: ['menulis', 'pegangPapan'], legs: ['tegak', 'tegak'], item: 'clipboard' };
    case 'tablet':
      return { arms: ['tabletKiri', 'tabletKiri'], legs: ['tegak', 'santai'], item: 'tablet' };
    case 'duduk':
      return { arms: ['pangkuan', 'pangkuan'], legs: ['duduk', 'duduk'], duduk: true };
    case 'mengetik':
      return { arms: ['ketik', 'ketik'], legs: ['duduk', 'duduk'], duduk: true, meja: true };
    case 'bawa-laptop':
      return { arms: ['ayunBelakang', 'bawaLaptop'], legs: ['langkahDepan', 'langkahBelakang'], item: 'laptop' };
    case 'presentasi':
      return { arms: ['presentasi', 'gantung'], legs: ['santai', 'tegak'] };
    case 'berkas':
      return { arms: ['gantung', 'berkas'], legs: ['tegak', 'santai'], item: 'berkas' };
    case 'menyambut':
      return { arms: ['genggamDepan', 'genggamDepan'], legs: ['tegak', 'tegak'] };
    default:
      return { arms: ['gantung', 'gantung'], legs: ['tegak', 'santai'] };
  }
}

// ---------------- pakaian per peran ----------------
function outfit(peran, gender, r, opsi = {}) {
  const k = {
    kulit: r.pick(WARNA.kulit),
    rambut: r.pick(WARNA.rambut),
    sepatu: r.pick(WARNA.sepatuRapi),
    boots: false,
    rompi: null,
    helm: null,
    dasi: null,
    jas: null,
    rok: false,
    gayaRambut: gender === 'wanita' ? r.pick(['sanggul', 'kuncir', 'sanggul']) : 'pendek',
  };
  if (peran === 'pekerja' || peran === 'supervisor' || peran === 'safety') {
    k.boots = true;
    k.sepatu = r.pick(WARNA.boots);
    k.rompi = r.pick(WARNA.rompi);
    k.helm = r.pick(peran === 'pekerja' ? WARNA.helmPekerja : peran === 'supervisor' ? WARNA.helmSupervisor : WARNA.helmSafety);
    k.baju = peran === 'supervisor' ? r.pick(WARNA.kemejaRapi) : r.pick(WARNA.kemejaKerja);
    k.celana = peran === 'supervisor' ? r.pick(WARNA.celanaRapi) : r.pick(WARNA.celanaKerja);
    k.kerah = peran === 'supervisor';
  } else if (peran === 'manajer') {
    k.jas = r.pick(WARNA.jas);
    k.baju = gender === 'wanita' ? r.pick(WARNA.blus) : r.pick(['#ffffff', '#ffffff', '#cfe0f5']);
    k.celana = k.jas;
    k.dasi = gender === 'pria' ? r.pick(WARNA.dasi) : null;
    k.rok = gender === 'wanita' && (opsi.rok ?? false);
    k.kerah = true;
  } else {
    k.baju = gender === 'wanita' ? r.pick(WARNA.blus) : r.pick(WARNA.kemejaRapi);
    k.celana = gender === 'wanita' ? r.pick([...WARNA.rok, ...WARNA.celanaRapi]) : r.pick(WARNA.celanaRapi);
    k.rok = gender === 'wanita' && (opsi.rok ?? false);
    k.kerah = true;
    if (gender === 'wanita' && r() < 0.35) k.jas = r.pick(WARNA.jas); // blazer opsional
  }
  if (opsi.polos) {
    // bawaan (tanpa acak): warna pertama tiap daftar
    k.kulit = WARNA.kulit[1];
    k.rambut = WARNA.rambut[0];
  }
  return k;
}

// ---------------- orang ----------------
export function buildPerson(opts = {}) {
  const gender = opts.gender === 'wanita' ? 'wanita' : 'pria';
  const peran = PERAN.some((p) => p.id === opts.peran) ? opts.peran : 'pekerja';
  const pose = POSE[opts.pose] ? opts.pose : 'berdiri';
  const H = opts.tinggi || (gender === 'wanita' ? 1.6 : 1.7);
  const seed = opts.seed || 1;
  const r = rng(seed);
  const k = opts.polos ? outfit(peran, gender, rng(7), { polos: true }) : outfit(peran, gender, r);
  const spec = poseSpec(pose);
  if (opts.gaya !== 'siluet') return orang3d({ opts, gender, peran, pose, H, seed, k, spec });
  const B = new Builder();
  const W = gender === 'wanita';
  const D = {
    bahu: (W ? 0.104 : 0.118) * H,
    pinggul: (W ? 0.058 : 0.054) * H,
    dada: [(W ? 0.094 : 0.106) * H, (W ? 0.064 : 0.062) * H],
    pinggang: [(W ? 0.074 : 0.088) * H, (W ? 0.05 : 0.055) * H],
    panggul: [(W ? 0.099 : 0.092) * H, (W ? 0.063 : 0.058) * H],
    lenganAtas: 0.185 * H,
    lenganBawah: 0.15 * H,
    paha: 0.23 * H,
    betis: 0.245 * H,
    mata: 0.935 * H,
  };
  const duduk = !!spec.duduk;
  // tinggi sendi pinggul; tubuh bagian atas mengikuti
  let hipZ = duduk ? (0.245 + 0.04) * H : 0.515 * H;
  const zz = (f) => hipZ + (f - 0.515) * H;
  const side = [-1, 1]; // 0 = kanan (x−), 1 = kiri (x+)
  const toW = (v, s) => new Vector3(v[0] * s, -v[1], v[2]).normalize();

  // kaki dihitung dulu agar telapak tepat di lantai
  const legs = side.map((s, i) => {
    const [tv, sv] = LEG[spec.legs[i]];
    const hip = new Vector3(s * D.pinggul, duduk ? -0.02 * H : 0, hipZ);
    const knee = hip.clone().addScaledVector(toW(tv, s), D.paha);
    const ankle = knee.clone().addScaledVector(toW(sv, s), D.betis);
    return { hip, knee, ankle };
  });
  const minAnkle = Math.min(...legs.map((l) => l.ankle.z));
  const lift = 0.04 * H - minAnkle;
  if (!duduk) {
    hipZ += lift;
    for (const l of legs) [l.hip, l.knee, l.ankle].forEach((p) => (p.z += lift));
  }

  // tubuh
  const torsoRing = (f, rr, sc = 1) => B.ring(new Vector3(0, duduk ? -0.0 : 0, zz(f)), Z, rr[0] * sc, rr[1] * sc, 10);
  const ringPanggul = torsoRing(0.5, D.panggul);
  const ringPinggang = torsoRing(0.6, D.pinggang);
  const ringDada = torsoRing(0.72, D.dada);
  const ringBahu = torsoRing(0.8, [D.bahu * 0.92, D.dada[1] * 0.85]);
  const ringLeher = torsoRing(0.838, [0.045 * H, 0.038 * H]);
  const atas = k.jas || k.baju;
  B.loft([ringPanggul, ringPinggang], k.celana, true, false);
  B.loft([ringPinggang, ringDada, ringBahu, ringLeher], atas, false, true);
  // ikat pinggang
  if (!k.jas) B.loft([torsoRing(0.585, D.pinggang, 1.03), torsoRing(0.605, D.pinggang, 1.03)], '#2a2622');
  // rok
  if (k.rok && !duduk) {
    B.loft([torsoRing(0.6, D.pinggang, 1.02), torsoRing(0.5, [0.112 * H, 0.072 * H]), B.ring(new Vector3(0, 0, zz(0.33)), Z, 0.122 * H, 0.085 * H, 10)], k.celana);
  } else if (k.rok && duduk) {
    // rok saat duduk: menutupi paha ke depan
    const c0 = new Vector3(0, -0.02 * H, hipZ);
    const c1 = new Vector3(0, -0.2 * H, hipZ);
    B.loft([B.ring(c0, Y, 0.1 * H, 0.06 * H, 10), B.ring(c1, Y, 0.11 * H, 0.055 * H, 10)], k.celana);
  }
  // kerah & dasi & bagian depan kemeja di balik jas
  if (k.kerah) B.loft([torsoRing(0.83, [0.05 * H, 0.043 * H]), torsoRing(0.85, [0.047 * H, 0.04 * H])], k.baju);
  const depanDada = D.dada[1];
  if (k.jas) B.obox(new Vector3(0, -(depanDada + 0.002 * H), zz(0.77)), X, Y, Z, 0.03 * H, 0.002 * H, 0.04 * H, k.baju);
  if (k.dasi) {
    B.obox(new Vector3(0, -(depanDada + 0.006 * H), zz(0.735)), X, Y, Z, 0.011 * H, 0.002 * H, 0.07 * H, k.dasi);
    B.obox(new Vector3(0, -(0.043 * H + 0.004 * H), zz(0.825)), X, Y, Z, 0.014 * H, 0.004 * H, 0.012 * H, k.dasi);
  }
  // rompi high-vis dengan dua pita reflektor
  if (k.rompi) {
    B.loft([torsoRing(0.59, D.pinggang, 1.08), torsoRing(0.72, D.dada, 1.07), torsoRing(0.8, [D.bahu * 0.92, D.dada[1] * 0.85], 1.05)], k.rompi);
    for (const [f, rr] of [[0.64, [(D.pinggang[0] + D.dada[0]) / 2, (D.pinggang[1] + D.dada[1]) / 2]], [0.7, D.dada]]) {
      B.loft([torsoRing(f - 0.01, rr, 1.1), torsoRing(f + 0.01, rr, 1.1)], '#dfe3e8');
    }
  }
  // leher & kepala
  const headC = new Vector3(0, 0.004 * H, zz(0.925));
  B.limb(new Vector3(0, 0, zz(0.83)), new Vector3(0, 0.003 * H, zz(0.885)), 0.027 * H, 0.025 * H, k.kulit, 8, 0.2);
  const hr = [0.047 * H, 0.055 * H, 0.066 * H];
  B.blob(headC, hr[0], hr[1], hr[2], k.kulit);
  if (k.helm) {
    const hc = headC.clone().add(new Vector3(0, 0, 0.012 * H));
    B.blob(hc, hr[0] * 1.2, hr[1] * 1.16, hr[2] * 1.08, k.helm, [0, 30, 60, 82]);
    const bc = hc.clone().add(new Vector3(0, -0.012 * H, 0));
    B.loft([B.ring(bc, Z, hr[0] * 1.4, hr[1] * 1.5, 10), B.ring(bc.clone().add(new Vector3(0, 0, 0.007 * H)), Z, hr[0] * 1.38, hr[1] * 1.48, 10)], k.helm);
  } else {
    // rambut: tudung di atas kepala
    const lats = W ? [8, 35, 62, 84] : [25, 50, 70, 86];
    const sc = W ? 1.08 : 1.05;
    B.blob(headC.clone().add(new Vector3(0, 0.004 * H, 0)), hr[0] * sc, hr[1] * sc, hr[2] * sc, k.rambut, lats);
  }
  if (W) {
    if (k.gayaRambut === 'sanggul' && !k.helm) B.blob(headC.clone().add(new Vector3(0, hr[1] * 1.05, 0.01 * H)), 0.03 * H, 0.028 * H, 0.03 * H, k.rambut, [-50, 0, 50]);
    else B.obox(headC.clone().add(new Vector3(0, hr[1] * 0.92, -0.06 * H)), X, Y, Z, 0.03 * H, 0.016 * H, 0.06 * H, k.rambut);
  }

  // lengan
  const hands = side.map((s, i) => {
    const [uv, fv] = ARM[spec.arms[i]];
    const sh = new Vector3(s * D.bahu, 0, zz(0.805));
    const el = sh.clone().addScaledVector(toW(uv, s), D.lenganAtas);
    const fd = toW(fv, s);
    const wr = el.clone().addScaledVector(fd, D.lenganBawah);
    const lengan = k.jas || k.baju;
    B.limb(sh, el, 0.031 * H, 0.025 * H, lengan, 8);
    B.limb(el, wr, 0.024 * H, 0.019 * H, lengan, 8);
    // telapak tangan sebagai balok kecil searah lengan bawah
    const ux = new Vector3().crossVectors(fd, Z).normalize();
    if (ux.lengthSq() < 1e-6) ux.copy(X);
    const uz = new Vector3().crossVectors(ux, fd).normalize();
    const hc = wr.clone().addScaledVector(fd, 0.045 * H);
    B.obox(hc, ux, fd, uz, 0.013 * H, 0.042 * H, 0.02 * H, k.kulit);
    return { pos: hc, dir: fd };
  });

  // kaki
  legs.forEach((l, i) => {
    const s = side[i];
    const rokTutup = k.rok;
    B.limb(l.hip, l.knee, (rokTutup ? 0.042 : 0.05) * H, 0.034 * H, rokTutup ? k.kulit : k.celana, 8);
    B.limb(l.knee, l.ankle, 0.034 * H, 0.023 * H, rokTutup ? k.kulit : k.celana, 8);
    const fz = l.ankle.z - 0.04 * H;
    const panjang = (k.boots ? 0.16 : 0.152) * H;
    const fc = new Vector3(l.ankle.x + s * 0.004 * H, l.ankle.y - panjang * 0.28, fz + 0.02 * H);
    B.obox(fc, X, Y, Z, (k.boots ? 0.03 : 0.026) * H, panjang / 2, 0.02 * H, k.sepatu);
    if (k.boots) B.limb(l.ankle.clone().setZ(fz + 0.03 * H), l.ankle.clone().setZ(fz + 0.11 * H), 0.032 * H, 0.03 * H, k.sepatu, 8, 0);
  });

  // barang yang dipegang
  const kiri = hands[1];
  const tilt = new Vector3(0, 0.55, 1).normalize(); // permukaan menghadap wajah
  const papan = (c, w, h, t, mat, kertas) => {
    const uy = new Vector3().crossVectors(tilt, X).normalize().negate();
    B.obox(c, X, uy, tilt, w / 2, h / 2, t / 2, mat);
    if (kertas) B.obox(c.clone().addScaledVector(tilt, t / 2 + 0.002), X, uy, tilt, w / 2 - 0.012, h / 2 - 0.02, 0.0015, '#fbfbf7');
  };
  if (spec.item === 'clipboard') papan(kiri.pos.clone().add(new Vector3(-0.06 * H * 0.5, -0.04, 0.02)), 0.23, 0.32, 0.008, '#9a6b3e', true);
  if (spec.item === 'tablet') papan(new Vector3(0, (hands[0].pos.y + hands[1].pos.y) / 2 - 0.02, (hands[0].pos.z + hands[1].pos.z) / 2 + 0.02), 0.25, 0.17, 0.009, '#1d2129');
  if (spec.item === 'berkas') B.obox(kiri.pos.clone().add(new Vector3(-0.06, -0.02, 0.06)), X, Y, Z, 0.12, 0.008, 0.16, '#2f6fc0');
  if (spec.item === 'scanner') {
    const c = hands[0].pos.clone().add(new Vector3(0, -0.05, 0.02));
    B.box(c.clone().add(new Vector3(-0.04, -0.09, 0)), c.clone().add(new Vector3(0.04, 0.07, 0.05)), '#1d2129');
    B.box(c.clone().add(new Vector3(-0.018, 0.02, -0.11)), c.clone().add(new Vector3(0.018, 0.06, 0)), '#f2b51d');
  }
  if (spec.item === 'laptop') B.obox(new Vector3(side[1] * (D.panggul[0] + 0.03 * H), -0.04 * H, zz(0.63)), X, Y, Z, 0.011, 0.165, 0.115, '#8a9098');

  // kursi & meja untuk pose duduk
  if (duduk) {
    const seatZ = hipZ - 0.05 * H;
    const kc = '#2b2f36';
    B.box(new Vector3(-0.24, -0.4, seatZ - 0.06), new Vector3(0.24, 0.08, seatZ), kc);
    B.obox(new Vector3(0, 0.12, seatZ + 0.32), X, new Vector3(0, 1, 0.12).normalize(), new Vector3(0, -0.12, 1).normalize(), 0.22, 0.025, 0.25, kc);
    B.limb(new Vector3(0, -0.16, 0.09), new Vector3(0, -0.16, seatZ - 0.06), 0.025, 0.025, '#9aa0a6', 6, 0);
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * Math.PI * 2;
      const d = new Vector3(Math.cos(t), Math.sin(t), 0);
      B.obox(new Vector3(0, -0.16, 0.06).addScaledVector(d, 0.15), d, new Vector3(-d.y, d.x, 0), Z, 0.15, 0.02, 0.02, kc);
    }
    if (spec.meja) {
      const mz = hands[0].pos.z - 0.025;
      const mc = '#d8c7a6';
      B.box(new Vector3(-0.65, -1.15, mz - 0.03), new Vector3(0.65, -0.42, mz), mc);
      for (const x of [-0.6, 0.57]) B.box(new Vector3(x, -1.1, 0), new Vector3(x + 0.03, -0.47, mz - 0.03), '#6b6f76');
      // laptop terbuka
      B.box(new Vector3(-0.17, -0.78, mz), new Vector3(0.17, -0.54, mz + 0.018), '#8a9098');
      B.obox(new Vector3(0, -0.8, mz + 0.13), X, new Vector3(0, 0.26, 1).normalize(), new Vector3(0, -1, 0.26).normalize(), 0.17, 0.115, 0.006, '#3a3f47');
    }
  }

  const model = new Model();
  const warna = opts.polos ? WARNA.siluet[0] : r.pick(WARNA.siluet);
  model.addPolysFast(flatten(B.parts, warna));
  for (const e of model.edges.values()) e.soft = true;
  const tinggiMata = D.mata - (duduk ? 0.515 * H - hipZ : -lift);
  return { model, ...infoOrang({ opts, gender, peran, pose, H, seed, gaya: 'siluet', tinggiMata }) };
}

function infoOrang({ opts, gender, peran, pose, H, seed, gaya, tinggiMata }) {
  const meta = {
    jenis: 'orang',
    peran,
    gender,
    pose,
    tinggi: +H.toFixed(3),
    tinggiMata: +tinggiMata.toFixed(3),
    gaya,
    seed,
    polos: !!opts.polos,
    pegangan: 'tengah',
    snap: 'kotak',
    ...(gaya === 'siluet' ? { faceMe: true } : {}),
  };
  const namaPeran = { pekerja: 'Pekerja', supervisor: 'Supervisor', safety: 'Safety officer', staf: 'Staf kantor', manajer: 'Manajer' }[peran];
  const nama = `${namaPeran} ${gender} · ${POSE[pose].toLowerCase()}${gaya === 'siluet' ? ' (siluet)' : ''}`;
  return { meta, nama };
}

// ---------------- orang 3D (tubuh MakeHuman yang disederhanakan) ----------------
const TEBAL = { kemeja: 0.1, plaket: 0.1, rompi: 0.22, pita: 0.25, lenganAtas: 0.1, lenganBawah: 0.1, sabuk: 0.12, celana: 0.09, rambut: 0.11 };

function orang3d({ opts, gender, peran, pose, H, seed, k, spec }) {
  const data = TUBUH[gender];
  const V = (x, y, z) => new Vector3(x, y, z);
  // arah pose: [samping, depan, atas] -> kerangka aset (x, y = atas, z = depan)
  const dari = (v, s) => V(v[0] * s, v[2], v[1]);
  const arah = {};
  for (const [sisi, s, i] of [['R', -1, 0], ['L', 1, 1]]) {
    const [au, ab] = ARM[spec.arms[i]];
    const [lu, lb] = LEG[spec.legs[i]];
    Object.assign(arah, { [`lengan.${sisi}`]: dari(au, s), [`bawah.${sisi}`]: dari(ab, s), [`paha.${sisi}`]: dari(lu, s), [`betis.${sisi}`]: dari(lb, s) });
    // lengan tergantung tidak menembus badan
    if (spec.arms[i] === 'gantung') arah[`lengan.${sisi}`] = V(s * 0.2, -1, 0.03);
  }
  const { titik, pose: tulang } = posekan(data, arah);
  const sep = data.sepatu;
  const geser = (sisi) => tulang[`kaki.${sisi}`].posisi.clone().sub(tulang[`kaki.${sisi}`].kepala);
  const lantai = Math.min(geser('L').y, geser('R').y) + sep.y - 0.12;
  const skala = H / (data.tengkorak.y + 0.1 - (sep.y - 0.12));
  // kerangka aset -> Esa (meter, Z ke atas, muka -Y, telapak di lantai)
  const esa = (p) => V(p.x * skala, -p.z * skala, (p.y - lantai) * skala);

  const jas = k.jas;
  const atas = jas || k.baju;
  const warna = {
    kepala: k.kulit, leher: k.kulit, tangan: k.kulit, bibir: gender === 'wanita' ? '#b0484a' : '#b9776b', rambut: k.rambut,
    kemeja: atas, plaket: k.baju, lenganAtas: atas, lenganBawah: atas,
    rompi: k.rompi || atas, pita: k.rompi ? '#dfe3e8' : atas,
    sabuk: jas || '#2a2622', celana: k.celana,
  };
  const badan = [];
  for (const w of WILAYAH) {
    const idx = data.t[w];
    const tebal = !k.rompi && (w === 'rompi' || w === 'pita') ? TEBAL.kemeja : TEBAL[w] || 0;
    for (let i = 0; i < idx.length; i += 3) {
      badan.push({ mat: warna[w], pts: [idx[i], idx[i + 1], idx[i + 2]].map((j) => esa(titik[j].p.clone().addScaledVector(titik[j].n, tebal))) });
    }
  }

  const B = new Builder();
  // bentuk tambahan dibuat di kerangka aset lalu dipindahkan ke Esa
  const A = new Builder();
  const UP = V(0, 1, 0);
  const cincin = (x, y, z, rx, rz, n = 12) => A.ring(V(x, y, z), UP, rx, rz, n);
  // mata & alis (kepala tidak diputar, cukup digeser)
  const E = V(...data.mata);
  for (const s of [-1, 1]) {
    const x = s * Math.abs(E.x);
    for (const [rx, ry, dz, c] of [[0.13, 0.065, 0.11, '#efece8'], [0.052, 0.058, 0.125, '#2b1d14']]) {
      A.parts.push({ polys: [{ mat: c, pts: Array.from({ length: 8 }, (_, i) => V(x + Math.cos((i / 8) * Math.PI * 2) * rx, E.y + Math.sin((i / 8) * Math.PI * 2) * ry, E.z + dz)) }] });
    }
    const z = E.z + 0.3;
    A.parts.push({ polys: [{ mat: k.rambut, pts: [V(x - s * 0.19, E.y + 0.19, z), V(x + s * 0.2, E.y + 0.2, z - 0.1), V(x + s * 0.2, E.y + 0.25, z - 0.1), V(x - s * 0.19, E.y + 0.27, z)] }] });
  }
  // sepatu: safety boots untuk lapangan, pantofel untuk kantor
  const lebar = (sep.x[1] - sep.x[0]) / 2 + 0.08;
  const cx = (sep.x[0] + sep.x[1]) / 2;
  const [z0, z1] = sep.z;
  const L = z1 - z0;
  for (const [sisi, s] of [['L', 1], ['R', -1]]) {
    const g = geser(sisi);
    const x = s * cx + g.x;
    const y = sep.y + g.y;
    const irisan = (t, rx, ry, n = 10) => A.ring(V(x, y + ry - 0.05, z0 + g.z + L * t), V(0, 0, 1), rx, ry, n);
    const tb = k.boots ? 1.18 : 0.95;
    A.loft([irisan(-0.04, lebar * 0.45, 0.3 * tb), irisan(0.1, lebar * 0.95, 0.55 * tb), irisan(0.38, lebar, 0.62 * tb), irisan(0.65, lebar * 1.1, 0.43 * tb), irisan(0.9, lebar * 1.08, 0.37 * tb), irisan(1.03, lebar * 0.55, 0.22)], k.sepatu);
    const sol = k.boots ? 0.13 : 0.07;
    A.loft([irisan(-0.05, lebar * 0.5, sol), irisan(0.1, lebar * 1.04, sol), irisan(0.65, lebar * 1.17, sol), irisan(0.94, lebar * 1.12, sol), irisan(1.05, lebar * 0.6, sol)].map((c) => c.map((p) => p.add(V(0, -0.1, 0)))), k.boots ? '#161616' : '#2a2a2a');
    const sendi = tulang[`kaki.${sisi}`].posisi;
    const ujung = data.matakaki + g.y;
    const R = 0.46;
    A.loft([cincin(sendi.x, y + 0.55, sendi.z, R, R, 10), cincin(sendi.x, ujung + 0.25, sendi.z, R, R, 10)], k.celana);
    if (k.boots) {
      A.loft([cincin(sendi.x, y + 0.5, sendi.z, R * 1.14, R * 1.14, 10), cincin(sendi.x, ujung + 0.05, sendi.z, R * 1.12, R * 1.12, 10)], k.sepatu);
      A.loft([cincin(sendi.x, ujung - 0.02, sendi.z, R * 1.18, R * 1.18, 10), cincin(sendi.x, ujung + 0.1, sendi.z, R * 1.18, R * 1.18, 10)], '#161616');
    }
  }
  const sk = data.tengkorak;
  const rx = (sk.x[1] - sk.x[0]) / 2;
  const rz = (sk.z[1] - sk.z[0]) / 2;
  const tz = (sk.z[0] + sk.z[1]) / 2;
  if (k.helm) {
    const y0 = E.y + 0.45;
    const h = sk.y + 0.28 - y0;
    A.loft([[0, 1.17], [0.38, 1.12], [0.72, 0.9], [0.93, 0.55], [1, 0.2]].map(([f, m]) => cincin(0, y0 + f * h, tz, (rx + 0.05) * m, (rz + 0.05) * m)), k.helm);
    A.loft([cincin(0, y0 - 0.02, tz + 0.12, rx * 1.34, rz * 1.4), cincin(0, y0 + 0.08, tz + 0.12, rx * 1.3, rz * 1.36)], k.helm);
    A.loft([cincin(0, y0 + h - 0.06, tz, 0.14, rz * 0.6, 8), cincin(0, y0 + h + 0.05, tz, 0.1, rz * 0.45, 8)], k.helm);
  }
  if (gender === 'wanita') {
    const belakang = sk.z[0];
    // rambut sebahu di samping wajah agar mudah dibedakan
    for (const s of [-1, 1]) {
      A.loft([[0.95, 0.88, 0.05, 0.16, 0.45], [0.2, 1.08, -0.05, 0.22, 0.6], [-0.7, 1.05, -0.2, 0.24, 0.55], [-1.55, 1.0, -0.3, 0.2, 0.4], [-1.95, 0.85, -0.3, 0.07, 0.15]].map(([dy, mx, dz, a, b]) => cincin(s * rx * mx, E.y + dy, tz + dz, a, b, 8)), k.rambut);
    }
    A.loft([[0.9, 0.7, 0.2], [0, 0.95, 0.35], [-1, 0.95, 0.35], [-1.9, 0.6, 0.14]].map(([dy, mx, d]) => cincin(0, E.y + dy, belakang + 0.1, rx * mx, d, 10)), k.rambut);
    if (k.gayaRambut === 'sanggul' && !k.helm) A.loft([[-0.4, 0.2], [-0.2, 0.42], [0.2, 0.42], [0.4, 0.2]].map(([d, r]) => cincin(0, E.y + 0.4 + d, belakang - 0.15, r, r * 0.9, 10)), k.rambut);
    else A.loft([cincin(0, E.y + 0.1, belakang, 0.32, 0.22, 10), cincin(0, E.y - 0.7, belakang - 0.1, 0.42, 0.26, 10), cincin(0, E.y - 1.9, belakang + 0.05, 0.14, 0.1, 10)], k.rambut);
  }
  // lidah kerah & dasi
  const ly = data.leherY;
  const depan = (x, y) => {
    let z = -9;
    for (let i = 0; i < data.w.length; i++) if (Math.abs(data.v[i * 3] - x) < 0.3 && Math.abs(data.v[i * 3 + 1] - y) < 0.3) z = Math.max(z, data.v[i * 3 + 2]);
    return z + 0.14;
  };
  const datar = (pts, c, naik = 0) => A.parts.push({ polys: [{ mat: c, pts: pts.map(([x, y]) => V(x, y, depan(x, y) + naik)) }] });
  if (!k.rompi || k.kerah) for (const s of [-1, 1]) datar(s > 0 ? [[0.04, ly - 0.75], [0.55, ly - 0.8], [0.42, ly + 0.08]] : [[-0.04, ly - 0.75], [-0.42, ly + 0.08], [-0.55, ly - 0.8]], k.baju, 0.08);
  if (k.dasi) datar([[-0.1, ly - 0.75], [-0.17, ly - 2.1], [0, ly - 2.35], [0.17, ly - 2.1], [0.1, ly - 0.75]], k.dasi, 0.1);

  for (const part of A.parts) B.parts.push({ polys: part.polys.map((q) => ({ mat: q.mat, pts: q.pts.map(esa) })) });

  // barang yang dipegang & perabot
  const tangan = ['R', 'L'].map((s) => {
    const t = tulang[`tangan.${s}`];
    const d = tulang[`bawah.${s}`];
    const a = V(...data.sendi[`tangan.${s}`][1]).sub(V(...data.sendi[`tangan.${s}`][0])).applyQuaternion(d.q).multiplyScalar(0.7);
    return esa(t.posisi.clone().add(a));
  });
  const kiri = tangan[1];
  const tilt = V(0, 0.55, 1).normalize();
  const papan = (c, w, h, t, mat, kertas) => {
    const uy = V(0, 0, 0).crossVectors(tilt, X).normalize().negate();
    B.obox(c, X, uy, tilt, w / 2, h / 2, t / 2, mat);
    if (kertas) B.obox(c.clone().addScaledVector(tilt, t / 2 + 0.002), X, uy, tilt, w / 2 - 0.012, h / 2 - 0.02, 0.0015, kertas);
  };
  if (spec.item === 'clipboard') papan(kiri.clone().add(V(-0.05, -0.04, 0.02)), 0.23, 0.32, 0.008, '#9a6b3e', '#fbfbf7');
  if (spec.item === 'tablet') papan(tangan[0].clone().add(tangan[1]).multiplyScalar(0.5).add(V(0, -0.02, 0.02)), 0.25, 0.17, 0.009, '#1d2129', '#4a78b0');
  if (spec.item === 'berkas') B.obox(kiri.clone().add(V(-0.06, -0.02, 0.06)), X, Y, Z, 0.12, 0.008, 0.16, '#2f6fc0');
  if (spec.item === 'scanner') {
    const c = tangan[0].clone().add(V(0, -0.04, 0.02));
    B.box(c.clone().add(V(-0.04, -0.09, 0)), c.clone().add(V(0.04, 0.07, 0.05)), '#1d2129');
    B.box(c.clone().add(V(-0.03, -0.075, 0.05)), c.clone().add(V(0.03, -0.005, 0.053)), '#4a78b0');
    B.box(c.clone().add(V(-0.018, 0.02, -0.11)), c.clone().add(V(0.018, 0.06, 0)), '#f2b51d');
  }
  if (spec.item === 'laptop') B.obox(V(kiri.x + 0.04, kiri.y - 0.05, kiri.z + 0.02), X, Y, Z, 0.011, 0.165, 0.115, '#8a9098');
  if (spec.duduk) {
    const pinggul = esa(tulang['paha.L'].posisi);
    const dudukan = pinggul.z - 0.095;
    kursiKantor(B, 0, pinggul.y + 0.02, dudukan, dudukan + 0.5, 1);
    if (spec.meja) {
      const mz = (tangan[0].z + tangan[1].z) / 2 - 0.04;
      mejaLaci(B, 1.3, 0.65, mz, { y: -0.75 });
      laptop(B, 0, (tangan[0].y + tangan[1].y) / 2 - 0.08, mz);
    }
  }

  const model = new Model();
  model.addPolysFast(badan, 180); // lipatan tubuh tidak digambar sebagai garis
  // batas kulit/bibir/rambut juga tanpa garis
  for (const e of model.edges.values()) e.soft = true;
  const garis = new Set([k.kulit, '#b9776b', '#b0484a', k.rambut]);
  const tetangga = new Map();
  for (const f of model.faces.values()) for (let i = 0; i < f.loop.length; i++) {
    const eid = model.findEdge(f.loop[i], f.loop[(i + 1) % f.loop.length]).id;
    if (!tetangga.has(eid)) tetangga.set(eid, []);
    tetangga.get(eid).push(f.id);
  }
  for (const [eid, fs] of tetangga) {
    const mats = fs.map((id) => model.faces.get(id).mat);
    if (mats.length === 2 && mats[0] !== mats[1] && !mats.every((m) => garis.has(m))) delete model.edges.get(eid).soft;
  }
  model.addPolysFast(B.polys(), 50);
  const info = infoOrang({ opts, gender, peran, pose, H, seed, gaya: '3d', tinggiMata: (E.y - lantai) * skala });
  info.meta.halus = true;
  return { model, ...info };
}

// siluet: setiap bagian diproyeksikan ke bidang XZ (selubung cembung), berlapis tipis agar tidak bertumpuk
function flatten(parts, mat) {
  const out = [];
  parts.forEach((part, i) => {
    const pts = part.polys.flatMap((p) => p.pts).map((p) => [p.x, p.z]);
    const hull = convexHull(pts);
    if (hull.length < 3) return;
    const y = -0.0004 * (i % 60);
    out.push({ pts: hull.map(([x, z]) => new Vector3(x, y, z)), mat });
  });
  return out;
}

function convexHull(points) {
  const p = points.map((q) => [+q[0].toFixed(6), +q[1].toFixed(6)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 1e-12) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 1e-12) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// pilihan pose acak sesuai peran
export function randomPose(peran, r) {
  const p = PERAN.find((x) => x.id === peran) || PERAN[0];
  return r.pick(p.pose);
}

// ---------------- lampu ----------------
export const LAMPU = [
  { id: 'highbay', nama: 'Lampu high-bay (gudang)', lumen: 20000, tinggi: 9 },
  { id: 'panel', nama: 'Lampu panel 60×60 (kantor)', lumen: 3600, tinggi: 3 },
  { id: 'tabung', nama: 'Lampu tabung / batten 120 cm', lumen: 4000, tinggi: 4 },
];

export function buildLamp(opts = {}) {
  const jenis = LAMPU.find((l) => l.id === opts.jenis) || LAMPU[0];
  const t = opts.tinggi ?? jenis.tinggi;
  const B = new Builder();
  const nyala = 'lampu-nyala';
  const rumah = '#5d636b';
  let titik;
  if (jenis.id === 'highbay') {
    B.limb(new Vector3(0, 0, t + 0.62), new Vector3(0, 0, t + 0.3), 0.012, 0.012, rumah, 6, 0);
    B.loft([B.ring(new Vector3(0, 0, t + 0.3), Z, 0.11, 0.11, 12), B.ring(new Vector3(0, 0, t + 0.18), Z, 0.12, 0.12, 12)], rumah);
    B.loft([B.ring(new Vector3(0, 0, t + 0.18), Z, 0.13, 0.13, 12), B.ring(new Vector3(0, 0, t + 0.012), Z, 0.23, 0.23, 12)], '#c7ccd2', true, false);
    B.loft([B.ring(new Vector3(0, 0, t + 0.012), Z, 0.22, 0.22, 12), B.ring(new Vector3(0, 0, t), Z, 0.22, 0.22, 12)], nyala);
    titik = [0, 0, t - 0.05];
  } else if (jenis.id === 'panel') {
    B.box(new Vector3(-0.3, -0.3, t), new Vector3(0.3, 0.3, t + 0.03), '#e9ebee');
    B.box(new Vector3(-0.28, -0.28, t - 0.004), new Vector3(0.28, 0.28, t), nyala);
    titik = [0, 0, t - 0.03];
  } else {
    B.box(new Vector3(-0.62, -0.045, t), new Vector3(0.62, 0.045, t + 0.05), '#e9ebee');
    B.box(new Vector3(-0.6, -0.03, t - 0.02), new Vector3(0.6, 0.03, t), nyala);
    titik = [0, 0, t - 0.04];
  }
  // tiang tipis tak terlihat tidak dibuat; titik asal tetap di lantai sehingga lampu bisa ditempatkan dengan klik lantai
  const model = new Model();
  model.addPolysFast(B.polys(), 40);
  const lumen = opts.lumen ?? jenis.lumen;
  const suhu = opts.suhu ?? 5000;
  const meta = { jenis: 'lampu', tipe: jenis.id, lumen, suhu, tinggi: t, titik, pegangan: 'tengah', snap: 'kotak' };
  const nama = `${jenis.nama.split(' (')[0]} ${Math.round(lumen / 100) / 10} klm · ${t} m`;
  return { model, meta, nama };
}

// Pembuat rak palet selektif & blok tumpuk sebagai komponen. Satuan meter; X = panjang rak, Y = kedalaman, Z = tinggi.
import { Vector3 } from 'three';
import { Model } from './model.js';
import { balok as kotakP, palet as paletKayu, muatan as isiMuatan, jenisKe, matPalet } from './muatan.js';

// naikkan bila bentuk rak/barang berubah, agar berkas lama memakai bentuk baru saat ditaruh lagi
export const BENTUK = 4;

export const RACK_DEFAULTS = {
  bay: 1, // jumlah bay (ruang antar tiang) dalam satu rak
  panjangBay: 2.7, // panjang balok bersih (m)
  kedalaman: 1.1, // kedalaman rangka (m)
  paletPerBay: 2,
  // palet & barang (tinggi level dihitung dari sini, sama seperti cost model web)
  paletP: 1.2, // panjang palet (searah kedalaman rak)
  paletL: 1.0, // lebar palet (searah balok)
  tebalPalet: 0.15,
  tinggiBarang: 1.25, // tinggi barang di atas palet
  barangP: 0, // panjang barang (ke dalam rak); 0 = mengikuti palet
  barangL: 0, // lebar barang (sepanjang balok); 0 = mengikuti palet
  clearance: 0.15, // ruang bebas di atas barang sampai bawah balok
  tinggiBalok: 0.12, // tinggi profil balok
  lantaiDasar: true, // palet juga disimpan di lantai
  level: 4, // jumlah level balok (0 = sebanyak muat sampai tinggi maksimum)
  tinggiMaks: 0, // batas tinggi barang teratas, mis. bawah sprinkler/rangka atap (0 = tanpa batas)
  level1: 0, // tinggi atas balok pertama dari lantai (0 = otomatis)
  beamToBeam: '', // jarak atas balok ke atas balok berikutnya: kosong = otomatis, "1,6" = sama semua, "1,7;1,6;1,5" = per level
  tinggiTiang: 0, // 0 = otomatis (balok teratas + 0,5 m)
  underpass: '', // nomor bay underpass (terowongan lewat), mis. "3" atau "3;8"
  tinggiUnderpass: 4.2, // tinggi bebas di bawah balok underpass
  tampilkanPalet: true,
  jenisMuatan: 'campur', // lihat muatan.js
  jenisPalet: 'kayu',
  // nilai lama (berkas sebelum 0.8): tinggi tiang dipakai untuk membagi level sama rata
  tinggi: 0,
};

const TIANG = { x: 0.09, y: 0.07 }; // penampang tiang
const BALOK_Y = 0.05; // tebal balok

// ukuran & volume barang di atas satu palet (barangL/barangP 0 = seluas palet)
export function isiPalet(p) {
  const l = angka(p.barangL) > 0 ? angka(p.barangL) : angka(p.paletL);
  const d = angka(p.barangP) > 0 ? angka(p.barangP) : angka(p.paletP);
  const t = angka(p.tinggiBarang);
  return { l, d, t, cbm: l * d * t, total: angka(p.tebalPalet) + t };
}

export function angka(v, def = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : def;
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : def;
}

// daftar angka dari teks "1,6; 1,5" atau "1.6 1.5" (koma = desimal, pemisah = titik koma / spasi)
export function daftarAngka(t) {
  return String(t ?? '')
    .trim()
    .split(/[;\s]+/)
    .map((x) => angka(x, NaN))
    .filter((x) => Number.isFinite(x));
}
// bilangan bulat (nomor bay): koma juga boleh sebagai pemisah, mis. "3,8" atau "3;8"
export function daftarBulat(t) {
  return String(t ?? '')
    .trim()
    .split(/[;,\s]+/)
    .map((x) => parseInt(x, 10))
    .filter((x) => Number.isFinite(x));
}

// jarak antar beam yang dibutuhkan: palet + barang + ruang bebas + balok
export function butuhLevel(p) {
  return +(p.tebalPalet + p.tinggiBarang + p.clearance + p.tinggiBalok).toFixed(4);
}

// Isian palet/barang/clearance/balok berubah: level yang tadinya pas mengikuti kebutuhan baru,
// level yang lebih longgar dibiarkan, dan yang kurang dinaikkan sampai cukup.
export function sesuaikanLevel(tinggi, lantaiDasar, lama, baru) {
  return tinggi.map((h, i) => {
    if (!i && !lantaiDasar) return h; // di bawah beam pertama tidak ada palet
    return Math.abs(h - lama) < 0.0015 || !(h >= baru - 1e-6) ? baru : h;
  });
}

// ruang bebas nyata di atas barang tiap level (null = tidak ada palet di bawahnya)
export function ruangBebas(tinggi, p) {
  return tinggi.map((h, i) => (!i && !p.lantaiDasar ? null : +(h - p.tinggiBalok - p.tebalPalet - p.tinggiBarang).toFixed(4)));
}

// tinggi level: elevasi atas balok tempat palet diletakkan (tanpa lantai dasar)
export function hitungLevel(params) {
  const p = { ...RACK_DEFAULTS, ...params };
  const muatan = p.tebalPalet + p.tinggiBarang; // tinggi palet + barang
  const ruangLevel = muatan + p.clearance + p.tinggiBalok; // jarak balok ke balok otomatis
  const b2b = daftarAngka(p.beamToBeam).filter((x) => x > 0.2);
  const pitchKe = (i) => (b2b.length ? b2b[Math.min(i, b2b.length - 1)] : ruangLevel);
  const pertama = angka(p.level1) > 0 ? angka(p.level1) : p.lantaiDasar ? muatan + p.clearance + p.tinggiBalok : p.tinggiBalok + 0.15;
  const maks = angka(p.tinggiMaks);
  const elevasi = [];
  // berkas lama: tinggi tiang dibagi rata
  if (!params.tebalPalet && !params.tinggiBarang && angka(params.tinggi) > 0 && !b2b.length && !(angka(p.level1) > 0)) {
    const t = angka(params.tinggi) / (p.level + 1);
    for (let i = 1; i <= p.level; i++) elevasi.push(i * t);
    return { elevasi, ruangLevel: t, muatan, lama: true };
  }
  let z = pertama;
  const n = p.level > 0 ? p.level : 60;
  for (let i = 0; i < n; i++) {
    if (maks > 0 && z + muatan > maks + 1e-6) break;
    elevasi.push(+z.toFixed(4));
    z += pitchKe(i);
  }
  return { elevasi, ruangLevel, muatan, b2b: elevasi.slice(1).map((e, i) => +(e - elevasi[i]).toFixed(3)) };
}

export function buildRack(params) {
  const p = { ...RACK_DEFAULTS, ...params };
  const m = new Model();
  const v = (x, y, z) => new Vector3(x, y, z);
  const pitch = p.panjangBay + TIANG.x; // jarak antar rangka
  const panjang = p.bay * pitch + TIANG.x;
  const lv = hitungLevel(params);
  const elevasi = lv.elevasi;
  const top = elevasi.length ? elevasi[elevasi.length - 1] : 1;
  let tinggi = angka(p.tinggiTiang) > 0 ? angka(p.tinggiTiang) : lv.lama ? angka(params.tinggi) : top + 0.5;
  if (angka(p.tinggiMaks) > 0 && !(angka(p.tinggiTiang) > 0)) tinggi = Math.min(tinggi, Math.max(top + 0.1, angka(p.tinggiMaks)));
  tinggi = +tinggi.toFixed(3);
  const underpass = new Set(daftarBulat(p.underpass).filter((x) => x >= 1 && x <= p.bay));
  const bebas = angka(p.tinggiUnderpass, 4.2);

  const P = []; // semua poligon rak, dilas sekali di akhir
  const box = (a, b, mat) => kotakP(P, a.x, a.y, a.z, b.x, b.y, b.z, mat);
  // rangka: tiang berlubang, pengaku datar + silang, dan tapak
  const lubang = (x, y, s) => {
    for (let z = 0.2; z < tinggi - 0.08; z += 0.15) {
      const q = [v(x + 0.033, y, z), v(x + 0.057, y, z), v(x + 0.057, y, z + 0.055), v(x + 0.033, y, z + 0.055)];
      P.push({ pts: s < 0 ? q : q.reverse(), mat: 'rak-lubang' });
    }
  };
  const datar = [0.15];
  while (datar[datar.length - 1] + 1.8 < tinggi - 0.1) datar.push(datar[datar.length - 1] + 1.2);
  datar.push(tinggi - 0.1);
  const ya = TIANG.y;
  const yb = p.kedalaman - TIANG.y;
  for (let j = 0; j <= p.bay; j++) {
    const x = j * pitch;
    box(v(x, 0, 0), v(x + TIANG.x, TIANG.y, tinggi), 'rak-biru');
    box(v(x, p.kedalaman - TIANG.y, 0), v(x + TIANG.x, p.kedalaman, tinggi), 'rak-biru');
    lubang(x, -0.001, -1);
    lubang(x, p.kedalaman + 0.001, 1);
    for (const [y0, y1] of [[0, 0.12], [p.kedalaman - 0.12, p.kedalaman]]) box(v(x, y0 - 0.001, 0), v(x + TIANG.x, y1 + 0.001, 0.008), 'abu-tua');
    datar.forEach((z, i) => {
      box(v(x + 0.025, ya, z), v(x + TIANG.x - 0.025, yb, z + 0.04), 'rak-biru');
      if (i + 1 >= datar.length) return;
      const [p0, p1] = i % 2 ? [yb, ya] : [ya, yb];
      const z1 = datar[i + 1];
      const prisma = (xx) => [v(xx, p0, z + 0.04), v(xx, p1, z1 - 0.045), v(xx, p1, z1), v(xx, p0, z + 0.085)];
      const a = prisma(x + 0.028);
      const b = prisma(x + TIANG.x - 0.028);
      P.push({ pts: a, mat: 'rak-biru' }, { pts: [...b].reverse(), mat: 'rak-biru' });
      for (let k = 0; k < 4; k++) P.push({ pts: [a[k], b[k], b[(k + 1) % 4], a[(k + 1) % 4]], mat: 'rak-biru' });
    });
  }
  let posisi = 0;
  let hilang = 0; // posisi palet yang tidak ada karena underpass
  const celah = 0.1;
  const lebar = Math.min(p.paletL, (p.panjangBay - celah * (p.paletPerBay + 1)) / p.paletPerBay);
  const dalam = Math.min(p.paletP, p.kedalaman + 0.2);
  const yOff = (p.kedalaman - dalam) / 2;
  const palet = (x0, z) => {
    for (let k = 0; k < p.paletPerBay; k++) {
      const sisa = p.panjangBay - lebar * p.paletPerBay;
      const gap = sisa / (p.paletPerBay + 1);
      const px = x0 + gap + k * (lebar + gap);
      const z0 = z; // tepat di atas balok / lantai supaya jarak yang diukur sama dengan isiannya
      const z1 = z + p.tebalPalet;
      if (p.tampilkanPalet) {
        if (p.jenisMuatan === 'polos') box(v(px, yOff, z0), v(px + lebar, yOff + dalam, z1), matPalet(p.jenisPalet));
        else paletKayu(P, px, yOff, z0, lebar, dalam, p.tebalPalet, matPalet(p.jenisPalet));
        // ukuran barang sendiri (di tengah palet); boleh menjorok dari palet selama tidak menabrak barang sebelah
        const slot = (p.panjangBay - 0.02 * (p.paletPerBay + 1)) / p.paletPerBay;
        const bl = angka(p.barangL) > 0 ? Math.min(angka(p.barangL), slot) : lebar;
        const bp = angka(p.barangP) > 0 ? Math.min(angka(p.barangP), p.kedalaman + 0.3) : dalam;
        const cx = px + lebar / 2;
        const cy = yOff + dalam / 2;
        isiMuatan(P, jenisKe(p.jenisMuatan, posisi), cx - bl / 2, cy - bp / 2, z1, cx + bl / 2, cy + bp / 2, z1 + Math.max(0.1, p.tinggiBarang));
      }
      posisi++;
    }
  };
  for (let j = 0; j < p.bay; j++) {
    const x0 = j * pitch + TIANG.x;
    const x1 = x0 + p.panjangBay;
    const up = underpass.has(j + 1);
    const balok = (zTop, mat = 'rak-oranye') => {
      box(v(x0, 0, zTop - p.tinggiBalok), v(x1, BALOK_Y, zTop), mat);
      box(v(x0, p.kedalaman - BALOK_Y, zTop - p.tinggiBalok), v(x1, p.kedalaman, zTop), mat);
      // konektor beam menempel di muka tiang
      for (const [y, s] of [[-0.002, -1], [p.kedalaman + 0.002, 1]]) {
        for (const [xa, xb] of [[x0 - 0.065, x0 + 0.035], [x1 - 0.035, x1 + 0.065]]) {
          const za = zTop - p.tinggiBalok - 0.04;
          const q = [v(xa, y, za), v(xb, y, za), v(xb, y, zTop + 0.02), v(xa, y, zTop + 0.02)];
          P.push({ pts: s < 0 ? q : q.reverse(), mat });
        }
      }
    };
    if (p.lantaiDasar) {
      if (up) hilang += p.paletPerBay;
      else palet(x0, 0);
    }
    let adaUp = false;
    for (const z of elevasi) {
      // di bay underpass, level di bawah tinggi bebas ditiadakan
      if (up && z - p.tinggiBalok < bebas - 1e-6) {
        hilang += p.paletPerBay;
        continue;
      }
      if (up && !adaUp && z - p.tinggiBalok < bebas + 0.3) adaUp = true;
      balok(z);
      palet(x0, z);
    }
    if (up && !adaUp) balok(bebas + p.tinggiBalok, 'marka-kuning'); // balok pelindung di atas terowongan
  }
  m.addPolysFast(P);
  const tingkat = elevasi.length + (p.lantaiDasar ? 1 : 0);
  const meta = {
    jenis: 'rak',
    bentuk: BENTUK,
    ...p,
    level: elevasi.length,
    tinggi,
    elevasi,
    beamToBeamHitung: lv.b2b || [],
    ruangLevel: +lv.ruangLevel.toFixed(3),
    bayUnderpass: [...underpass].sort((a, b) => a - b),
    posisiHilang: hilang,
    panjangTotal: +panjang.toFixed(3),
    posisiPalet: p.bay * p.paletPerBay * tingkat - hilang,
  };
  const up = underpass.size ? `, underpass bay ${[...underpass].join(',')}` : '';
  const nama = `Rak ${fmt(panjang)}×${fmt(p.kedalaman)}×${fmt(tinggi)} m (${p.bay} bay, ${tingkat} tingkat${up})`;
  return { model: m, meta, nama };
}

// Blok tumpuk: satu lajur = palet berjajar ke dalam (dalam) × ditumpuk (tingkat). X = lebar palet, Y = ke dalam.
export const BLOK_DEFAULTS = {
  paletP: 1.2, // panjang palet (ke dalam lajur)
  paletL: 1.0, // lebar palet (sepanjang gang)
  tebalPalet: 0.15,
  tinggiBarang: 1.2,
  tingkat: 3, // jumlah tumpukan
  dalam: 5, // palet ke dalam per lajur
  celahSamping: 0.1, // celah antar lajur
  celahDepan: 0.05, // celah antar palet dalam satu lajur
  tinggiMaks: 0,
  jenisMuatan: 'campur',
  jenisPalet: 'kayu',
};

export function tingkatBlok(params) {
  const p = { ...BLOK_DEFAULTS, ...params };
  const satu = p.tebalPalet + p.tinggiBarang;
  let t = Math.max(1, Math.round(p.tingkat));
  if (angka(p.tinggiMaks) > 0) t = Math.max(1, Math.min(t, Math.floor((angka(p.tinggiMaks) + 1e-6) / satu)));
  return t;
}

export function buildBlockLane(params) {
  const p = { ...BLOK_DEFAULTS, ...params };
  const m = new Model();
  const t = tingkatBlok(p);
  const satu = p.tebalPalet + p.tinggiBarang;
  const P = [];
  for (let i = 0; i < p.dalam; i++) {
    const y0 = i * (p.paletP + p.celahDepan);
    for (let k = 0; k < t; k++) {
      const z0 = k * satu + 0.001;
      if (p.jenisMuatan === 'polos') kotakP(P, 0, y0, z0, p.paletL, y0 + p.paletP, z0 + p.tebalPalet, matPalet(p.jenisPalet));
      else paletKayu(P, 0, y0, z0, p.paletL, p.paletP, p.tebalPalet, matPalet(p.jenisPalet));
      isiMuatan(P, jenisKe(p.jenisMuatan, i), 0, y0, z0 + p.tebalPalet, p.paletL, y0 + p.paletP, z0 + satu - 0.003); // celah 3 mm agar bidang tidak berimpit
    }
  }
  m.addPolysFast(P);
  const meta = { jenis: 'blok', ...p, tingkat: t, posisiPalet: p.dalam * t, panjangLajur: +(p.dalam * (p.paletP + p.celahDepan) - p.celahDepan).toFixed(3) };
  const nama = `Blok tumpuk ${p.dalam} dalam × ${t} tingkat (palet ${fmt(p.paletL)}×${fmt(p.paletP)} m)`;
  return { model: m, meta, nama };
}

// Kolom / pilar bangunan
export function buildColumn({ lebar = 0.5, tebal = 0.5, tinggi = 10 } = {}) {
  const m = new Model();
  m.addBox(new Vector3(-lebar / 2, -tebal / 2, 0), new Vector3(lebar / 2, tebal / 2, tinggi), 'beton');
  return { model: m, meta: { jenis: 'kolom', lebar, tebal, tinggi }, nama: `Kolom ${fmt(lebar)}×${fmt(tebal)}×${fmt(tinggi)} m` };
}

function fmt(v) {
  return (Math.round(v * 100) / 100).toLocaleString('id-ID');
}

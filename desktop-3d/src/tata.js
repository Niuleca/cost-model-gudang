// Penata otomatis area gudang: baris rak massal & blok tumpuk yang menyesuaikan kolom/pilar.
// Bekerja di bidang denah (X, Y). u = arah sepanjang baris, v = arah melintang (antar baris).
// Fungsi di sini murni (tanpa three.js / DOM) agar mudah diuji.

const TIANG = 0.09;
const EPS = 1e-6;

export const TATA_DEFAULTS = {
  arah: 'X', // baris sejajar sumbu X atau Y
  konfig: 'b2b', // b2b = dua baris saling membelakangi; tunggal = satu baris per lorong
  tepiTunggal: true, // baris tunggal menempel di kedua tepi area (dinding)
  lorong: 3.3, // lebar gangway / lorong kerja, muka rak ke muka rak (umumnya 3,3 / 3,4 / 3,5)
  celah: 0.3, // row spacer: celah antar baris back-to-back (umumnya 0,3 / 0,5; di pilar mengikuti pilar)
  jarakTepi: 0.2, // jarak bebas dari tepi area di sisi melintang (dinding)
  jarakUjung: 1.0, // jarak bebas ujung baris (sepanjang baris)
  gangTiap: 0, // gang potong (cross aisle) tiap N bay / lajur (0 = tidak ada)
  lebarGang: 3.0,
  underpassTiap: 0, // satu bay underpass tiap N bay (0 = tidak ada); hanya untuk rak
  hindari: true, // hindari kolom/dinding/benda di area
  jarakKolom: 0.1, // kelonggaran dari kolom/benda
  modeKolom: 'otomatis', // otomatis | celah | potong
};

// ---------- geometri sederhana ----------
const tumpang = (a0, a1, b0, b1) => a0 < b1 - EPS && b0 < a1 - EPS;

// obstacle dunia -> uv
export function keUV(r, arah) {
  return arah === 'Y' ? { u0: r.y0, u1: r.y1, v0: r.x0, v1: r.x1, kecil: r.kecil } : { u0: r.x0, u1: r.x1, v0: r.y0, v1: r.y1, kecil: r.kecil };
}
// persegi uv -> dunia
export function keDunia(r, arah) {
  return arah === 'Y' ? { x0: r.v0, x1: r.v1, y0: r.u0, y1: r.u1 } : { x0: r.u0, x1: r.u1, y0: r.v0, y1: r.v1 };
}

// selang bebas [a, b] dikurangi selang-selang terhalang
export function kurangiSelang(a, b, blok) {
  let bebas = [[a, b]];
  for (const [c, d] of blok) {
    const next = [];
    for (const [p, q] of bebas) {
      if (d <= p + EPS || c >= q - EPS) next.push([p, q]);
      else {
        if (c > p + EPS) next.push([p, c]);
        if (d < q - EPS) next.push([d, q]);
      }
    }
    bebas = next;
  }
  return bebas;
}

// ---------- susunan baris melintang ----------
// Menghasilkan baris: { v, d, hadap } dengan hadap = +1 (lorong di sisi v besar) / -1 (lorong di sisi v kecil).
// pilar: [{c, w}] posisi tengah & lebar kolom di arah v (untuk mode "celah").
// geser: baris setelah baris tepi digeser sejauh ini (baris tepi tetap menempel dinding).
// maju: [awal, akhir] jarak baris tepi dari dinding bila di dinding itu ada penghalang (tiang dinding, panel).
export function susunBaris({ v0, v1, d, celah, lorong, konfig, tepiTunggal, pilar = [], modeCelah = false, jarakKolom = 0.1, geser = 0, maju = [0, 0] }) {
  const rows = [];
  let y = v0 + (tepiTunggal ? maju[0] : 0);
  const end = v1 - (tepiTunggal ? maju[1] : 0);
  const muat = (a, b) => b <= end + EPS && a >= v0 - EPS;
  if (tepiTunggal && muat(y, y + d)) {
    rows.push({ v: y, d, hadap: +1 });
    y += d + lorong;
  }
  y += geser;
  // tepi = dinding: baris luar pasangan terakhir harus tetap punya gangway, kalau tidak paletnya tak terjangkau
  const perluLorong = tepiTunggal ? lorong : 0;
  if (konfig === 'b2b') {
    for (let guard = 0; guard < 2000; guard++) {
      let fw = celah;
      let yy = y;
      if (modeCelah && pilar.length) {
        // kolom yang jatuh di modul ini diletakkan di celah back-to-back: modul digeser maju (lorong melebar)
        const span1 = yy + 2 * d + celah;
        const p = pilar.find((q) => q.c + q.w / 2 > yy - EPS && q.c - q.w / 2 < span1 + EPS);
        if (p) {
          const lebar = Math.max(celah, p.w + 2 * jarakKolom);
          const y2 = p.c - lebar / 2 - d;
          if (y2 >= yy - EPS && muat(y2, y2 + 2 * d + lebar + perluLorong)) {
            yy = y2;
            fw = lebar;
          }
        }
      }
      if (!muat(yy, yy + 2 * d + fw + perluLorong)) break;
      rows.push({ v: yy, d, hadap: -1 });
      rows.push({ v: yy + d + fw, d, hadap: +1 });
      y = yy + 2 * d + fw + lorong;
    }
  } else {
    for (let guard = 0; guard < 4000; guard++) {
      if (!muat(y, y + d)) break;
      rows.push({ v: y, d, hadap: +1 });
      y += d + lorong;
    }
  }
  if (tepiTunggal && konfig === 'b2b') {
    // baris tunggal di tepi akhir, menempel dinding
    const yv = end - d;
    const last = rows[rows.length - 1];
    const minV = last ? last.v + last.d + lorong : v0;
    if (yv >= minV - EPS) rows.push({ v: yv, d, hadap: -1 });
  }
  return rows;
}

// lebar gangway & row spacer yang benar-benar terjadi antar baris (muka rak ke muka rak)
export function ukurJarak(rows) {
  const r = [...rows].sort((a, b) => a.v - b.v);
  const gangway = [];
  const spacer = [];
  for (let i = 1; i < r.length; i++) {
    const g = +(r[i].v - r[i - 1].v - r[i - 1].d).toFixed(3);
    (r[i - 1].hadap < 0 && r[i].hadap > 0 ? spacer : gangway).push(g);
  }
  return { gangway, spacer };
}

// kolom/benda yang berada di lorong kerja (menghalangi forklift) -> dihindari sebisa mungkin
function kolomDiLorong(rows, lorong, uA, uB, obs, kel) {
  const band = new Map();
  for (const r of rows) {
    const a = r.hadap > 0 ? r.v + r.d : r.v - lorong;
    band.set(a.toFixed(3), [a, a + lorong]);
  }
  let n = 0;
  for (const o of obs) {
    if (!tumpang(o.u0, o.u1, uA, uB)) continue;
    for (const [a, b] of band.values()) if (tumpang(o.v0 - kel, o.v1 + kel, a + 0.05, b - 0.05)) {
      n++;
      break;
    }
  }
  return n;
}
// hasil sama banyak: pilih yang sisa ruangnya terkumpul di satu gangway (berguna untuk jalur pejalan kaki)
const terlebar = (r) => Math.max(0, ...r.gangway);
const lebihBaik = (r, best) =>
  r.diLorong < best.diLorong || (r.diLorong === best.diLorong && (r.total > best.total + EPS || (r.total > best.total - EPS && terlebar(r) > terlebar(best) + 1e-3)));

// baris tepi menempel dinding; bila terhalang tiang dinding/benda, dicoba juga maju sedikit (paling jauh 0,8 m)
function pilihanTepi(A, o, d, obs) {
  const kena = (a, b) => o.tepiTunggal && obs.some((h) => tumpang(h.u0, h.u1, A.u0, A.u1) && tumpang(h.v0 - o.jarakKolom, h.v1 + o.jarakKolom, a, b));
  const awal = kena(A.v0 + o.jarakTepi, A.v0 + o.jarakTepi + d);
  const akhir = kena(A.v1 - o.jarakTepi - d, A.v1 - o.jarakTepi);
  return [0, ...(awal || akhir ? [0.2, 0.4, 0.6, 0.8] : [])].map((m) => [awal ? m : 0, akhir ? m : 0]);
}

// ---------- isi baris sepanjang u ----------
// blokU: selang u yang dipakai (sudah dipotong gang potong), obs: halangan uv
function selangBaris(row, u0, u1, obs, kel) {
  const blk = [];
  for (const o of obs) if (tumpang(row.v, row.v + row.d, o.v0 - kel, o.v1 + kel)) blk.push([o.u0 - kel, o.u1 + kel]);
  blk.sort((a, b) => a[0] - b[0]);
  return kurangiSelang(u0, u1, blk);
}

function selangGang(u0, u1, unit, tiap, lebar, tambahan = 0) {
  if (!(tiap > 0)) return [[u0, u1]];
  const out = [];
  let a = u0;
  const panjang = tiap * unit + tambahan;
  while (a < u1 - EPS) {
    out.push([a, Math.min(u1, a + panjang)]);
    a += panjang + lebar;
  }
  return out;
}

const potong = (A, B) => {
  const out = [];
  for (const [a, b] of A) for (const [c, d] of B) {
    const p = Math.max(a, c);
    const q = Math.min(b, d);
    if (q > p + EPS) out.push([p, q]);
  }
  return out;
};

// ---------- rak massal ----------
// spek: { pitch (panjang balok + tiang), kedalaman, posBay, posBayUp }
// area: {x0,y0,x1,y1}; halangan: [{x0,y0,x1,y1,kecil}]
export function tataRak(area, spek, opsi = {}, halangan = []) {
  const o = { ...TATA_DEFAULTS, ...opsi };
  const A = keUV(area, o.arah);
  const obs = o.hindari ? halangan.map((h) => keUV(h, o.arah)) : [];
  const d = spek.kedalaman;
  const pitch = spek.pitch;
  const pilar = obs.filter((h) => h.kecil).map((h) => ({ c: (h.v0 + h.v1) / 2, w: h.v1 - h.v0 })).sort((a, b) => a.c - b.c);
  const coba = (geser, offU, modeCelah, maju) => {
    const rows = susunBaris({ v0: A.v0 + o.jarakTepi, v1: A.v1 - o.jarakTepi, d, celah: o.celah, lorong: o.lorong, konfig: o.konfig, tepiTunggal: o.tepiTunggal, pilar, modeCelah, jarakKolom: o.jarakKolom, geser, maju });
    const uA = A.u0 + o.jarakUjung + offU;
    const uB = A.u1 - o.jarakUjung;
    const gang = selangGang(uA, uB, pitch, o.gangTiap, o.lebarGang, TIANG);
    const rak = [];
    let total = 0;
    for (const row of rows) {
      const bebas = potong(selangBaris(row, uA, uB, obs, o.jarakKolom), gang);
      for (const [a0, b] of bebas) {
        // ada underpass: potongan baris mengikuti pembagian bay yang sama agar terowongannya lurus
        const a = o.underpassTiap > 0 && !(o.gangTiap > 0) ? uA + Math.ceil((a0 - uA) / pitch - 1e-4) * pitch : a0;
        const nb = Math.floor((b - a - TIANG + EPS) / pitch);
        if (nb < 1) continue;
        const up = [];
        if (o.underpassTiap > 0) {
          for (let i = 0; i < nb; i++) {
            const g = Math.round((a + i * pitch - uA) / pitch);
            if ((g + 1) % (o.underpassTiap + 1) === 0 && i > 0 && i < nb - 1) up.push(i + 1);
          }
        }
        const pos = nb * spek.posBay - up.length * (spek.posBay - spek.posBayUp);
        total += pos;
        rak.push({ u0: a, u1: a + nb * pitch + TIANG, v0: row.v, v1: row.v + d, bay: nb, underpass: up, hadap: row.hadap, posisi: pos });
      }
    }
    return { rak, total, rows: rows.length, ...ukurJarak(rows), mode: modeCelah ? 'celah' : 'potong', diLorong: kolomDiLorong(rows, o.lorong, uA, uB, obs, o.jarakKolom) };
  };
  let best = coba(0, 0, false);
  if (obs.length) {
    const modul = o.konfig === 'b2b' ? 2 * d + o.celah + o.lorong : d + o.lorong;
    const modes = o.modeKolom === 'celah' ? [true] : o.modeKolom === 'potong' ? [false] : [false, true];
    if (o.modeKolom === 'celah') best = coba(0, 0, true);
    for (const maju of pilihanTepi(A, o, d, obs)) {
      for (const mc of modes) {
        for (let ov = 0; ov < modul - EPS; ov += 0.1) {
          for (let ou = 0; ou < pitch - EPS; ou += 0.15) {
            const r = coba(+ov.toFixed(3), +ou.toFixed(3), mc, maju);
            if (lebihBaik(r, best)) best = r;
          }
        }
      }
    }
  }
  best.rak.forEach((r) => Object.assign(r, keDunia(r, o.arah), { arah: o.arah }));
  return best;
}

// ---------- blok tumpuk ----------
// spek: { paletL, paletP, celahSamping, celahDepan, dalam, tingkat }
export function tataBlok(area, spek, opsi = {}, halangan = []) {
  const o = { ...TATA_DEFAULTS, celah: 0.2, ...opsi };
  const A = keUV(area, o.arah);
  const obs = o.hindari ? halangan.map((h) => keUV(h, o.arah)) : [];
  const langkahV = spek.paletP + spek.celahDepan;
  const d = spek.dalam * langkahV - spek.celahDepan;
  const lebarLajur = spek.paletL + spek.celahSamping;
  const kel = o.jarakKolom;
  const coba = (geser, offU, maju) => {
    const rows = susunBaris({ v0: A.v0 + o.jarakTepi, v1: A.v1 - o.jarakTepi, d, celah: o.celah, lorong: o.lorong, konfig: o.konfig, tepiTunggal: o.tepiTunggal, geser, maju });
    const uA = A.u0 + o.jarakUjung + offU;
    const uB = A.u1 - o.jarakUjung;
    const gang = selangGang(uA, uB, lebarLajur, o.gangTiap, o.lebarGang, -spek.celahSamping);
    const lajur = [];
    let total = 0;
    for (const row of rows) {
      for (const [a, b] of gang) {
        for (let u = a; u + spek.paletL <= b + EPS; u += lebarLajur) {
          // isi dari sisi lorong ke dalam; berhenti di palet pertama yang menabrak
          let k = 0;
          for (; k < spek.dalam; k++) {
            const s0 = row.hadap > 0 ? row.v + d - (k + 1) * langkahV + spek.celahDepan : row.v + k * langkahV;
            const s1 = s0 + spek.paletP;
            if (obs.some((h) => tumpang(u, u + spek.paletL, h.u0 - kel, h.u1 + kel) && tumpang(s0, s1, h.v0 - kel, h.v1 + kel))) break;
          }
          if (k < 1) continue;
          const panjang = k * langkahV - spek.celahDepan;
          const v0 = row.hadap > 0 ? row.v + d - panjang : row.v;
          total += k * spek.tingkat;
          lajur.push({ u0: u, u1: u + spek.paletL, v0, v1: v0 + panjang, dalam: k, hadap: row.hadap, posisi: k * spek.tingkat });
        }
      }
    }
    return { lajur, total, rows: rows.length, ...ukurJarak(rows), diLorong: kolomDiLorong(rows, o.lorong, uA, uB, obs, kel) };
  };
  let best = coba(0, 0);
  if (obs.length) {
    const modul = o.konfig === 'b2b' ? 2 * d + o.celah + o.lorong : d + o.lorong;
    for (const maju of pilihanTepi(A, o, d, obs)) {
      for (let ov = 0; ov < modul - EPS; ov += 0.1) {
        for (let ou = 0; ou < lebarLajur - EPS; ou += 0.1) {
          const r = coba(+ov.toFixed(3), +ou.toFixed(3), maju);
          if (lebihBaik(r, best)) best = r;
        }
      }
    }
  }
  best.lajur.forEach((r) => Object.assign(r, keDunia(r, o.arah), { arah: o.arah }));
  return best;
}

// arah sumbu y lokal (ke dalam lajur / kedalaman rak) dalam koordinat dunia
export function arahDalam(arah, hadap) {
  // lajur blok: y lokal mengarah menjauh dari lorong
  const s = hadap > 0 ? -1 : 1;
  return arah === 'Y' ? { x: s, y: 0 } : { x: 0, y: s };
}

// matriks (kolom-utama, 16 angka) untuk benda berukuran lokal [0,lx]×[0,ly] yang menempati persegi dunia r,
// dengan sumbu y lokal searah ey (rotasi murni, tanpa cermin)
export function matriksKotak(r, ey) {
  const ex = { x: ey.y, y: -ey.x };
  const pojok = [
    [r.x0, r.y0],
    [r.x1, r.y0],
    [r.x0, r.y1],
    [r.x1, r.y1],
  ];
  // pilih pojok minimum terhadap ex lalu ey
  let o = null;
  for (const [x, y] of pojok) {
    const a = x * ex.x + y * ex.y;
    const b = x * ey.x + y * ey.y;
    if (!o || a < o.a - EPS || (Math.abs(a - o.a) < EPS && b < o.b - EPS)) o = { a, b, x, y };
  }
  return [ex.x, ex.y, 0, 0, ey.x, ey.y, 0, 0, 0, 0, 1, 0, o.x, o.y, 0, 1];
}

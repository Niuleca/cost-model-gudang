// Nama tulang ringkas dan wilayah pakaian pada data tubuh (src/data/tubuh.js).
import { Vector3, Quaternion } from 'three';
export const TULANG = ['badan', 'leher', 'kepala', 'paha.L', 'betis.L', 'kaki.L', 'lengan.L', 'bawah.L', 'tangan.L', 'paha.R', 'betis.R', 'kaki.R', 'lengan.R', 'bawah.R', 'tangan.R'];
export const WILAYAH = ['kepala', 'bibir', 'rambut', 'leher', 'kemeja', 'plaket', 'rompi', 'pita', 'lenganAtas', 'lenganBawah', 'tangan', 'sabuk', 'celana'];

const INDUK = { paha: 'badan', betis: 'paha', kaki: 'betis', lengan: 'badan', bawah: 'lengan', tangan: 'bawah', leher: 'badan', kepala: 'leher', badan: null };

// data = satu tubuh dari data/tubuh.js; arah = { 'paha.L': Vector3, ... } dalam kerangka aset (Y ke atas, muka +Z)
export function posekan(data, arah) {
  const pose = {};
  const cari = (nama) => {
    if (pose[nama]) return pose[nama];
    const [dasar, sisi] = nama.split('.');
    const induk = INDUK[dasar];
    const P = induk ? cari(['badan', 'leher', 'kepala'].includes(induk) ? induk : `${induk}.${sisi}`) : null;
    const kepala = new Vector3(...data.sendi[nama][0]);
    const ekor = new Vector3(...data.sendi[nama][1]);
    let q = P ? P.q.clone() : new Quaternion();
    const posisi = P ? kepala.clone().sub(P.kepala).applyQuaternion(P.q).add(P.posisi) : kepala.clone();
    if (dasar === 'kaki') q = new Quaternion(); // telapak tetap rata
    else if (arah[nama]) {
      const kini = ekor.sub(kepala).normalize().applyQuaternion(q);
      q.premultiply(new Quaternion().setFromUnitVectors(kini, arah[nama].clone().normalize()));
    }
    return (pose[nama] = { q, kepala, posisi });
  };
  TULANG.forEach(cari);
  const titik = [];
  const t = new Vector3();
  for (let i = 0; i < data.w.length; i++) {
    const p = new Vector3(data.v[i * 3], data.v[i * 3 + 1], data.v[i * 3 + 2]);
    const n = new Vector3(data.n[i * 3], data.n[i * 3 + 1], data.n[i * 3 + 2]);
    const hp = new Vector3(), hn = new Vector3();
    for (const [b, w] of data.w[i]) {
      const x = pose[TULANG[b]];
      hp.addScaledVector(t.copy(p).sub(x.kepala).applyQuaternion(x.q).add(x.posisi), w / 100);
      hn.addScaledVector(t.copy(n).applyQuaternion(x.q), w / 100);
    }
    titik.push({ p: hp, n: hn.normalize() });
  }
  return { titik, pose };
}

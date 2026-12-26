// Perhitungan bentuk untuk alat gambar (tanpa antarmuka): busur, persegi miring, garis bebas, ikuti jalur.
import { Vector3 } from 'three';

// busur dengan pusat c, dari titik a sejauh `sudut` radian berputar pada sumbu n
export function busurPusat(c, a, n, sudut, segmen) {
  const r = a.clone().sub(c);
  const out = [];
  for (let i = 0; i <= segmen; i++) out.push(c.clone().add(r.clone().applyAxisAngle(n, (sudut * i) / segmen)));
  return out;
}

// sudut bertanda dari arah a ke arah b pada sumbu n (radian, -PI..PI)
export function sudutAntara(a, b, n) {
  return Math.atan2(n.dot(new Vector3().crossVectors(a, b)), a.dot(b));
}

// busur melalui tiga titik: mulai p0, lewat p1, berakhir p2. Segaris -> garis lurus.
export function busurTigaTitik(p0, p1, p2, segmen) {
  const a = p1.clone().sub(p0);
  const b = p2.clone().sub(p0);
  const axb = new Vector3().crossVectors(a, b);
  const d = 2 * axb.lengthSq();
  if (d < 1e-12) return [p0.clone(), p2.clone()];
  const c = p0.clone().add(
    new Vector3()
      .crossVectors(axb, a).multiplyScalar(b.lengthSq())
      .add(new Vector3().crossVectors(b, axb).multiplyScalar(a.lengthSq()))
      .divideScalar(d),
  );
  const n = axb.normalize();
  const u = p0.clone().sub(c);
  const putar = (q) => (sudutAntara(u, q.clone().sub(c), n) + Math.PI * 2) % (Math.PI * 2);
  const t1 = putar(p1);
  let t2 = putar(p2);
  if (t2 < 1e-9) t2 = Math.PI * 2;
  const total = t1 <= t2 ? t2 : t2 - Math.PI * 2;
  return busurPusat(c, p0, n, total, segmen);
}

// persegi miring: sisi a->b, lalu lebar diukur tegak lurus sisi itu di bidang bernormal n
export function persegiMiring(a, b, q, n) {
  const u = b.clone().sub(a).normalize();
  const v = new Vector3().crossVectors(n, u).normalize();
  const lebar = q.clone().sub(b).dot(v);
  return [a.clone(), b.clone(), b.clone().addScaledVector(v, lebar), a.clone().addScaledVector(v, lebar)];
}

// sederhanakan garis bebas (Ramer–Douglas–Peucker)
export function sederhanakan(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0];
  const b = pts[pts.length - 1];
  const ab = b.clone().sub(a);
  const L = ab.lengthSq();
  let jauh = 0;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const t = L > 1e-12 ? Math.min(1, Math.max(0, pts[i].clone().sub(a).dot(ab) / L)) : 0;
    const d = pts[i].distanceTo(a.clone().addScaledVector(ab, t));
    if (d > jauh) {
      jauh = d;
      idx = i;
    }
  }
  if (jauh <= tol) return [a, b];
  return [...sederhanakan(pts.slice(0, idx + 1), tol).slice(0, -1), ...sederhanakan(pts.slice(idx), tol)];
}

// Sapukan profil (titik tertutup) menyusuri jalur. Sambungan sudut dipotong miring (mitre),
// jadi setiap bidang sisi tetap datar. Mengembalikan daftar cincin titik, satu per titik jalur.
export function sapukan(profil, jalur, tertutup = false) {
  const n = jalur.length;
  const arah = [];
  for (let i = 0; i < (tertutup ? n : n - 1); i++) arah.push(jalur[(i + 1) % n].clone().sub(jalur[i]).normalize());
  const miter = (masuk, keluar) => masuk.clone().add(keluar).normalize();
  // geser titik searah d sampai menyentuh bidang lewat o bernormal m
  const keBidang = (p, d, o, m) => {
    const k = d.dot(m);
    if (Math.abs(k) < 1e-6) return p.clone();
    return p.clone().addScaledVector(d, o.clone().sub(p).dot(m) / k);
  };
  const cincin = [];
  const awal = tertutup ? miter(arah[arah.length - 1], arah[0]) : arah[0];
  cincin.push(profil.map((p) => keBidang(p, arah[0], jalur[0], awal)));
  const akhir = tertutup ? n - 1 : n - 1;
  for (let i = 1; i <= akhir; i++) {
    const d = arah[i - 1];
    const m = i < arah.length ? miter(d, arah[i]) : d;
    cincin.push(cincin[i - 1].map((p) => keBidang(p, d, jalur[i], m)));
  }
  return cincin;
}

// urutkan garis-garis tersambung menjadi satu jalur. edges: [[idA, idB], ...]
export function rangkaiJalur(edges) {
  const tetangga = new Map();
  for (const [a, b] of edges) {
    if (!tetangga.has(a)) tetangga.set(a, []);
    if (!tetangga.has(b)) tetangga.set(b, []);
    tetangga.get(a).push(b);
    tetangga.get(b).push(a);
  }
  if ([...tetangga.values()].some((t) => t.length > 2)) return null; // bercabang
  const ujung = [...tetangga].find(([, t]) => t.length === 1);
  let cur = ujung ? ujung[0] : edges[0]?.[0];
  if (cur === undefined) return null;
  const jalur = [cur];
  const lewat = new Set();
  for (;;) {
    const next = tetangga.get(cur).find((x) => !lewat.has(cur + ':' + x));
    if (next === undefined) break;
    lewat.add(cur + ':' + next).add(next + ':' + cur);
    if (next === jalur[0]) return lewat.size / 2 === edges.length ? { ids: jalur, tertutup: true } : null;
    jalur.push(next);
    cur = next;
  }
  return jalur.length - 1 === edges.length ? { ids: jalur, tertutup: false } : null;
}

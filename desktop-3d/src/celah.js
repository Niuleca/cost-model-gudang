// Jarak bebas otomatis: dari satu permukaan yang ditunjuk, tegak lurus ke benda terdekat di depannya
// (mis. atas barang -> bawah beam, barang -> rak di seberang gangway, bawah beam -> lantai).
import * as THREE from 'three';

const TEMPEL = 0.002; // benda yang menempel (celah < 2 mm) tidak dihitung sebagai jarak
const KECIL = 4; // permukaan sampai 4 m diperiksa seluruh luasnya; yang lebih besar (lantai, dinding) hanya di titik kursor
const LUAS_MIN = 1e-4; // tumpang tindih di bawah 1 cm² = hanya bersinggungan di tepi

const matriks = (o, i) => {
  const M = o.matrixWorld.clone();
  if (o.isInstancedMesh && i !== undefined) {
    const I = new THREE.Matrix4();
    o.getMatrixAt(i, I);
    M.multiply(I);
  }
  return M;
};

// kotak batas setelah diubah matriks (T.elements kolom-utama), dibandingkan dengan kotak cari K = [u0,v0,h0,u1,v1,h1]
function kenaKotak(b, e, K) {
  const c = [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2];
  const s = [(b.max.x - b.min.x) / 2, (b.max.y - b.min.y) / 2, (b.max.z - b.min.z) / 2];
  for (let k = 0; k < 3; k++) {
    const m = e[k] * c[0] + e[k + 4] * c[1] + e[k + 8] * c[2] + e[k + 12];
    const r = Math.abs(e[k]) * s[0] + Math.abs(e[k + 4]) * s[1] + Math.abs(e[k + 8]) * s[2];
    if (m + r < K[k] || m - r > K[k + 3]) return false;
  }
  return true;
}

// panggil cb(a, b, c) untuk tiap segitiga yang mungkin berada di kotak K; titik sudah dalam koordinat T
function segitiga(geo, T, K, cb) {
  const pos = geo.attributes.position;
  if (!pos) return;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const e = T.elements;
  if (!kenaKotak(geo.boundingBox, e, K)) return;
  const v = (x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
  const uji = (a, b, c) => {
    for (let k = 0; k < 3; k++) if (Math.max(a[k], b[k], c[k]) < K[k] || Math.min(a[k], b[k], c[k]) > K[k + 3]) return;
    cb(a, b, c);
  };
  if (!geo.boundsTree && pos.count > 600 && geo.computeBoundsTree) geo.computeBoundsTree({ indirect: true });
  if (geo.boundsTree) {
    geo.boundsTree.shapecast({
      intersectsBounds: (box) => kenaKotak(box, e, K),
      intersectsTriangle: (t) => {
        uji(v(t.a.x, t.a.y, t.a.z), v(t.b.x, t.b.y, t.b.z), v(t.c.x, t.c.y, t.c.z));
        return false;
      },
    });
    return;
  }
  const idx = geo.index;
  const n = idx ? idx.count : pos.count;
  const at = (i) => { const j = idx ? idx.getX(i) : i; return v(pos.getX(j), pos.getY(j), pos.getZ(j)); };
  for (let i = 0; i + 2 < n; i += 3) uji(at(i), at(i + 1), at(i + 2));
}

const silang = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const luas = (P) => { let s = 0; for (let i = 1; i + 1 < P.length; i++) s += silang(P[0], P[i], P[i + 1]); return Math.abs(s) / 2; };

// potong poligon P dengan fungsi jarak f (>= 0 = di dalam)
function potong(P, f) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i];
    const b = P[(i + 1) % P.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

const isi = (t, x, y) => t.every((p, i) => silang(p, t[(i + 1) % 3], [x, y]) >= -1e-4); // t berlawanan arah jarum jam
const kunci = (p) => Math.round(p[0] * 1e3) + '|' + Math.round(p[1] * 1e3);

// permukaan yang ditunjuk: segitiga sebidang yang saling bersambung di sekitar titik (0,0)
function permukaan(geo, T) {
  const tri = [];
  segitiga(geo, T, [-KECIL, -KECIL, -1e-3, KECIL, KECIL, 1e-3], (a, b, c) => {
    if (Math.max(Math.abs(a[2]), Math.abs(b[2]), Math.abs(c[2])) > 1e-3 || Math.abs(silang(a, b, c)) < 1e-9) return;
    tri.push(silang(a, b, c) > 0 ? [a, b, c] : [a, c, b]);
  });
  const pakai = tri.filter((t) => isi(t, 0, 0));
  const ada = new Set(pakai);
  const titik = new Set(pakai.flatMap((t) => t.map(kunci)));
  for (let tambah = pakai.length > 0; tambah; ) {
    tambah = false;
    for (const t of tri) {
      if (ada.has(t) || !t.some((p) => titik.has(kunci(p)))) continue;
      ada.add(t);
      pakai.push(t);
      t.forEach((p) => titik.add(kunci(p)));
      tambah = true;
    }
  }
  return pakai;
}

// titik di dalam/tepi poligon cembung P yang paling dekat ke (0,0)
function terdekat(P) {
  if (luas(P) > 0) {
    const s = P.map((p, i) => silang(p, P[(i + 1) % P.length], [0, 0]));
    if (s.every((x) => x >= -1e-12) || s.every((x) => x <= 1e-12)) return [0, 0];
  }
  let best = null;
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length];
    const d = [b[0] - a[0], b[1] - a[1]];
    const l2 = d[0] ** 2 + d[1] ** 2;
    const t = l2 ? Math.min(1, Math.max(0, -(a[0] * d[0] + a[1] * d[1]) / l2)) : 0;
    const q = [a[0] + d[0] * t, a[1] + d[1] * t];
    if (!best || Math.hypot(...q) < Math.hypot(...best)) best = q;
  });
  return best;
}

// meshes: semua mesh yang tampak; ray: sinar dari kursor.
// Hasil: { a, b, jarak, normal, tepi } atau { a, normal, tepi, jarak: null } bila di depannya kosong; null bila tidak menunjuk benda.
export function jarakBebas(meshes, ray, maks = 200) {
  const rc = new THREE.Raycaster(ray.origin, ray.direction);
  rc.firstHitOnly = true;
  const hit = rc.intersectObjects(meshes, false)[0];
  if (!hit || !hit.face) return null;
  const M = matriks(hit.object, hit.instanceId);
  const n = hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(M)).normalize();
  if (n.dot(ray.direction) > 0) n.negate(); // selalu ke arah kita melihat
  const u = new THREE.Vector3(...(Math.abs(n.z) < 0.9 ? [0, 0, 1] : [1, 0, 0])).cross(n).normalize();
  const w = new THREE.Vector3().crossVectors(n, u);
  const F = new THREE.Matrix4().makeBasis(u, w, n).setPosition(hit.point);
  const Fi = F.clone().invert();
  const dunia = (p) => new THREE.Vector3(...p).applyMatrix4(F);

  // lurus dari titik kursor
  rc.set(hit.point.clone().addScaledVector(n, TEMPEL), n);
  rc.far = maks;
  const lurus = rc.intersectObjects(meshes, false)[0];
  let jarak = lurus ? lurus.distance + TEMPEL : Infinity;
  let letak = [0, 0];

  const S = permukaan(hit.object.geometry, Fi.clone().multiply(M));
  const semua = S.flat();
  const [u0, u1] = [Math.min(...semua.map((p) => p[0])), Math.max(...semua.map((p) => p[0]))];
  const [v0, v1] = [Math.min(...semua.map((p) => p[1])), Math.max(...semua.map((p) => p[1]))];
  const kecil = S.length && u1 - u0 <= KECIL && v1 - v0 <= KECIL;
  if (kecil) {
    // seluruh luas permukaan diperiksa: beam di tepi barang tetap ketemu walau kursor di tengah
    const tiap = (K, cb) => {
      for (const o of meshes) {
        if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) segitiga(o.geometry, Fi.clone().multiply(matriks(o, i)), K, cb);
        else segitiga(o.geometry, Fi.clone().multiply(o.matrixWorld), K, cb);
      }
    };
    // bagian yang tertutup benda yang menempel (mis. alas palet di atas beam): sisi lain benda itu bukan jarak bebas
    const kunciTri = (t) => t.map(kunci).sort().join('/');
    const sendiri = new Set(S.map(kunciTri));
    const tempel = [];
    tiap([u0, v0, -TEMPEL, u1, v1, TEMPEL], (a, b, c) => {
      if (Math.max(Math.abs(a[2]), Math.abs(b[2]), Math.abs(c[2])) > TEMPEL || Math.abs(silang(a, b, c)) < 1e-9 || sendiri.has(kunciTri([a, b, c]))) return;
      tempel.push(silang(a, b, c) > 0 ? [a, b, c] : [a, c, b]);
    });
    const tertutup = (x, y) => tempel.some((t) => isi(t, x, y));
    const terbuka = (P) => {
      if (!tempel.length) return true;
      const m = [0, 1].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length);
      return !tertutup(...m) || P.some((p) => !tertutup(p[0] + (m[0] - p[0]) * 0.05, p[1] + (m[1] - p[1]) * 0.05));
    };
    const K = [u0, v0, TEMPEL, u1, v1, Math.min(jarak, maks)];
    let d2 = jarak < Infinity ? 0 : Infinity;
    const periksa = (a, b, c) => {
      if (Math.min(a[2], b[2], c[2]) > K[5] + 1e-4) return;
      for (const t of S) {
        let P = potong([a, b, c], (p) => p[2] - TEMPEL);
        for (let i = 0; i < 3 && P.length; i++) P = potong(P, (p) => silang(t[i], t[(i + 1) % 3], p));
        if (P.length < 3 || luas(P) < LUAS_MIN) continue;
        const h = Math.min(...P.map((p) => p[2]));
        if (h > jarak + 1e-4 || !terbuka(P)) continue;
        const datar = Math.max(...P.map((p) => p[2])) - h < 1e-4;
        const q = datar ? terdekat(P) : P.find((p) => p[2] === h);
        const d = Math.hypot(q[0], q[1]);
        if (h < jarak - 1e-4 || d < d2) {
          jarak = h;
          letak = [q[0], q[1]];
          d2 = d;
          K[5] = h;
        }
      }
    };
    tiap(K, periksa);
  }

  // garis luar permukaan, untuk menandai bidang yang sedang diukur
  const sisi = new Map();
  if (kecil) {
    for (const t of S) t.forEach((p, i) => {
      const q = t[(i + 1) % 3];
      const k = [kunci(p), kunci(q)].sort().join('/');
      sisi.set(k, sisi.has(k) ? null : [dunia(p), dunia(q)]);
    });
  }
  const tepi = [...sisi.values()].filter(Boolean);
  const a = dunia([...letak, 0]);
  if (!(jarak < Infinity)) return { a, normal: n, tepi, jarak: null };
  jarak = +jarak.toFixed(5);
  return { a, b: a.clone().addScaledVector(n, jarak), jarak, normal: n, tepi };
}

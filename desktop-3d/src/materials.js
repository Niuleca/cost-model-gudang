// Pustaka warna & material. Tekstur digambar sendiri (prosedural) sehingga bekerja offline.
// id material disimpan di bidang (face.mat). Warna bebas memakai id "#rrggbb".
import * as THREE from 'three';

export const LIBRARY = [
  { grup: 'Warna', items: [
    { id: 'putih', nama: 'Putih', warna: '#f7f5f0' },
    { id: 'abu-muda', nama: 'Abu-abu muda', warna: '#c9cdd2' },
    { id: 'abu-tua', nama: 'Abu-abu tua', warna: '#5d636b' },
    { id: 'hitam', nama: 'Hitam', warna: '#24262a' },
    { id: 'merah', nama: 'Merah', warna: '#c8362e' },
    { id: 'oranye', nama: 'Oranye', warna: '#e8731e' },
    { id: 'kuning', nama: 'Kuning', warna: '#f2c230' },
    { id: 'hijau', nama: 'Hijau', warna: '#3c9a5f' },
    { id: 'biru', nama: 'Biru', warna: '#2f6fc0' },
    { id: 'biru-tua', nama: 'Biru tua', warna: '#1f3a68' },
    { id: 'coklat', nama: 'Coklat', warna: '#8a5a36' },
    { id: 'krem', nama: 'Krem', warna: '#e9dcc0' },
  ] },
  { grup: 'Gudang', items: [
    { id: 'lantai-epoksi', nama: 'Lantai epoksi hijau', warna: '#7fa58f', kilap: true },
    { id: 'lantai-epoksi-abu', nama: 'Lantai epoksi abu', warna: '#a9adb0', kilap: true },
    { id: 'marka-kuning', nama: 'Marka lantai kuning', warna: '#f4c21b' },
    { id: 'rak-biru', nama: 'Rangka rak (biru)', warna: '#3f6ad8' },
    { id: 'rak-oranye', nama: 'Balok rak (oranye)', warna: '#f8a912' },
    { id: 'palet-kayu', nama: 'Palet kayu', tekstur: 'kayu', warna: '#dcbd8b', ukuran: 1.2 },
    { id: 'palet-plastik', nama: 'Palet plastik (biru)', warna: '#3f74c2' },
    { id: 'muatan', nama: 'Muatan (karton)', warna: '#d9b985' },
    { id: 'muatan-lakban', nama: 'Lakban karton', warna: '#a5825c' },
    { id: 'muatan-label', nama: 'Simbol karton', warna: '#4a4038' },
    { id: 'muatan-fragile', nama: 'Label fragile', warna: '#c4372c' },
    { id: 'muatan-putih', nama: 'Siku & label putih', warna: '#f2efe7' },
    { id: 'plastik-wrap', nama: 'Plastik wrapping', warna: '#f4fbff', transparan: 0.38 },
    { id: 'rak-lubang', nama: 'Lubang tiang rak', warna: '#1c2f6b' },
    { id: 'dinding-panel', nama: 'Dinding panel sandwich', tekstur: 'gelombang', warna: '#dfe3e6', ukuran: 1 },
    { id: 'atap-spandek', nama: 'Atap spandek', tekstur: 'gelombang', warna: '#9fb0bf', ukuran: 1 },
    { id: 'atap-tembus', nama: 'Atap tembus pandang', warna: '#9fb0bf', transparan: 0.16 },
    { id: 'baja', nama: 'Rangka baja', warna: '#8f979f' },
    { id: 'lampu-nyala', nama: 'Lampu (menyala saat render)', warna: '#fff4d6', nyala: true },
  ] },
  { grup: 'Material', items: [
    { id: 'beton', nama: 'Beton', tekstur: 'beton', warna: '#a7a49c', ukuran: 2 },
    { id: 'aspal', nama: 'Aspal', tekstur: 'beton', warna: '#3d3f43', ukuran: 2 },
    { id: 'bata', nama: 'Bata merah', tekstur: 'bata', warna: '#a34e33', ukuran: 1 },
    { id: 'keramik', nama: 'Keramik 60×60', tekstur: 'ubin', warna: '#e7e2d8', ukuran: 1.2 },
    { id: 'kayu', nama: 'Kayu', tekstur: 'kayu', warna: '#9b6b3f', ukuran: 1.5 },
    { id: 'logam', nama: 'Logam', tekstur: 'sikat', warna: '#b9bec4', ukuran: 1, kilap: true },
    { id: 'rumput', nama: 'Rumput', tekstur: 'rumput', warna: '#5f8f3e', ukuran: 2 },
    { id: 'kaca', nama: 'Kaca', warna: '#9fc6dc', transparan: 0.35 },
  ] },
];

const BY_ID = new Map(LIBRARY.flatMap((g) => g.items).map((m) => [m.id, m]));

export function materialInfo(id) {
  if (!id) return null;
  if (BY_ID.has(id)) return BY_ID.get(id);
  if (/^#[0-9a-f]{6}$/i.test(id)) return { id, nama: 'Warna ' + id.toUpperCase(), warna: id };
  return null;
}

export function materialName(id) {
  return materialInfo(id)?.nama || 'Bawaan';
}

// ---------- tekstur prosedural ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function shade(hex, k) {
  const c = new THREE.Color(hex);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * 255 * k)));
  return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`;
}

const DRAW = {
  beton(ctx, S, base, r) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = shade(base, 0.8 + r() * 0.4);
      const s = 1 + r() * 2.5;
      ctx.fillRect(r() * S, r() * S, s, s);
    }
  },
  bata(ctx, S, base, r) {
    ctx.fillStyle = '#d8d0c4'; // nat
    ctx.fillRect(0, 0, S, S);
    const rows = 8; // 1 m = 8 baris (±12,5 cm)
    const h = S / rows;
    const w = S / 4;
    for (let y = 0; y < rows; y++) {
      const off = y % 2 ? w / 2 : 0;
      for (let x = -1; x < 5; x++) {
        ctx.fillStyle = shade(base, 0.82 + r() * 0.3);
        ctx.fillRect(x * w + off + 2, y * h + 2, w - 4, h - 4);
      }
    }
  },
  ubin(ctx, S, base, r) {
    ctx.fillStyle = shade(base, 0.8);
    ctx.fillRect(0, 0, S, S);
    const n = 2; // 1,2 m = 2 ubin 60 cm
    const t = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      ctx.fillStyle = shade(base, 0.96 + r() * 0.06);
      ctx.fillRect(x * t + 2, y * t + 2, t - 4, t - 4);
    }
  },
  kayu(ctx, S, base, r) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
    const planks = 6;
    const ph = S / planks;
    for (let p = 0; p < planks; p++) {
      ctx.fillStyle = shade(base, 0.88 + r() * 0.2);
      ctx.fillRect(0, p * ph, S, ph - 2);
      ctx.strokeStyle = shade(base, 0.75);
      ctx.lineWidth = 1;
      for (let g = 0; g < 5; g++) {
        const y0 = p * ph + r() * ph;
        ctx.beginPath();
        ctx.moveTo(0, y0);
        for (let x = 0; x <= S; x += 16) ctx.lineTo(x, y0 + Math.sin(x / 30 + g) * 2);
        ctx.stroke();
      }
    }
  },
  gelombang(ctx, S, base) {
    const n = 8;
    const w = S / n;
    for (let i = 0; i < n; i++) {
      const g = ctx.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      g.addColorStop(0, shade(base, 0.78));
      g.addColorStop(0.5, shade(base, 1.08));
      g.addColorStop(1, shade(base, 0.78));
      ctx.fillStyle = g;
      ctx.fillRect(i * w, 0, w, S);
    }
  },
  sikat(ctx, S, base, r) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 500; i++) {
      ctx.strokeStyle = shade(base, 0.9 + r() * 0.2);
      const y = r() * S;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y + r() * 2);
      ctx.stroke();
    }
  },
  rumput(ctx, S, base, r) {
    ctx.fillStyle = shade(base, 0.85);
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 3500; i++) {
      ctx.strokeStyle = shade(base, 0.7 + r() * 0.6);
      const x = r() * S;
      const y = r() * S;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 4);
      ctx.stroke();
    }
  },
};

export function textureCanvas(info, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  DRAW[info.tekstur](ctx, size, info.warna, rng(info.id.length * 7919 + 17));
  return c;
}

// cache material Three.js per id
const cache = new Map();

export function threeMaterial(id, fallback) {
  const info = materialInfo(id);
  if (!info) return fallback;
  if (cache.has(id)) return cache.get(id);
  const opts = {
    color: info.tekstur ? 0xffffff : info.warna,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  };
  if (info.transparan) Object.assign(opts, { transparent: true, opacity: info.transparan, depthWrite: false });
  let mat;
  if (info.kilap) mat = new THREE.MeshPhongMaterial({ ...opts, shininess: 40, specular: 0x333333 });
  else mat = new THREE.MeshLambertMaterial(opts);
  if (info.tekstur) {
    const tex = new THREE.CanvasTexture(textureCanvas(info));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    mat.map = tex;
  }
  mat.userData.ukuran = info.ukuran || 1; // ukuran tekstur nyata (meter)
  mat.userData.warna = info.warna; // warna rata-rata untuk gaya tampilan tanpa tekstur
  mat.userData.id = id;
  mat.userData.info = info;
  cache.set(id, mat);
  return mat;
}

// gambar kecil untuk palet di panel
export function swatchStyle(info) {
  if (info.tekstur) return `background-image:url(${textureCanvas(info, 64).toDataURL()});background-size:cover`;
  if (info.transparan) return `background:linear-gradient(135deg, ${info.warna}aa, #ffffff88)`;
  return `background:${info.warna}`;
}

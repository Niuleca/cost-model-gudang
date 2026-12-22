// Menyiapkan src/data/tubuh.js dari aset MakeHuman (CC0): tubuh pria & wanita yang disederhanakan,
// bertanda wilayah pakaian, beserta bobot rangka. Cukup dijalankan bila ingin membuat ulang datanya.
//   node tools/buat-tubuh.mjs <folder makehuman/data>
import fs from 'fs';
import { Vector3 as V3 } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { TULANG, WILAYAH } from '../src/tubuh.js';

const D = process.argv[2].replace(/\/?$/, '/');
await MeshoptSimplifier.ready;
const sk = JSON.parse(fs.readFileSync(D + 'rigs/default.mhskel'));
const W = JSON.parse(fs.readFileSync(D + 'rigs/default_weights.mhw')).weights;

// tulang asli -> tulang ringkas (jari ikut pergelangan, wajah ikut kepala)
const ringkas = (n) => {
  const [dasar, s] = n.split('.');
  for (const [re, ke] of [[/^upperleg/, 'paha'], [/^lowerleg/, 'betis'], [/^(foot|toe)/, 'kaki'], [/^upperarm/, 'lengan'], [/^lowerarm/, 'bawah'], [/^(wrist|finger|metacarpal)/, 'tangan']]) if (re.test(dasar)) return `${ke}.${s}`;
  if (/^(spine|root|pelvis|breast|clavicle|shoulder)/.test(dasar)) return 'badan';
  if (/^neck/.test(dasar)) return 'leher';
  return 'kepala';
};

function muat(targets) {
  const verts = [], faces = [];
  let g = '';
  for (const l of fs.readFileSync(D + '3dobjs/base.obj', 'utf8').split('\n')) {
    if (l.startsWith('v ')) verts.push(new V3(...l.split(/\s+/).slice(1, 4).map(Number)));
    else if (l.startsWith('g ')) g = l.slice(2).trim();
    else if (l.startsWith('f ') && g === 'body') faces.push(l.trim().split(/\s+/).slice(1).map((t) => parseInt(t, 10) - 1));
  }
  for (const f of targets)
    for (const l of fs.readFileSync(D + 'targets/macrodetails/' + f + '.target', 'utf8').split('\n')) {
      const p = l.trim().split(/\s+/);
      if (p.length === 4 && !l.startsWith('#')) verts[+p[0]].add(new V3(+p[1], +p[2], +p[3]));
    }
  return { verts, faces };
}

function olah(gender) {
  const { verts, faces } = muat([`caucasian-${gender}-young`, `universal-${gender}-young-averagemuscle-averageweight`]);
  const sendi = (n) => sk.joints[n].reduce((a, i) => a.add(verts[i]), new V3()).divideScalar(sk.joints[n].length);
  const head = (b) => sendi(sk.bones[b].head);
  const tail = (b) => sendi(sk.bones[b].tail);
  const bobot = verts.map(() => new Map());
  for (const [b, list] of Object.entries(W)) {
    const k = TULANG.indexOf(ringkas(b));
    for (const [i, w] of list) bobot[i].set(k, (bobot[i].get(k) || 0) + w);
  }
  const nor = verts.map(() => new V3());
  for (const f of faces) {
    const n = verts[f[1]].clone().sub(verts[f[0]]).cross(verts[f[2]].clone().sub(verts[f[0]]));
    f.forEach((i) => nor[i].add(n));
  }
  nor.forEach((n) => n.normalize());

  const neck = head('neck01');
  const pinggang = tail('spine05').y - 0.1;
  const mata = head('eye.L');
  const matakaki = head('foot.L').y + 0.2;
  const mix = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(), w: new Map([...new Set([...a.w.keys(), ...b.w.keys()])].map((k) => [k, (a.w.get(k) || 0) * (1 - t) + (b.w.get(k) || 0) * t])) });
  const potong = (polys, s) => {
    const hi = [], lo = [];
    for (const poly of polys) {
      const A = [], B = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], sa = s(a.p), sb = s(b.p);
        (sa >= 0 ? A : B).push(a);
        if ((sa >= 0) !== (sb >= 0)) {
          const m = mix(a, b, sa / (sa - sb));
          A.push(m);
          B.push(m);
        }
      }
      if (A.length > 2) hi.push(A);
      if (B.length > 2) lo.push(B);
    }
    return [hi, lo];
  };
  const isi = Object.fromEntries(WILAYAH.map((w) => [w, []]));
  const tambah = (w, polys) => isi[w].push(...polys);
  const lerp = (z, z0, z1, a, b) => a + (b - a) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0)));
  const E = mata;
  const garisRambut = (p) => {
    const z = p.z;
    let h = z > 0.45 ? lerp(z, 0.45, 1.0, E.y + 0.45, E.y + 0.78) : z > -0.1 ? lerp(z, -0.1, 0.45, E.y + 0.15, E.y + 0.45) : lerp(z, -0.6, -0.1, E.y - 0.55, E.y + 0.15);
    if (Math.abs(p.x) > 0.66 && p.y < E.y + 0.3 && z > -0.25 && z < 0.5) h = E.y + 0.3;
    return p.y - h;
  };
  const dasarV = neck.y - 0.8;
  const kerah = (p) => p.y - (p.z > 0 ? Math.min(neck.y + 0.1, dasarV + Math.abs(p.x) * 2.1) : neck.y + 0.12);
  const bahuX = Math.abs(head('upperarm01.L').x);
  // bagian rompi: badan tanpa bahu luar, bukaan depan berbentuk V, dua pita reflektor
  const badanRompi = (baju) => {
    const [dalam, luar] = potong(baju, (p) => bahuX * 0.9 - Math.abs(p.x));
    tambah('kemeja', luar);
    const [buka, tutup] = potong(dalam, (p) => (p.z > 0 ? (p.y - (neck.y - 2.3)) * 0.42 - Math.abs(p.x) : -1));
    tambah('plaket', buka);
    let sisa = tutup;
    for (const [y0, y1] of [[pinggang + 0.55, pinggang + 0.95], [pinggang + 1.55, pinggang + 1.95]]) {
      const [a, b] = potong(sisa, (p) => p.y - y0);
      const [c1, d1] = potong(a, (p) => y1 - p.y);
      tambah('pita', c1);
      tambah('rompi', b);
      sisa = d1;
    }
    tambah('rompi', sisa);
  };
  for (const f of faces) {
    const c = f.reduce((a, i) => a.add(verts[i]), new V3()).divideScalar(f.length);
    if (c.y < matakaki) continue; // telapak diganti sepatu
    const w0 = bobot[f[0]];
    const dom = TULANG[[...w0].reduce((a, x) => (x[1] > a[1] ? x : a), [TULANG.indexOf('kepala'), 0])[0]];
    let polys = [f.map((i) => ({ p: verts[i], n: nor[i], w: bobot[i] }))];
    const d = dom.split('.')[0];
    if (d === 'paha' || d === 'betis' || d === 'kaki' || (d === 'badan' && c.y < pinggang)) {
      const [atas, bawah] = potong(polys, (p) => p.y - (pinggang - 0.28));
      tambah('sabuk', atas);
      tambah('celana', bawah);
    } else if (d === 'lengan' && c.y > pinggang && Math.abs(c.x) < bahuX * 1.08) {
      // pangkal lengan di dekat badan: dipotong lurus di garis rompi agar tepinya rapi
      const [dalam, luar] = potong(polys, (p) => bahuX * 0.9 - Math.abs(p.x));
      tambah('lenganAtas', luar);
      badanRompi(dalam);
    } else if (d === 'tangan') tambah('tangan', polys);
    else if (d === 'bawah') tambah('lenganBawah', polys);
    else if (d === 'lengan') tambah('lenganAtas', polys);
    else if (d === 'badan' || d === 'leher') {
      const [kulit, baju] = potong(polys, kerah);
      tambah('leher', kulit);
      badanRompi(baju);
    } else {
      const [rambut, kulit] = potong(polys, garisRambut);
      tambah('rambut', rambut);
      const bibir = c.y > E.y - 0.73 && c.y < E.y - 0.58 && Math.abs(c.x) < 0.2 && c.z > E.z + 0.18;
      tambah(bibir ? 'bibir' : 'kepala', kulit);
    }
  }

  // sederhanakan tiap wilayah; tepi wilayah dikunci agar tidak berlubang
  const target = { celana: 420, sabuk: 90, tangan: 520, lenganBawah: 150, lenganAtas: 150, leher: 60, kemeja: 120, plaket: 50, pita: 110, rompi: 260, rambut: 150, bibir: 24, kepala: 520 };
  const pos = [], bob = [], nrm = [];
  const indeks = new Map();
  const tris = {};
  const vid = (v) => {
    const k = [v.p.x, v.p.y, v.p.z].map((x) => Math.round(x * 1000)).join();
    let i = indeks.get(k);
    if (i === undefined) {
      i = pos.length;
      indeks.set(k, i);
      pos.push(v.p);
      nrm.push(v.n);
      const top = [...v.w].sort((a, b) => b[1] - a[1]).slice(0, 2);
      const t = top.reduce((s, x) => s + x[1], 0) || 1;
      bob.push(top.length ? top.map(([b, w]) => [b, Math.round((w / t) * 100)]) : [[TULANG.indexOf('kepala'), 100]]);
    }
    return i;
  };
  for (const w of WILAYAH) {
    const idx = [];
    for (const poly of isi[w]) for (let i = 1; i + 1 < poly.length; i++) {
      const t = [vid(poly[0]), vid(poly[i]), vid(poly[i + 1])];
      if (new Set(t).size === 3) idx.push(...t);
    }
    tris[w] = idx;
  }
  const flat = new Float32Array(pos.length * 3);
  pos.forEach((p, i) => flat.set([p.x, p.y, p.z], i * 3));
  for (const w of WILAYAH) {
    const idx = Uint32Array.from(tris[w]);
    if (idx.length / 3 <= target[w]) continue;
    const [hasil] = MeshoptSimplifier.simplify(idx, flat, 3, target[w] * 3, 0.05, ['LockBorder']);
    tris[w] = [...hasil];
  }
  // buang titik yang tak terpakai
  const baru = new Map();
  const v = [], nn = [], bb = [];
  for (const w of WILAYAH) tris[w] = tris[w].map((i) => {
    if (!baru.has(i)) {
      baru.set(i, v.length / 3);
      v.push(...[pos[i].x, pos[i].y, pos[i].z].map((x) => Math.round(x * 1000) / 1000));
      nn.push(...[nrm[i].x, nrm[i].y, nrm[i].z].map((x) => Math.round(x * 100) / 100));
      bb.push(bob[i]);
    }
    return baru.get(i);
  });

  const bulat = (p) => p.toArray().map((x) => Math.round(x * 1000) / 1000);
  const sendiOut = {};
  for (const s of ['L', 'R']) {
    Object.assign(sendiOut, {
      [`paha.${s}`]: [bulat(head(`upperleg01.${s}`)), bulat(tail(`upperleg02.${s}`))],
      [`betis.${s}`]: [bulat(head(`lowerleg01.${s}`)), bulat(tail(`lowerleg02.${s}`))],
      [`kaki.${s}`]: [bulat(head(`foot.${s}`)), bulat(tail(`foot.${s}`))],
      [`lengan.${s}`]: [bulat(head(`upperarm01.${s}`)), bulat(tail(`upperarm02.${s}`))],
      [`bawah.${s}`]: [bulat(head(`lowerarm01.${s}`)), bulat(tail(`lowerarm02.${s}`))],
      [`tangan.${s}`]: [bulat(head(`wrist.${s}`)), bulat(head(`finger3-2.${s}`))],
    });
  }
  sendiOut.badan = [bulat(head('spine05')), bulat(neck)];
  sendiOut.leher = [bulat(neck), bulat(head('head'))];
  sendiOut.kepala = [bulat(head('head')), bulat(tail('head'))];

  // ukuran sepatu dan tengkorak diambil dari tubuh asli
  const badanIds = [...new Set(faces.flat())];
  const tapak = badanIds.filter((i) => verts[i].y < matakaki && verts[i].x > 0).map((i) => verts[i]);
  const batas = (list, k) => [Math.min(...list.map((p) => p[k])), Math.max(...list.map((p) => p[k]))];
  const sepatu = { x: batas(tapak, 'x'), y: batas(tapak, 'y')[0], z: batas(tapak, 'z') };
  const atas = badanIds.map((i) => verts[i]).filter((p) => p.y > mata.y + 0.3);
  const tengkorak = { x: batas(atas, 'x'), y: batas(atas, 'y')[1], z: batas(atas, 'z') };
  const tri = WILAYAH.reduce((s, w) => s + tris[w].length / 3, 0);
  console.log(gender, 'titik', v.length / 3, 'segitiga', tri);
  return { v, n: nn, w: bb, t: tris, sendi: sendiOut, mata: bulat(mata), leherY: neck.y, sepatu, tengkorak, matakaki };
}

const data = { pria: olah('male'), wanita: olah('female') };
fs.writeFileSync(new URL('../src/data/tubuh.js', import.meta.url), '// Dibuat oleh tools/buat-tubuh.mjs dari tubuh dasar MakeHuman (CC0 1.0, https://github.com/makehumancommunity/makehuman)\nexport default ' + JSON.stringify(data) + ';\n');

// Tulisan 3D: teks bergeometri sungguhan dengan tinggi huruf dalam meter (rebah di lantai atau berdiri).
import * as THREE from 'three';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { Model } from './model.js';
import { showDialog } from './dialog.js';
import HURUF from './data/huruf.js';

const font = new Font(HURUF);
// tinggi huruf besar "H" pada ukuran 1, supaya "tinggi huruf 1 m" benar-benar setinggi 1 m
const TINGGI_H = (() => {
  const p = font.generateShapes('H', 1).flatMap((s) => s.getPoints());
  return Math.max(...p.map((v) => v.y)) - Math.min(...p.map((v) => v.y));
})();
const LEMBUT = 4; // pembagian tiap lengkung huruf
const NAIK = 0.012; // jarak dari lantai/dinding supaya tidak berkedip dengan bidang di bawahnya
const JARAK_BARIS = 1.55;

export const TULISAN_DEFAULTS = { teks: 'AREA A', tinggi: 1, tebal: 0, posisi: 'lantai', rata: 'tengah', warna: '#1f3a5f' };

const lebarBaris = (t, s) => [...t].reduce((n, c) => n + (HURUF.glyphs[c] || HURUF.glyphs['?']).ha, 0) * s / HURUF.resolution;
const rapikan = (t) => String(t ?? '').replace(/\r/g, '').split('\n').map((b) => b.replace(/\t/g, ' ').trimEnd()).join('\n').replace(/^\n+|\n+$/g, '');
// huruf yang tidak ada di daftar (mis. emoji) akan tampil sebagai tanda tanya
export const hurufTidakAda = (t) => [...new Set([...rapikan(t)].filter((c) => c !== '\n' && !HURUF.glyphs[c]))];

export function ukuranTulisan(o) {
  const p = { ...TULISAN_DEFAULTS, ...o }, s = p.tinggi / TINGGI_H, baris = rapikan(p.teks).split('\n');
  return { lebar: Math.max(...baris.map((b) => lebarBaris(b, s))), tinggi: p.tinggi * (1 + (baris.length - 1) * JARAK_BARIS), baris: baris.length };
}

// titik asal: rebah = tengah tulisan di lantai; berdiri = tengah bawah, terbaca dari depan (sisi -Y)
export function buildTulisan(o = {}) {
  const p = { ...TULISAN_DEFAULTS, ...o };
  p.teks = rapikan(p.teks);
  if (!p.teks.trim()) throw new Error('Tulisan masih kosong');
  p.tinggi = Math.max(0.01, +p.tinggi || TULISAN_DEFAULTS.tinggi);
  p.tebal = Math.max(0, +p.tebal || 0);
  const s = p.tinggi / TINGGI_H, baris = p.teks.split('\n'), U = ukuranTulisan(p), m = new Model(), berdiri = p.posisi === 'berdiri';
  const titik = (x, y, d) => { // d = ketebalan dari bidang belakang ke muka
    const id = m.newId();
    m.verts.set(id, { id, p: berdiri ? new THREE.Vector3(x, -NAIK - d, y) : new THREE.Vector3(x, y - U.tinggi / 2, NAIK + d) });
    return id;
  };
  const bidang = (loop, holes = []) => { m.faces.get(m.addFace(loop, holes)).mat = p.warna; };
  baris.forEach((b, i) => {
    if (!b.trim()) return;
    const L = lebarBaris(b, s), x0 = p.rata === 'kiri' ? -U.lebar / 2 : p.rata === 'kanan' ? U.lebar / 2 - L : -L / 2, y0 = (baris.length - 1 - i) * JARAK_BARIS * p.tinggi;
    const aman = [...b].map((c) => (HURUF.glyphs[c] ? c : '?')).join('');
    for (const bentuk of font.generateShapes(aman, s)) {
      const { shape, holes } = bentuk.extractPoints(LEMBUT);
      const bersih = (G, ccw) => { // buang titik kembar, samakan arah putar
        const g = G.filter((v, k) => v.distanceTo(G[(k + 1) % G.length]) > p.tinggi * 1e-4);
        return THREE.ShapeUtils.isClockWise(g) === ccw ? g.reverse() : g;
      };
      const luar = bersih(shape, true), dalam = holes.map((h) => bersih(h, false)).filter((h) => h.length > 2);
      if (luar.length < 3) continue;
      const cincin = (G, d) => G.map((v) => titik(x0 + v.x, y0 + v.y, d));
      const muka = [luar, ...dalam].map((G) => cincin(G, p.tebal));
      bidang(muka[0], muka.slice(1));
      if (p.tebal > 0) {
        const alas = [luar, ...dalam].map((G) => cincin(G, 0));
        muka.forEach((M, k) => M.forEach((v, j) => { const n = (j + 1) % M.length; bidang([alas[k][j], alas[k][n], M[n], v]); }));
        bidang([...alas[0]].reverse(), alas.slice(1).map((h) => [...h].reverse()));
      }
    }
  });
  for (const e of m.edges.values()) e.soft = true; // tanpa garis tepi hitam
  const satu = p.teks.replace(/\s*\n\s*/g, ' / ');
  return {
    model: m,
    nama: `Tulisan: ${satu.length > 48 ? satu.slice(0, 47) + '…' : satu}`,
    meta: { jenis: 'tulisan', teks: p.teks, tinggi: p.tinggi, tebal: p.tebal, posisi: berdiri ? 'berdiri' : 'lantai', rata: p.rata, warna: p.warna, rab: false, label: false, pegangan: 'tengah', snap: 'kotak' },
  };
}

const m2 = (v) => v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function dialogTulisan(judul, v, ok, salinan = 1) {
  return showDialog({
    title: judul,
    fields: [
      { key: 'teks', label: 'Tulisan (Enter = baris baru)', type: 'paragraf', value: v.teks },
      { key: 'tinggi', label: 'Tinggi huruf', type: 'number', value: v.tinggi, satuan: 'm', min: 0.01, max: 50 },
      { key: 'posisi', label: 'Posisi', type: 'select', value: v.posisi, options: [{ value: 'lantai', label: 'Rebah di lantai' }, { value: 'berdiri', label: 'Berdiri tegak' }] },
      { key: 'rata', label: 'Rata', type: 'select', value: v.rata, options: [{ value: 'tengah', label: 'Tengah' }, { value: 'kiri', label: 'Kiri' }, { value: 'kanan', label: 'Kanan' }] },
      { key: 'warna', label: 'Warna', type: 'warna', value: v.warna },
      { key: 'tebal', label: 'Tebal huruf (0 = datar seperti cat)', type: 'number', value: v.tebal, satuan: 'm', min: 0, max: 10 },
      ...(salinan > 1 ? [{ key: 'semua', label: `Berlaku untuk semua ${salinan} salinan`, type: 'checkbox', value: false }] : []),
    ],
    ok,
    periksa: (r) => (r.teks.trim() ? '' : 'Tulisan masih kosong'),
    live: (r) => {
      if (!r.teks.trim()) return 'Isi tulisannya dulu.';
      const u = ukuranTulisan(r), asing = hurufTidakAda(r.teks);
      return `Ukuran jadi: lebar <b>${m2(u.lebar)} m</b> × tinggi <b>${m2(u.tinggi)} m</b>${u.baris > 1 ? ` (${u.baris} baris)` : ''}${asing.length ? '<br>Ada huruf yang tidak tersedia, akan tampil sebagai "?"' : ''}`;
    },
  });
}

export const TulisanMixin = {
  async buatTulisan() {
    const r = await dialogTulisan('Tulisan 3D', this.lastTulisan || TULISAN_DEFAULTS, 'Buat & Tempatkan');
    if (!r) return;
    this.lastTulisan = r;
    if (this.ctx) this.exitEdit();
    const before = this.root.snapshot(), { model, meta, nama } = buildTulisan(r);
    this.startPlacing(this.root.addDefinition(nama, 'component', model, meta), before);
    this.flash('Klik letak tulisan. Tab = putar 90°, Shift+Tab = 45°, Esc = batal.', 5000);
  },

  async pengaturanTulisan(iid) {
    const d = this.root.defs.get(this.root.instances.get(iid).defId), n = this.root.instanceCount(d.id);
    const kini = [...d.model.faces.values()][0]?.mat || d.meta.warna; // mungkin sudah dicat dengan ember
    const hex = /^#[0-9a-f]{6}$/i.test(kini) ? kini : d.meta.warna;
    const r = await dialogTulisan('Ubah Tulisan 3D', { ...TULISAN_DEFAULTS, ...d.meta, warna: hex }, 'Simpan', n);
    if (!r || !this.root.instances.has(iid)) return;
    if (r.warna === hex) r.warna = kini;
    const before = this.root.snapshot(), { model, meta, nama } = buildTulisan(r);
    this.gantiDef(d.id, model, meta, nama, r.semua ? this.sasaran(iid, true) : [iid]);
    this.commit(before);
    this.flash('Tulisan disimpan');
  },
};

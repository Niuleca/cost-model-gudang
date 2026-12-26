// Jendela "Studio Render": persiapan scene, pencahayaan & kamera, kualitas, render pass, eksekusi & finalisasi.
import { RENDER_DEFAULTS, PASS_NAMA, gradeCanvas, gradeCSS } from './render.js';

const RESOLUSI = [
  ['1280x720', 'HD 1280 × 720'],
  ['1920x1080', 'Full HD 1920 × 1080'],
  ['2560x1440', 'QHD 2560 × 1440'],
  ['3840x2160', '4K 3840 × 2160'],
  ['2480x1754', 'A4 lanskap 150 dpi'],
  ['layar', 'Seukuran layar ×2'],
  ['bebas', 'Ukuran bebas…'],
];

export function renderSettings(saved) {
  const s = JSON.parse(JSON.stringify(RENDER_DEFAULTS));
  if (saved) {
    for (const k of Object.keys(s)) if (saved[k] !== undefined) s[k] = typeof s[k] === 'object' && s[k] ? { ...s[k], ...saved[k] } : saved[k];
  }
  return s;
}

export class Studio {
  constructor(app, engine) {
    this.app = app;
    this.engine = engine;
    this.result = null;
    this.view = 'beauty';
  }

  get s() {
    return this.app.renderSettings;
  }

  open(section) {
    if (this.el) this.close();
    this.app.prepareRender();
    const el = document.createElement('div');
    el.id = 'render-studio';
    el.innerHTML = `
      <div class="rs-win">
        <header><b>Studio Render</b><span class="rs-sub">GPU · offline</span><button class="rs-x" title="Tutup (Esc)">✕</button></header>
        <div class="rs-body">
          <aside class="rs-side"></aside>
          <main class="rs-main">
            <div class="rs-tabs"></div>
            <div class="rs-stage"><canvas class="rs-canvas"></canvas><div class="rs-vignette"></div><div class="rs-empty">Klik <b>Render Uji</b> untuk melihat hasil cepat, lalu <b>Render Akhir</b>.</div></div>
            <div class="rs-status"></div>
          </main>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.el = el;
    el.querySelector('.rs-x').onclick = () => this.close();
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') this.close();
    });
    el.tabIndex = -1;
    el.focus();
    this.buildSide();
    if (this.result) this.show();
    if (section) el.querySelector(`[data-sec="${section}"]`)?.scrollIntoView();
  }

  close() {
    this.el?.remove();
    this.el = null;
    this.app.endRender();
  }

  status(t) {
    if (this.el) this.el.querySelector('.rs-status').textContent = t;
  }

  changed() {
    this.app.setDirty(true);
  }

  // ---------- panel pengaturan ----------
  buildSide() {
    const side = this.el.querySelector('.rs-side');
    const s = this.s;
    const st = this.engine.sceneStats();
    const sec = (id, no, title, body) => `<section data-sec="${id}"><h3><i>${no}</i>${title}</h3>${body}</section>`;
    const row = (label, ctl, hint = '') => `<label class="rs-row"><span>${label}</span>${ctl}</label>${hint ? `<p class="rs-hint">${hint}</p>` : ''}`;
    const sel = (key, opts) => `<select data-k="${key}">${opts.map(([v, t]) => `<option value="${v}" ${String(s[key]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const rng = (key, min, max, step, fmt = (v) => v) => `<span class="rs-range"><input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${get(s, key)}"/><output>${fmt(get(s, key))}</output></span>`;
    const chk = (key) => `<input type="checkbox" data-k="${key}" ${get(s, key) ? 'checked' : ''}/>`;
    const col = (key) => `<input type="color" data-k="${key}" value="${get(s, key)}"/>`;
    const ok = (n) => (n ? `<b class="rs-warn">${n}</b>` : '<b class="rs-ok">0</b>');

    side.innerHTML = [
      sec('persiapan', 1, 'Persiapan scene', `
        <ul class="rs-check">
          <li>Bidang tanpa material ${ok(st.tanpaMat)} <em>dirender putih hangat</em></li>
          <li>Objek tersembunyi ${ok(st.hidden)} ${st.hidden ? '<button data-act="hapus-sembunyi">Hapus</button>' : ''}</li>
          <li>Komponen tak terpakai ${ok(st.unused)} ${st.unused ? '<button data-act="bersihkan">Bersihkan</button>' : ''}</li>
          <li>Salinan komponen (instancing, seperti proxy) <b>${st.instances}</b> dari <b>${st.defs}</b> jenis</li>
          <li>Orang <b>${st.orang}</b> · lampu <b>${st.lampu}</b></li>
        </ul>
        <button data-act="orientasi" class="rs-wide">Periksa orientasi bidang di layar…</button>
        ${row('Garis tepi ikut dirender', chk('garis'))}
        ${row('Tanah di bawah model', chk('tanah') + col('warnaTanah'))}`),
      sec('cahaya', 2, 'Pencahayaan & kamera', `
        ${row('Langit', sel('langit', [['prosedural', 'Langit prosedural (mengikuti matahari)'], ['hdri', 'HDRI dari berkas (.hdr / .exr)'], ['polos', 'Warna polos']]))}
        <div class="rs-if" data-if="langit=hdri">
          <button data-act="hdri" class="rs-wide">${s.hdriNama && this.engine.hdri ? 'HDRI: ' + esc(s.hdriNama) : s.hdriNama ? 'Muat ulang HDRI: ' + esc(s.hdriNama) : 'Pilih berkas HDRI…'}</button>
          ${row('Putar HDRI', rng('hdriPutar', 0, 360, 5, (v) => v + '°'))}
          ${row('Kekuatan HDRI', rng('hdriKuat', 0, 3, 0.05))}
        </div>
        <div class="rs-if" data-if="langit=polos">${row('Warna latar', col('warnaLatar'))}</div>
        ${row('Matahari', chk('matahari'))}
        ${row('Arah (azimut)', rng('azimut', 0, 360, 5, (v) => v + '°'))}
        ${row('Ketinggian', rng('elevasi', 2, 90, 1, (v) => v + '°'))}
        ${row('Kekuatan matahari', rng('matahariKuat', 0, 8, 0.1))}
        ${row('Bayangan', chk('bayangan'))}
        ${row('Lampu dari komponen Lampu', chk('lampu'), st.lampu ? `${st.lampu} lampu di model.` : 'Belum ada lampu. Tambahkan lewat Desain Gudang › Peralatan & Orang › Tambah Lampu.')}
        ${row('Kekuatan lampu', rng('lampuKuat', 0, 4, 0.05))}
        ${row('Eksposur', rng('eksposur', -3, 3, 0.1, (v) => (v > 0 ? '+' : '') + v + ' EV'))}
        ${row('White balance', rng('suhu', 2500, 10000, 100, (v) => v + ' K'), 'Angka kecil = gambar lebih biru (untuk lampu hangat), besar = lebih hangat.')}
        ${row('Kamera', sel('kamera', [['layar', 'Seperti di layar'], ['duaTitik', 'Perspektif dua titik (garis tegak lurus)']]))}
        ${row('Bidang pandang (FOV)', rng('fov', 15, 90, 1, (v) => v + '°'))}
        <div class="rs-btns"><button data-act="mata">Kamera setinggi mata (1,6 m)</button></div>`),
      sec('kualitas', 3, 'Pengaturan kualitas', `
        ${row('Mode', '<span class="rs-fixed">GPU (WebGL 2)</span>', 'Esa merender dengan kartu grafis. Mode CPU / path tracing belum tersedia.')}
        ${row('Resolusi', sel('resolusi', RESOLUSI))}
        <div class="rs-if" data-if="resolusi=bebas">${row('Lebar × tinggi', `<span class="rs-wh"><input type="number" data-k="lebar" value="${s.lebar}" min="64" max="8192"/> × <input type="number" data-k="tinggi" value="${s.tinggi}" min="64" max="8192"/> px</span>`)}</div>
        ${row('Sampel anti-alias', sel('sampel', [[1, '1 (cepat)'], [4, '4'], [9, '9'], [16, '16 (halus)']]), 'Supersampling: gambar dirender lebih besar lalu diperkecil.')}
        ${row('Ambient occlusion', chk('ao'))}
        ${row('Radius AO', rng('aoRadius', 0.05, 3, 0.05, (v) => v + ' m'))}
        ${row('Kekuatan AO', rng('aoKuat', 0, 1, 0.05))}
        ${row('Denoiser (AO)', chk('denoise'))}`),
      sec('pass', 4, 'Render elements / pass', `
        ${['cahaya', 'ao', 'materialId', 'kedalaman', 'normal'].map((k) => row(PASS_NAMA[k], chk('pass.' + k))).join('')}
        <p class="rs-hint">Pass refleksi butuh ray tracing dan belum tersedia. Setiap pass disimpan sebagai PNG terpisah.</p>`),
      sec('akhir', 5, 'Eksekusi & finalisasi', `
        <div class="rs-btns"><button data-act="uji">Render Uji</button><button data-act="akhir" class="rs-primary">Render Akhir</button></div>
        ${row('Bloom / glare', rng('bloom', 0, 1.5, 0.05))}
        ${row('Ambang bloom', rng('bloomAmbang', 0, 1.5, 0.05))}
        ${row('Kecerahan', rng('grading.terang', 0.5, 1.5, 0.01))}
        ${row('Kontras', rng('grading.kontras', 0.5, 1.5, 0.01))}
        ${row('Saturasi', rng('grading.saturasi', 0, 2, 0.01))}
        ${row('Vinyet', rng('grading.vinyet', 0, 0.8, 0.01))}
        <div class="rs-btns"><button data-act="png">Simpan PNG</button><button data-act="exr">Simpan EXR (HDR)</button></div>
        <button data-act="semua" class="rs-wide">Simpan semua pass (PNG)</button>
        <p class="rs-hint">Bloom & white balance diterapkan saat render; kecerahan/kontras/saturasi/vinyet langsung terlihat dan ikut tersimpan di PNG. EXR berisi warna linear HDR tanpa koreksi warna.</p>`),
    ].join('');

    const refreshIf = () => {
      side.querySelectorAll('.rs-if').forEach((d) => {
        const [k, v] = d.dataset.if.split('=');
        d.style.display = String(get(s, k)) === v ? '' : 'none';
      });
    };
    refreshIf();
    side.addEventListener('input', (e) => {
      const t = e.target;
      const k = t.dataset.k;
      if (!k) return;
      let v = t.type === 'checkbox' ? t.checked : t.type === 'range' || t.type === 'number' ? parseFloat(t.value) : t.value;
      if (k === 'sampel') v = parseInt(v, 10);
      set(s, k, v);
      if (k === 'resolusi') this.applyResolution();
      if (t.type === 'range') t.nextElementSibling.textContent = formatOut(k, v);
      if (k.startsWith('grading.')) this.applyGrading();
      if (k === 'fov') this.app.setFov(v);
      refreshIf();
      this.changed();
    });
    side.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-act]');
      if (b) this.action(b.dataset.act);
    });
  }

  applyResolution() {
    const s = this.s;
    if (s.resolusi === 'layar') {
      s.lebar = this.app.viewer.width * 2;
      s.tinggi = this.app.viewer.height * 2;
    } else if (s.resolusi !== 'bebas') [s.lebar, s.tinggi] = s.resolusi.split('x').map(Number);
  }

  async action(a) {
    const app = this.app;
    if (a === 'uji') return this.run(true);
    if (a === 'akhir') return this.run(false);
    if (a === 'hapus-sembunyi') {
      app.deleteHidden();
      return this.buildSide();
    }
    if (a === 'bersihkan') {
      app.purgeUnused();
      return this.buildSide();
    }
    if (a === 'orientasi') {
      this.close();
      app.setFaceStyle('orientasi');
      return app.flash('Sisi depan = putih, sisi belakang = biru. Pilih bidang biru lalu Utilitas › Balik Bidang. Buka lagi lewat Pratinjau › Studio Render.', 7000);
    }
    if (a === 'mata') {
      app.eyeLevel();
      return this.status('Kamera dipindah setinggi mata 1,6 m dengan arah pandang datar.');
    }
    if (a === 'hdri') {
      const f = await app.pickAsset(['hdr', 'exr'], 'Gambar HDRI');
      if (!f) return;
      try {
        this.status('Memuat HDRI…');
        await this.engine.loadHDRI(f.name, f.data);
        this.s.hdriNama = f.name;
        this.s.langit = 'hdri';
        this.changed();
        this.buildSide();
        this.status('HDRI dimuat: ' + f.name);
      } catch (err) {
        this.status('HDRI tidak bisa dibaca: ' + err.message);
      }
      return;
    }
    if (!this.result) return this.status('Render dulu, lalu simpan.');
    const base = app.docTitle();
    if (a === 'png') return app.saveBinary(await toPNG(gradeCanvas(this.result.passes.beauty, this.s.grading)), 'png', `${base} - render.png`, 'Gambar PNG');
    if (a === 'semua') {
      const files = [];
      for (const [k, c] of Object.entries(this.result.passes)) {
        files.push({ suffix: k === 'beauty' ? 'render' : k, data: await toPNG(k === 'beauty' ? gradeCanvas(c, this.s.grading) : c) });
      }
      return app.saveMany(files, `${base}.png`);
    }
    if (a === 'exr') {
      this.status('Merender EXR…');
      await nextFrame();
      try {
        const data = await this.engine.renderEXR(this.s);
        await app.saveBinary(data, 'exr', `${base} - render.exr`, 'Gambar EXR (HDR)');
        this.status(`EXR ${this.s.lebar} × ${this.s.tinggi} tersimpan.`);
      } catch (err) {
        this.status('Gagal membuat EXR: ' + err.message);
      }
    }
  }

  async run(test) {
    if (this.busy) return;
    this.busy = true;
    const s = this.s;
    if (s.langit === 'hdri' && !this.engine.hdri) this.status('HDRI belum dimuat, memakai langit prosedural.');
    const eff = s.langit === 'hdri' && !this.engine.hdri ? { ...s, langit: 'prosedural' } : s;
    this.el.querySelectorAll('[data-act=uji],[data-act=akhir]').forEach((b) => (b.disabled = true));
    try {
      const res = await this.engine.render(eff, { test, onProgress: (t) => this.status(t) });
      this.result = res;
      this.view = 'beauty';
      this.show();
      const det = (res.ms / 1000).toFixed(1).replace('.', ',');
      this.status(`${test ? 'Render uji' : 'Render akhir'} ${res.W} × ${res.H} · ${test ? '1' : Math.round(res.ss * res.ss)}× sampel · ${det} detik${test ? ' — lanjutkan dengan Render Akhir bila sudah pas' : ''}`);
    } catch (err) {
      console.error(err);
      this.status('Render gagal: ' + err.message);
    } finally {
      this.busy = false;
      this.el?.querySelectorAll('[data-act=uji],[data-act=akhir]').forEach((b) => (b.disabled = false));
    }
  }

  show() {
    if (!this.el || !this.result) return;
    const { passes } = this.result;
    const tabs = this.el.querySelector('.rs-tabs');
    tabs.innerHTML = Object.keys(passes)
      .map((k) => `<button data-v="${k}" class="${k === this.view ? 'on' : ''}">${PASS_NAMA[k]}</button>`)
      .join('');
    tabs.onclick = (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      this.view = b.dataset.v;
      this.show();
    };
    const c = this.el.querySelector('.rs-canvas');
    const src = passes[this.view] || passes.beauty;
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    this.el.querySelector('.rs-empty').style.display = 'none';
    this.applyGrading();
  }

  applyGrading() {
    if (!this.el) return;
    const c = this.el.querySelector('.rs-canvas');
    const g = this.s.grading;
    const on = this.view === 'beauty';
    c.style.filter = on ? gradeCSS(g) : 'none';
    this.el.querySelector('.rs-vignette').style.opacity = on ? g.vinyet : 0;
  }
}

function get(o, path) {
  return path.split('.').reduce((a, k) => (a ? a[k] : undefined), o);
}

function set(o, path, v) {
  const ks = path.split('.');
  const last = ks.pop();
  ks.reduce((a, k) => a[k], o)[last] = v;
}

function formatOut(k, v) {
  if (k === 'azimut' || k === 'elevasi' || k === 'hdriPutar' || k === 'fov') return v + '°';
  if (k === 'suhu') return v + ' K';
  if (k === 'eksposur') return (v > 0 ? '+' : '') + v + ' EV';
  if (k === 'aoRadius') return v + ' m';
  return String(v);
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

function nextFrame() {
  return new Promise((r) => setTimeout(r, 30));
}

async function toPNG(canvas) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

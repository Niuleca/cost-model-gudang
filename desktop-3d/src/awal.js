// Layar awal (pilih templat satuan, berkas terakhir, pemulihan) dan simpan otomatis.
import * as THREE from 'three';
import { getUnit } from './units.js';

export const TEMPLAT = [
  { id: 'm', nama: 'Meter', ket: 'Gudang & layout area', kamera: [26, -32, 22], grid: 1 },
  { id: 'cm', nama: 'Sentimeter', ket: 'Rak, furnitur & alat', kamera: [5, -6.2, 4.4], grid: 1 },
  { id: 'mm', nama: 'Milimeter', ket: 'Komponen & detail kecil', kamera: [1.3, -1.6, 1.15], grid: 0.1 },
];
export const JEDA_OTOMATIS = 20000;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const namaBerkas = (p) => String(p).split(/[\\/]/).pop();
const waktu = (t) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

export const AWAL = {
  mulaiAwal() {
    this.otomatisTerakhir = null;
    if (window.esa?.otomatisTulis) setInterval(() => this.simpanOtomatis(), JEDA_OTOMATIS);
    this.layarAwal();
  },

  dataDokumen() {
    return JSON.stringify({ ...this.root.toJSON(), kamera: this.cameraState(), satuan: getUnit(), render: this.renderSettings, ...(this.mapping ? { mapping: this.mapping } : {}), ...this.dataTambahan() });
  },

  // salinan cadangan terpisah: berkas milik pengguna tidak pernah ditimpa tanpa Ctrl+S
  async simpanOtomatis() {
    if (!window.esa?.otomatisTulis || !this.dirty || this.tool.stage > 0) return false;
    const isi = JSON.stringify([this.root.toJSON(), this.dataTambahan()]);
    if (isi === this.otomatisTerakhir) return false;
    try {
      await window.esa.otomatisTulis({ data: this.dataDokumen(), path: this.filePath });
      this.otomatisTerakhir = isi;
      this.statusOtomatis();
      return true;
    } catch (err) {
      this.flash('Simpan otomatis gagal: ' + err.message);
      return false;
    }
  },

  buangOtomatis() {
    this.otomatisTerakhir = null;
    return window.esa?.otomatisHapus?.();
  },

  pakaiTemplat(id) {
    const t = TEMPLAT.find((x) => x.id === id);
    this.setUnitPref(t.id);
    this.viewer.grid.scale.setScalar(t.grid);
    const v = this.viewer;
    v.target.set(0, 0, 0);
    v.persp.position.set(...t.kamera);
    v.persp.lookAt(new THREE.Vector3());
    v.render();
  },

  tutupAwal() {
    this.awal?.tutup();
  },

  async layarAwal() {
    if (this.awal) return;
    const back = document.createElement('div');
    back.className = 'modal-backdrop awal';
    const tombol = (e) => {
      if (e.key === 'Escape') this.tutupAwal();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        this.bukaDariAwal(() => this.openFile());
      }
    };
    window.addEventListener('keydown', tombol);
    this.awal = {
      el: back,
      tutup: () => {
        window.removeEventListener('keydown', tombol);
        back.remove();
        this.awal = null;
      },
    };
    document.body.append(back);
    await this.isiAwal();
  },

  async isiAwal() {
    const awal = this.awal;
    if (!awal) return;
    const [terakhir, cadangan] = await Promise.all([window.esa?.terakhir?.() ?? [], window.esa?.otomatisDaftar?.() ?? []]);
    if (this.awal !== awal) return;
    const baris = (attr, i, judul, ket, hapus) =>
      `<div class="awal-baris"><button class="awal-buka" data-${attr}="${i}"><b>${esc(judul)}</b><small>${esc(ket)}</small></button><button class="awal-hapus" data-hapus-${attr}="${i}" title="${hapus}">✕</button></div>`;
    awal.el.innerHTML = `<div class="modal awal-kotak">
      <div class="awal-judul"><img src="assets/logo.png" alt="" /><div><h2>Esa</h2><small>Pilih templat untuk memulai</small></div></div>
      <div class="awal-templat">${TEMPLAT.map((t) => `<button data-templat="${t.id}" class="${t.id === getUnit() ? 'aktif' : ''}"><span>${t.id}</span><b>${t.nama}</b><small>${t.ket}</small></button>`).join('')}</div>
      ${cadangan.length ? `<h4>Pekerjaan yang belum disimpan</h4><div class="awal-daftar pulih">${cadangan.map((c, i) => baris('pulih', i, c.path ? namaBerkas(c.path) : 'Tanpa judul', 'Simpan otomatis ' + waktu(c.waktu), 'Buang cadangan ini')).join('')}</div>` : ''}
      <h4>Terakhir dibuka</h4>
      <div class="awal-daftar">${terakhir.length ? terakhir.map((r, i) => baris('berkas', i, namaBerkas(r.path), `${waktu(r.waktu)} · ${r.path}`, 'Keluarkan dari daftar')).join('') : '<p class="awal-kosong">Belum ada. Berkas yang disimpan atau dibuka akan muncul di sini.</p>'}</div>
      <div class="modal-actions"><button type="button" class="modal-cancel" data-buka>Buka berkas…</button><button type="button" class="modal-cancel" data-tutup>Tutup (Esc)</button></div>
    </div>`;
    const on = (sel, fn) => awal.el.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
    on('[data-templat]', (b) => {
      this.tutupAwal();
      this.pakaiTemplat(b.dataset.templat);
    });
    on('[data-tutup]', () => this.tutupAwal());
    on('[data-buka]', () => this.bukaDariAwal(() => this.openFile()));
    on('[data-berkas]', (b) => this.bukaDariAwal(() => this.bukaTerakhir(terakhir[b.dataset.berkas].path)));
    on('[data-pulih]', (b) => this.bukaDariAwal(() => this.pulihkan(cadangan[b.dataset.pulih].id)));
    on('[data-hapus-berkas]', async (b) => {
      await window.esa.terakhirHapus(terakhir[b.dataset.hapusBerkas].path);
      this.isiAwal();
    });
    on('[data-hapus-pulih]', async (b) => {
      if (!confirm('Buang cadangan ini? Pekerjaan di dalamnya tidak bisa dikembalikan.')) return;
      await window.esa.otomatisHapus(cadangan[b.dataset.hapusPulih].id);
      this.isiAwal();
    });
  },

  // layar awal hanya ditutup bila ada dokumen yang benar-benar termuat
  async bukaDariAwal(aksi) {
    if (await aksi()) this.tutupAwal();
  },

  async bukaTerakhir(p) {
    const res = await window.esa.terakhirBuka(p);
    if (!res) {
      alert('Berkas tidak ditemukan lagi: ' + p);
      this.isiAwal();
      return false;
    }
    return this.loadDocument(res);
  },

  async pulihkan(id) {
    const res = await window.esa.otomatisBaca(id);
    if (!res || !this.loadDocument(res)) return false;
    this.setDirty(true);
    // tulis cadangan baru dulu, baru buang yang lama
    if (await this.simpanOtomatis()) await window.esa.otomatisHapus(id);
    this.flash('Dipulihkan. Tekan Ctrl+S untuk menyimpannya.', 6000);
    return true;
  },
};

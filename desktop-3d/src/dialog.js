// Kotak dialog sederhana (pengganti prompt(), yang tidak tersedia di aplikasi desktop).
// fields: [{ key, label, type: 'text'|'number'|'checkbox'|'select'|'paragraf'|'warna', value, satuan, min, max, step, options: [{value, label}] }]
// type 'section' = judul kelompok isian. live(values) -> html: kotak info yang diperbarui saat isian berubah.
// periksa(values) -> pesan salah ('' = boleh disimpan).
// wide: dialog lebar dua kolom (untuk isian panjang); isian dengan penuh: true memakai selebar dialog.
export function showDialog({ title, fields, ok = 'OK', cancel = 'Batal', note = '', live = null, wide = false, periksa = null }) {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'modal-backdrop';
    const rows = fields
      .map((f) => {
        if (f.type === 'section') return `<div class="modal-section">${f.label}</div>`;
        if (f.type === 'select') {
          const opts = f.options.map((o) => `<option value="${escapeAttr(o.value)}" ${String(o.value) === String(f.value) ? 'selected' : ''}>${o.label}</option>`).join('');
          return `<label class="modal-field${f.penuh ? ' penuh' : ''}"><span>${f.label}</span><span class="modal-input"><select data-key="${f.key}">${opts}</select></span></label>`;
        }
        if (f.type === 'checkbox') {
          return `<label class="modal-check"><input type="checkbox" data-key="${f.key}" ${f.value ? 'checked' : ''}/> ${f.label}</label>`;
        }
        if (f.type === 'paragraf') return `<label class="modal-field penuh"><span>${f.label}</span><span class="modal-input"><textarea rows="${f.baris || 3}" data-key="${f.key}" spellcheck="false">${escapeAttr(f.value ?? '')}</textarea></span></label>`;
        if (f.type === 'warna') return `<label class="modal-field"><span>${f.label}</span><span class="modal-input"><input type="color" data-key="${f.key}" value="${escapeAttr(f.value)}"/></span></label>`;
        const v = f.type === 'number' ? String(f.value).replace('.', ',') : f.value ?? '';
        return `<label class="modal-field${f.penuh ? ' penuh' : ''}"><span>${f.label}</span><span class="modal-input"><input type="text" data-key="${f.key}" data-type="${f.type || 'text'}" value="${escapeAttr(v)}" />${f.satuan ? `<em>${f.satuan}</em>` : ''}</span></label>`;
      })
      .join('');
    back.innerHTML = `<form class="modal${wide ? ' wide' : ''}"><h2>${title}</h2>${note ? `<p class="modal-note">${note}</p>` : ''}<div class="modal-body">${rows}</div>${live ? '<div class="modal-live"></div>' : ''}<div class="modal-error"></div><div class="modal-actions"><button type="button" class="modal-cancel">${cancel}</button><button type="submit" class="modal-ok">${ok}</button></div></form>`;
    document.body.appendChild(back);
    const form = back.querySelector('form');
    const first = form.querySelector('input[type=text], textarea');
    // fokus ditunda satu giliran: tombol Enter yang membuka dialog ini tidak boleh langsung menekan OK
    if (first) {
      setTimeout(() => {
        first.focus();
        first.select();
      }, 0);
    }
    // nilai isian saat ini (tanpa validasi) untuk kotak info
    const current = () => {
      const out = {};
      for (const f of fields) {
        if (f.type === 'section') continue;
        const el = form.querySelector(`[data-key="${f.key}"]`);
        if (f.type === 'checkbox') out[f.key] = el.checked;
        else if (f.type === 'select') out[f.key] = el.value;
        else if (f.type === 'number') {
          const n = parseFloat(el.value.replace(',', '.'));
          out[f.key] = Number.isFinite(n) ? (f.integer ? Math.round(n) : n) : f.value;
        } else out[f.key] = el.value.trim();
      }
      return out;
    };
    if (live) {
      const box = form.querySelector('.modal-live');
      const upd = () => {
        try {
          box.innerHTML = live(current());
        } catch (err) {
          box.textContent = '';
        }
      };
      form.addEventListener('input', upd);
      form.addEventListener('change', upd);
      upd();
    }
    const done = (val) => {
      back.remove();
      resolve(val);
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const out = {};
      for (const f of fields) {
        if (f.type === 'section') continue;
        const el = form.querySelector(`[data-key="${f.key}"]`);
        if (f.type === 'checkbox') out[f.key] = el.checked;
        else if (f.type === 'select') out[f.key] = el.value;
        else if (f.type === 'number') {
          const n = parseFloat(el.value.replace(',', '.'));
          if (!Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) {
            form.querySelector('.modal-error').textContent = `${f.label}: isi angka${f.min !== undefined ? ` ${f.min}–${f.max}` : ''}`;
            el.focus();
            return;
          }
          out[f.key] = f.integer ? Math.round(n) : n;
        } else out[f.key] = el.value.trim();
      }
      const salah = periksa ? periksa(out) : '';
      if (salah) {
        form.querySelector('.modal-error').textContent = salah;
        return;
      }
      done(out);
    });
    back.querySelector('.modal-cancel').addEventListener('click', () => done(null));
    back.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') done(null);
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); // di isian beberapa baris, Enter = baris baru
    });
    back.addEventListener('mousedown', (e) => {
      if (e.target === back) done(null);
    });
  });
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

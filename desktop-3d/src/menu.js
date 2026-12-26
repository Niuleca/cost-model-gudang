// Baris menu tarik-turun (Berkas, Edit, Tampilan, ...), digambar sendiri agar sesuai gaya aplikasi.
export function buildMenuBar(root, menus) {
  let open = null;

  const close = () => {
    root.querySelectorAll('.menu.open').forEach((m) => m.classList.remove('open'));
    open = null;
  };

  const renderItems = (list, items) => {
    list.innerHTML = '';
    for (const it of items) {
      if (it === '-') {
        list.insertAdjacentHTML('beforeend', '<div class="menu-sep"></div>');
        continue;
      }
      if (it.head) {
        list.insertAdjacentHTML('beforeend', `<div class="menu-head">${it.head}</div>`);
        continue;
      }
      const el = document.createElement('div');
      el.className = 'menu-item';
      const disabled = it.enabled && !it.enabled();
      if (disabled) el.classList.add('disabled');
      const check = it.checked ? (it.checked() ? '✓' : '') : '';
      el.innerHTML = `<span class="menu-check">${check}</span><span class="menu-label">${it.label}</span><span class="menu-key">${it.key || (it.items ? '▸' : '')}</span>`;
      if (it.items) {
        el.classList.add('has-sub');
        if (!disabled) {
          const sub = document.createElement('div');
          sub.className = 'menu-list sub';
          renderItems(sub, typeof it.items === 'function' ? it.items() : it.items);
          el.appendChild(sub);
          // daftar panjang digeser ke atas supaya tidak keluar layar
          el.addEventListener('mouseenter', () => {
            sub.style.top = '';
            sub.classList.remove('kiri');
            if (sub.getBoundingClientRect().right > window.innerWidth - 4) sub.classList.add('kiri');
            const lebih = sub.getBoundingClientRect().bottom - window.innerHeight + 6;
            if (lebih > 0) sub.style.top = `${-6 - lebih}px`;
          });
        }
      } else if (!disabled) {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          close();
          it.action();
        });
      }
      list.appendChild(el);
    }
  };

  for (const m of menus) {
    const menu = document.createElement('div');
    menu.className = 'menu';
    const title = document.createElement('div');
    title.className = 'menu-title';
    title.textContent = m.label;
    const list = document.createElement('div');
    list.className = 'menu-list';
    menu.append(title, list);
    const show = () => {
      close();
      renderItems(list, m.items); // status centang/aktif dihitung ulang setiap dibuka
      list.classList.remove('kanan');
      menu.classList.add('open');
      if (list.getBoundingClientRect().right > window.innerWidth - 4) list.classList.add('kanan');
      open = menu;
    };
    title.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (open === menu) close();
      else show();
    });
    title.addEventListener('mouseenter', () => {
      if (open && open !== menu) show();
    });
    root.appendChild(menu);
  }

  document.addEventListener('mousedown', (e) => {
    if (open && !root.contains(e.target)) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) close();
  });
  return { close, isOpen: () => !!open };
}

// Proses utama Electron: jendela aplikasi + dialog berkas (semua offline).
const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let win;

// Pakai kartu grafis sungguhan walau driver-nya masuk daftar blokir Chromium, dan pilih GPU
// yang kuat pada laptop dengan dua GPU. Tanpa ini sebagian laptop Windows menggambar 3D
// dengan prosesor (lambat sekali, orbit/geser terasa macet-macet).
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu');

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#1d2436',
    icon: path.join(__dirname, 'build', 'icon.png'),
    title: 'Esa',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.removeMenu(); // menu digambar oleh aplikasi sendiri
  win.loadFile(path.join(__dirname, 'index.html'));
  // tidak membuka tautan/jendela luar
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  // perubahan belum disimpan -> tanya sebelum menutup
  win.webContents.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Tutup tanpa menyimpan', 'Batal'],
      defaultId: 1,
      cancelId: 1,
      title: 'Esa',
      message: 'Ada perubahan yang belum disimpan. Tetap tutup?',
    });
    if (choice === 0) {
      fs.rmSync(cadanganSesi(), { force: true }); // sengaja dibuang oleh pengguna
      e.preventDefault();
    }
  });
}

const FILTER_SAVE = [{ name: 'Model Esa', extensions: ['esa'] }];
const FILTER_OPEN = [{ name: 'Model Esa', extensions: ['esa', 'rancang'] }];
// berkas yang pernah dibuka/disimpan lewat dialog; hanya ini yang boleh dibaca ulang (Kembalikan)
const known = new Set();

// tulis lewat berkas sementara supaya berkas lama tidak rusak bila listrik mati di tengah jalan
function tulisAman(target, data) {
  const tmp = target + '.tmp';
  fs.writeFileSync(tmp, data, 'utf8');
  fs.renameSync(tmp, target);
}

// ---------- daftar berkas terakhir ----------
const berkasTerakhir = () => path.join(app.getPath('userData'), 'terakhir.json');
function daftarTerakhir() {
  try {
    const l = JSON.parse(fs.readFileSync(berkasTerakhir(), 'utf8'));
    return Array.isArray(l) ? l.filter((r) => r && typeof r.path === 'string') : [];
  } catch {
    return [];
  }
}
const tulisTerakhir = (l) => {
  try { tulisAman(berkasTerakhir(), JSON.stringify(l)); } catch { /* daftar saja; jangan gagalkan simpan/buka */ }
};
const catat = (p) => {
  known.add(p);
  tulisTerakhir([{ path: p, waktu: Date.now() }, ...daftarTerakhir().filter((r) => r.path !== p)].slice(0, 12));
};

ipcMain.handle('recent:list', () => daftarTerakhir().filter((r) => fs.existsSync(r.path)));
ipcMain.handle('recent:remove', (_e, p) => tulisTerakhir(daftarTerakhir().filter((r) => r.path !== p)));
ipcMain.handle('recent:open', (_e, p) => {
  if (!daftarTerakhir().some((r) => r.path === p) || !fs.existsSync(p)) return null;
  const data = fs.readFileSync(p, 'utf8');
  catat(p);
  return { path: p, data };
});

// ---------- simpan otomatis: satu cadangan per sesi, tersisa hanya bila aplikasi tidak ditutup wajar ----------
const SESI = `${Date.now()}-${process.pid}`;
const folderCadangan = () => path.join(app.getPath('userData'), 'pemulihan');
const cadangan = (id) => path.join(folderCadangan(), String(id).replace(/[^0-9-]/g, '') + '.json');
const cadanganSesi = () => cadangan(SESI);
const bacaCadangan = (id) => {
  try { return JSON.parse(fs.readFileSync(cadangan(id), 'utf8')); } catch { return null; }
};

ipcMain.handle('auto:write', (_e, { data, path: asal }) => {
  fs.mkdirSync(folderCadangan(), { recursive: true });
  tulisAman(cadanganSesi(), JSON.stringify({ path: asal || null, waktu: Date.now(), data }));
});
ipcMain.handle('auto:list', () => {
  let nama = [];
  try { nama = fs.readdirSync(folderCadangan()); } catch { return []; }
  return nama
    .filter((n) => n.endsWith('.json') && n !== SESI + '.json')
    .map((n) => {
      const id = n.slice(0, -5);
      const c = bacaCadangan(id);
      return c && { id, path: c.path, waktu: c.waktu };
    })
    .filter(Boolean)
    .sort((a, b) => b.waktu - a.waktu);
});
ipcMain.handle('auto:read', (_e, id) => {
  const c = bacaCadangan(id);
  if (!c) return null;
  if (c.path) known.add(c.path);
  return { path: c.path, data: c.data };
});
ipcMain.handle('auto:remove', (_e, id) => fs.rmSync(id ? cadangan(id) : cadanganSesi(), { force: true }));

ipcMain.handle('file:save', async (_e, { data, path: current }) => {
  let target = current;
  if (!target) {
    const r = await dialog.showSaveDialog(win, { title: 'Simpan model', filters: FILTER_SAVE, defaultPath: 'model.esa' });
    if (r.canceled || !r.filePath) return null;
    target = r.filePath;
  }
  tulisAman(target, data);
  catat(target);
  return target;
});

ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Buka model', filters: FILTER_OPEN, properties: ['openFile'] });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  catat(p);
  return { path: p, data: fs.readFileSync(p, 'utf8') };
});

// berkas aset (model 3D luar, HDRI) dibaca sebagai biner
ipcMain.handle('file:openAsset', async (_e, { name, extensions }) => {
  const r = await dialog.showOpenDialog(win, { title: 'Pilih berkas', filters: [{ name: String(name || 'Berkas'), extensions: (extensions || []).map(String) }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  return { name: path.basename(p), data: new Uint8Array(fs.readFileSync(p)) };
});

// simpan beberapa berkas sekaligus: satu dialog, akhiran per berkas (mis. model_render.png, model_ao.png)
ipcMain.handle('file:exportMany', async (_e, { files, defaultName }) => {
  const safe = String(defaultName || 'render.png').replace(/[<>:"/\\|?*]/g, '_');
  const r = await dialog.showSaveDialog(win, { title: 'Simpan semua pass', filters: [{ name: 'Gambar PNG', extensions: ['png'] }], defaultPath: safe });
  if (r.canceled || !r.filePath) return null;
  const base = r.filePath.replace(/\.png$/i, '');
  const out = [];
  for (const f of files) {
    const suffix = String(f.suffix).replace(/[^a-zA-Z0-9_-]/g, '');
    const target = `${base}_${suffix}.png`;
    fs.writeFileSync(target, Buffer.from(f.data));
    out.push(target);
  }
  return out;
});

ipcMain.handle('file:read', async (_e, p) => {
  if (!known.has(p) || !fs.existsSync(p)) return null;
  return { path: p, data: fs.readFileSync(p, 'utf8') };
});

ipcMain.handle('file:export', async (_e, { data, ext, name, defaultName }) => {
  const safe = String(defaultName || 'model.' + ext).replace(/[<>:"/\\|?*]/g, '_');
  const r = await dialog.showSaveDialog(win, { title: 'Ekspor', filters: [{ name, extensions: [ext] }], defaultPath: safe });
  if (r.canceled || !r.filePath) return null;
  // teks (OBJ) atau biner (xlsx dari Uint8Array)
  if (typeof data === 'string') fs.writeFileSync(r.filePath, data, 'utf8');
  else fs.writeFileSync(r.filePath, Buffer.from(data));
  return r.filePath;
});

// link pembelian dibuka di peramban; hanya alamat web
ipcMain.handle('shell:openLink', async (_e, url) => {
  let u;
  try { u = new URL(String(url)); } catch { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  await shell.openExternal(u.href);
  return true;
});

Menu.setApplicationMenu(null);

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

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
    if (choice === 0) e.preventDefault();
  });
}

const FILTER_SAVE = [{ name: 'Model Esa', extensions: ['esa'] }];
const FILTER_OPEN = [{ name: 'Model Esa', extensions: ['esa', 'rancang'] }];
// berkas yang pernah dibuka/disimpan lewat dialog; hanya ini yang boleh dibaca ulang (Kembalikan)
const known = new Set();

ipcMain.handle('file:save', async (_e, { data, path: current }) => {
  let target = current;
  if (!target) {
    const r = await dialog.showSaveDialog(win, { title: 'Simpan model', filters: FILTER_SAVE, defaultPath: 'model.esa' });
    if (r.canceled || !r.filePath) return null;
    target = r.filePath;
  }
  fs.writeFileSync(target, data, 'utf8');
  known.add(target);
  return target;
});

ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Buka model', filters: FILTER_OPEN, properties: ['openFile'] });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  known.add(p);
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

// Proses utama Electron: jendela aplikasi + dialog berkas (semua offline).
const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#1d2436',
    title: 'Rancang',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenuBarVisibility(false);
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
      title: 'Rancang',
      message: 'Ada perubahan yang belum disimpan. Tetap tutup?',
    });
    if (choice === 0) e.preventDefault();
  });
}

const FILTER = [{ name: 'Model Rancang', extensions: ['rancang'] }];

ipcMain.handle('file:save', async (_e, { data, path: current }) => {
  let target = current;
  if (!target) {
    const r = await dialog.showSaveDialog(win, { title: 'Simpan model', filters: FILTER, defaultPath: 'model.rancang' });
    if (r.canceled || !r.filePath) return null;
    target = r.filePath;
  }
  fs.writeFileSync(target, data, 'utf8');
  return target;
});

ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Buka model', filters: FILTER, properties: ['openFile'] });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  return { path: p, data: fs.readFileSync(p, 'utf8') };
});

ipcMain.handle('file:export', async (_e, { data, ext, name }) => {
  const r = await dialog.showSaveDialog(win, { title: 'Ekspor', filters: [{ name, extensions: [ext] }], defaultPath: 'model.' + ext });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, data, 'utf8');
  return r.filePath;
});

Menu.setApplicationMenu(
  Menu.buildFromTemplate([
    {
      label: 'Lihat',
      submenu: [{ role: 'reload', label: 'Muat ulang' }, { role: 'toggleDevTools', label: 'Alat pengembang' }, { role: 'togglefullscreen', label: 'Layar penuh' }],
    },
  ])
);

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

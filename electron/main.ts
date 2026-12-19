// Proses utama Electron: jendela, menu, dialog berkas, autosave, dan asosiasi file .gudang3d.
// Aplikasi ini offline: tidak ada permintaan jaringan, dan navigasi ke luar diblokir.
import { BrowserWindow, Menu, app, dialog, ipcMain, protocol, shell } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  CH,
  FILE_EXTENSION,
  type AppInfo,
  type AutosavePayload,
  type FileReadResult,
  type MenuAction,
} from './ipc';
import { buildMenu } from './menu';

const DEV_URL = 'http://localhost:5173';
// Server pengembangan hanya dipakai bila diminta lewat GUDANG3D_DEV=1 (lihat skrip dev:electron).
// Tanpa itu, aplikasi selalu memuat hasil build di folder dist, termasuk saat dijalankan
// dengan `npm start`.
const isDev = !app.isPackaged && process.env.GUDANG3D_DEV === '1';

/**
 * Halaman disajikan lewat protokol app:// sendiri, bukan file://.
 * Dengan file://, asal halaman dianggap kosong sehingga Content-Security-Policy
 * memblokir skrip modul dan halaman tampil kosong.
 */
const APP_SCHEME = 'app';
const APP_ORIGIN = `${APP_SCHEME}://local`;
const distDir = (): string => path.join(__dirname, '..', 'dist');

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

/**
 * Tipe MIME ditentukan sendiri. Modul JavaScript ditolak browser bila tipenya
 * bukan text/javascript, dan halaman akan tampil kosong tanpa pesan apa pun.
 */
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

/** Menyajikan isi folder dist. Permintaan di luar folder itu ditolak. */
function registerAppProtocol(): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const root = distDir();
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    const target = path.join(root, pathname === '/' ? 'index.html' : pathname);
    if (target !== root && !target.startsWith(root + path.sep)) {
      return new Response('Akses ditolak', { status: 403 });
    }
    try {
      const body = await fs.readFile(target);
      return new Response(new Uint8Array(body), {
        status: 200,
        headers: { 'content-type': MIME[path.extname(target).toLowerCase()] ?? 'application/octet-stream' },
      });
    } catch {
      return new Response('Berkas tidak ditemukan', { status: 404 });
    }
  });
}
const FILE_FILTERS = [{ name: 'Proyek Gudang3D', extensions: [FILE_EXTENSION] }];
/** Batas aman: file proyek yang wajar jauh di bawah ini. */
const MAX_FILE_BYTES = 64 * 1024 * 1024;

let mainWindow: BrowserWindow | null = null;
let pendingOpenPath: string | null = null;
let isDirty = false;
let forceClose = false;

function autosavePath(): string {
  return path.join(app.getPath('userData'), 'autosave.json');
}

/** Mengambil path .gudang3d dari argumen baris perintah (Windows: klik dua kali file). */
function filePathFromArgv(argv: string[]): string | null {
  for (const a of argv.slice(1)) {
    if (a.startsWith('-')) continue;
    if (a.toLowerCase().endsWith(`.${FILE_EXTENSION}`)) return a;
  }
  return null;
}

function sendOpenPath(win: BrowserWindow, filePath: string): void {
  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', () => win.webContents.send(CH.openPath, filePath));
  } else {
    win.webContents.send(CH.openPath, filePath);
  }
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#11161d',
    show: false,
    title: app.name,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Offline: tidak ada jendela baru dan tidak ada navigasi keluar dari aplikasi.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? url.startsWith(DEV_URL) : url.startsWith(APP_ORIGIN);
    if (!allowed) event.preventDefault();
  });

  // Konfirmasi sebelum menutup bila ada perubahan yang belum disimpan.
  win.on('close', (event) => {
    if (forceClose || !isDirty) return;
    event.preventDefault();
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: ['Simpan', 'Tutup Tanpa Menyimpan', 'Batal'],
      defaultId: 0,
      cancelId: 2,
      message: 'Proyek ini punya perubahan yang belum disimpan.',
      detail: 'Simpan dulu sebelum menutup?',
    });
    if (choice === 0) {
      win.webContents.send(CH.closeRequest);
    } else if (choice === 1) {
      forceClose = true;
      win.close();
    }
  });

  void win.loadURL(isDev ? DEV_URL : `${APP_ORIGIN}/index.html`);
  win.webContents.on('did-fail-load', (_e, code, description, url) => {
    dialog.showErrorBox('Gagal memuat tampilan', `${description} (${code})\n${url}`);
  });
  // Pesan dari halaman diteruskan ke keluaran proses, supaya masalah bisa dilacak
  // dengan menjalankan aplikasi dari terminal.
  win.webContents.on('console-message', (event) => {
    if (event.level === 'error' || event.level === 'warning') {
      process.stderr.write(`[halaman:${event.level}] ${event.message} (${event.sourceId}:${event.lineNumber})\n`);
    }
  });

  // macOS memakai satu menu aplikasi; Windows memakai menu per jendela.
  if (process.platform === 'darwin') Menu.setApplicationMenu(buildMenu(win));
  else win.setMenu(buildMenu(win));

  if (pendingOpenPath) {
    sendOpenPath(win, pendingOpenPath);
    pendingOpenPath = null;
  }
  return win;
}

// ---- IPC ----

ipcMain.handle(CH.openDialog, async (): Promise<FileReadResult | null> => {
  const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
  const res = await dialog.showOpenDialog(win!, {
    title: 'Buka proyek',
    filters: FILE_FILTERS,
    properties: ['openFile'],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  return readProjectFile(res.filePaths[0]!);
});

ipcMain.handle(CH.readFile, async (_e, filePath: unknown): Promise<FileReadResult | null> => {
  if (typeof filePath !== 'string' || filePath.length === 0) return null;
  return readProjectFile(filePath);
});

async function readProjectFile(filePath: string): Promise<FileReadResult> {
  const stat = await fs.stat(filePath);
  if (stat.size > MAX_FILE_BYTES) throw new Error('Berkas terlalu besar untuk dibuka.');
  const text = await fs.readFile(filePath, 'utf8');
  return { path: filePath, text };
}

ipcMain.handle(
  CH.saveDialog,
  async (_e, suggestedName: unknown): Promise<string | null> => {
    const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
    const base = typeof suggestedName === 'string' && suggestedName ? suggestedName : 'Proyek';
    const res = await dialog.showSaveDialog(win!, {
      title: 'Simpan proyek',
      defaultPath: `${base}.${FILE_EXTENSION}`,
      filters: FILE_FILTERS,
    });
    return res.canceled || !res.filePath ? null : res.filePath;
  },
);

ipcMain.handle(CH.writeFile, async (_e, filePath: unknown, text: unknown): Promise<boolean> => {
  if (typeof filePath !== 'string' || typeof text !== 'string') return false;
  // Tulis ke file sementara lalu ganti nama: file lama tidak rusak bila gagal di tengah jalan.
  const tmp = `${filePath}.tmp`;
  await fs.writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, filePath);
  return true;
});

ipcMain.handle(CH.autosaveWrite, async (_e, payload: unknown): Promise<boolean> => {
  const p = payload as AutosavePayload | undefined;
  if (!p || typeof p.text !== 'string') return false;
  const target = autosavePath();
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(`${target}.tmp`, JSON.stringify(p), 'utf8');
  await fs.rename(`${target}.tmp`, target);
  return true;
});

ipcMain.handle(CH.autosaveRead, async (): Promise<AutosavePayload | null> => {
  try {
    const text = await fs.readFile(autosavePath(), 'utf8');
    const data = JSON.parse(text) as AutosavePayload;
    return typeof data?.text === 'string' ? data : null;
  } catch {
    return null;
  }
});

ipcMain.handle(CH.autosaveClear, async (): Promise<boolean> => {
  await fs.rm(autosavePath(), { force: true });
  return true;
});

ipcMain.handle(
  CH.exportPng,
  async (_e, dataUrl: unknown, suggestedName: unknown): Promise<string | null> => {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) return null;
    const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
    const base = typeof suggestedName === 'string' && suggestedName ? suggestedName : 'Layout';
    const res = await dialog.showSaveDialog(win!, {
      title: 'Ekspor gambar',
      defaultPath: `${base}.png`,
      filters: [{ name: 'Gambar PNG', extensions: ['png'] }],
    });
    if (res.canceled || !res.filePath) return null;
    const base64 = dataUrl.slice('data:image/png;base64,'.length);
    await fs.writeFile(res.filePath, Buffer.from(base64, 'base64'));
    return res.filePath;
  },
);

ipcMain.on(CH.setDirty, (_e, dirty: unknown) => {
  isDirty = dirty === true;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setDocumentEdited?.(isDirty);
});

ipcMain.handle(CH.confirmDiscard, async (_e, message: unknown): Promise<boolean> => {
  const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
  const res = await dialog.showMessageBox(win!, {
    type: 'warning',
    buttons: ['Lanjutkan', 'Batal'],
    defaultId: 1,
    cancelId: 1,
    message: typeof message === 'string' ? message : 'Perubahan yang belum disimpan akan hilang.',
  });
  return res.response === 0;
});

ipcMain.handle(CH.showMessage, async (_e, message: unknown, detail: unknown): Promise<void> => {
  const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
  await dialog.showMessageBox(win!, {
    type: 'info',
    buttons: ['OK'],
    message: typeof message === 'string' ? message : '',
    detail: typeof detail === 'string' ? detail : undefined,
  });
});

ipcMain.handle(CH.appInfo, (): AppInfo => ({
  name: app.name,
  version: app.getVersion(),
  platform: process.platform,
  userDataPath: app.getPath('userData'),
}));

// ---- Siklus hidup ----

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const fromArgv = filePathFromArgv(argv);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (fromArgv) sendOpenPath(mainWindow, fromArgv);
    }
  });

  // macOS: klik dua kali file .gudang3d di Finder.
  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (mainWindow) sendOpenPath(mainWindow, filePath);
    else pendingOpenPath = filePath;
  });

  void app.whenReady().then(() => {
    registerAppProtocol();
    pendingOpenPath ??= filePathFromArgv(process.argv);
    mainWindow = createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

/** Dipanggil renderer setelah penyimpanan terakhir selesai, supaya jendela benar-benar tertutup. */
ipcMain.on('window:allowClose', () => {
  forceClose = true;
  mainWindow?.close();
});

export type { MenuAction };

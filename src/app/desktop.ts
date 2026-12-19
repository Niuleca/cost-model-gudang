// Akses ke fungsi desktop (dialog berkas, autosave) lewat preload Electron.
// Bila dijalankan di browser biasa (mode dev tanpa Electron), dipakai pengganti berbasis
// unduhan file supaya aplikasi tetap bisa diuji.
import type { Gudang3dApi } from '../../electron/preload';
import type { AutosavePayload, FileReadResult, MenuAction } from '../../electron/ipc';

declare global {
  interface Window {
    gudang3d?: Gudang3dApi;
  }
}

export const isDesktop = (): boolean => typeof window !== 'undefined' && window.gudang3d !== undefined;

const AUTOSAVE_KEY = 'gudang3d:autosave';
const noop = (): (() => void) => () => undefined;

/** True saat berjalan sebagai aplikasi Android/iOS, bukan di dalam peramban. */
export const isNativeApp = (): boolean => {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return typeof cap?.isNativePlatform === 'function' && cap.isNativePlatform();
};

/**
 * Menyimpan berkas di aplikasi Android/iOS. Cara unduhan ala peramban tidak bekerja
 * di dalam WebView, jadi berkas ditulis ke folder Dokumen aplikasi lalu ditawarkan
 * untuk dibagikan (disalin ke Files, dikirim ke WhatsApp, dan seterusnya).
 */
async function saveNative(fileName: string, text: string): Promise<boolean> {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  const result = await Filesystem.writeFile({
    path: fileName,
    data: text,
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
    recursive: true,
  });
  try {
    const { Share } = await import('@capacitor/share');
    const can = await Share.canShare();
    if (can.value) {
      await Share.share({ title: fileName, url: result.uri, dialogTitle: 'Simpan atau kirim proyek' });
    }
  } catch {
    // Berbagi gagal atau dibatalkan pengguna; berkasnya sudah tersimpan, jadi tidak apa-apa.
  }
  return true;
}

/** Menyimpan gambar PNG di aplikasi Android/iOS. */
async function savePngNative(fileName: string, dataUrl: string): Promise<string> {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const result = await Filesystem.writeFile({
    path: fileName,
    data: base64,
    directory: Directory.Documents,
    recursive: true,
  });
  try {
    const { Share } = await import('@capacitor/share');
    const can = await Share.canShare();
    if (can.value) await Share.share({ title: fileName, url: result.uri, dialogTitle: 'Simpan atau kirim gambar' });
  } catch {
    /* diabaikan */
  }
  return fileName;
}

/** Pengganti saat berjalan di browser: dialog diganti input file dan unduhan. */
const webFallback: Gudang3dApi = {
  openDialog: () =>
    new Promise<FileReadResult | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.gudang3d,application/json';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        void file.text().then((text) => resolve({ path: file.name, text }));
      };
      input.click();
    }),
  readFile: () => Promise.resolve(null),
  saveDialog: (suggestedName: string) => Promise.resolve(`${suggestedName}.gudang3d`),
  writeFile: (filePath: string, text: string) => {
    if (isNativeApp()) return saveNative(filePath, text);
    download(new Blob([text], { type: 'application/json' }), filePath);
    return Promise.resolve(true);
  },
  autosaveWrite: (payload: AutosavePayload) => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
    } catch {
      /* penyimpanan browser bisa penuh atau diblokir; autosave bukan hal wajib */
    }
    return Promise.resolve(true);
  },
  autosaveRead: () => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      return Promise.resolve(raw ? (JSON.parse(raw) as AutosavePayload) : null);
    } catch {
      return Promise.resolve(null);
    }
  },
  autosaveClear: () => {
    try {
      localStorage.removeItem(AUTOSAVE_KEY);
    } catch {
      /* diabaikan */
    }
    return Promise.resolve(true);
  },
  exportPng: (dataUrl: string, suggestedName: string) => {
    if (isNativeApp()) return savePngNative(`${suggestedName}.png`, dataUrl);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${suggestedName}.png`;
    a.click();
    return Promise.resolve(`${suggestedName}.png`);
  },
  setDirty: () => undefined,
  confirmDiscard: (message: string) => Promise.resolve(window.confirm(message)),
  showMessage: (message: string, detail?: string) => {
    window.alert(detail ? `${message}\n\n${detail}` : message);
    return Promise.resolve();
  },
  appInfo: () =>
    Promise.resolve({
      name: 'Gudang3D',
      version: '0.1.0',
      platform: 'browser' as never,
      userDataPath: '',
    }),
  allowClose: () => undefined,
  onMenu: noop,
  onOpenPath: noop,
  onCloseRequest: noop,
};

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const desktop: Gudang3dApi = new Proxy({} as Gudang3dApi, {
  get(_t, prop: string) {
    const api = (window.gudang3d ?? webFallback) as unknown as Record<string, unknown>;
    return api[prop];
  },
});

export type { MenuAction };

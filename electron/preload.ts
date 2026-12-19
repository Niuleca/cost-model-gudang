// Jembatan sempit antara halaman dan proses utama. Halaman tidak pernah dapat akses Node
// langsung: hanya fungsi di bawah ini yang tersedia sebagai window.gudang3d.
import { contextBridge, ipcRenderer } from 'electron';
import { CH, type AppInfo, type AutosavePayload, type FileReadResult, type MenuAction } from './ipc';

const api = {
  openDialog: (): Promise<FileReadResult | null> => ipcRenderer.invoke(CH.openDialog),
  readFile: (filePath: string): Promise<FileReadResult | null> => ipcRenderer.invoke(CH.readFile, filePath),
  saveDialog: (suggestedName: string): Promise<string | null> => ipcRenderer.invoke(CH.saveDialog, suggestedName),
  writeFile: (filePath: string, text: string): Promise<boolean> =>
    ipcRenderer.invoke(CH.writeFile, filePath, text),

  autosaveWrite: (payload: AutosavePayload): Promise<boolean> => ipcRenderer.invoke(CH.autosaveWrite, payload),
  autosaveRead: (): Promise<AutosavePayload | null> => ipcRenderer.invoke(CH.autosaveRead),
  autosaveClear: (): Promise<boolean> => ipcRenderer.invoke(CH.autosaveClear),

  exportPng: (dataUrl: string, suggestedName: string): Promise<string | null> =>
    ipcRenderer.invoke(CH.exportPng, dataUrl, suggestedName),

  setDirty: (dirty: boolean): void => ipcRenderer.send(CH.setDirty, dirty),
  confirmDiscard: (message: string): Promise<boolean> => ipcRenderer.invoke(CH.confirmDiscard, message),
  showMessage: (message: string, detail?: string): Promise<void> =>
    ipcRenderer.invoke(CH.showMessage, message, detail),
  appInfo: (): Promise<AppInfo> => ipcRenderer.invoke(CH.appInfo),
  allowClose: (): void => ipcRenderer.send('window:allowClose'),

  onMenu: (cb: (action: MenuAction) => void): (() => void) => {
    const h = (_e: unknown, action: MenuAction): void => cb(action);
    ipcRenderer.on(CH.menu, h);
    return () => ipcRenderer.removeListener(CH.menu, h);
  },
  onOpenPath: (cb: (filePath: string) => void): (() => void) => {
    const h = (_e: unknown, filePath: string): void => cb(filePath);
    ipcRenderer.on(CH.openPath, h);
    return () => ipcRenderer.removeListener(CH.openPath, h);
  },
  onCloseRequest: (cb: () => void): (() => void) => {
    const h = (): void => cb();
    ipcRenderer.on(CH.closeRequest, h);
    return () => ipcRenderer.removeListener(CH.closeRequest, h);
  },
};

export type Gudang3dApi = typeof api;

contextBridge.exposeInMainWorld('gudang3d', api);

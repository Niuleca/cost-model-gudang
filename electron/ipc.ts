// Nama channel IPC dan bentuk datanya. Dipakai bersama oleh main, preload, dan renderer.
// File ini sengaja tidak mengimpor apa pun supaya aman dipakai di ketiga sisi.

export const FILE_EXTENSION = 'gudang3d';

export const CH = {
  openDialog: 'file:openDialog',
  saveDialog: 'file:saveDialog',
  readFile: 'file:read',
  writeFile: 'file:write',
  autosaveWrite: 'autosave:write',
  autosaveRead: 'autosave:read',
  autosaveClear: 'autosave:clear',
  exportPng: 'export:png',
  setDirty: 'window:setDirty',
  confirmDiscard: 'window:confirmDiscard',
  showMessage: 'window:showMessage',
  appInfo: 'app:info',
  // main -> renderer
  menu: 'menu:action',
  openPath: 'file:openPath',
  closeRequest: 'window:closeRequest',
} as const;

export interface FileReadResult {
  path: string;
  text: string;
}

export interface AutosavePayload {
  savedAt: string;
  text: string;
  filePath: string | null;
}

export interface AppInfo {
  name: string;
  version: string;
  platform: NodeJS.Platform;
  userDataPath: string;
}

/** Aksi menu yang dikirim main ke renderer. */
export type MenuAction =
  | 'new'
  | 'open'
  | 'save'
  | 'saveAs'
  | 'exportPng'
  | 'undo'
  | 'redo'
  | 'delete'
  | 'copy'
  | 'paste'
  | 'duplicate'
  | 'selectAll'
  | 'view2d'
  | 'view3d'
  | 'zoomExtents'
  | 'toggleGridSnap'
  | 'togglePallets'
  | 'modeLayout'
  | 'modeModel'
  | 'help';

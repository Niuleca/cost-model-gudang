// Jembatan aman antara tampilan dan proses utama.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('esa', {
  save: (args) => ipcRenderer.invoke('file:save', args),
  open: () => ipcRenderer.invoke('file:open'),
  read: (path) => ipcRenderer.invoke('file:read', path),
  openAsset: (args) => ipcRenderer.invoke('file:openAsset', args),
  exportMany: (args) => ipcRenderer.invoke('file:exportMany', args),
  openLink: (url) => ipcRenderer.invoke('shell:openLink', url),
  exportFile: (args) => ipcRenderer.invoke('file:export', args),
});

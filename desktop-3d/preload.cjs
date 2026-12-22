// Jembatan aman antara tampilan dan proses utama.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('esa', {
  save: (args) => ipcRenderer.invoke('file:save', args),
  open: () => ipcRenderer.invoke('file:open'),
  read: (path) => ipcRenderer.invoke('file:read', path),
  terakhir: () => ipcRenderer.invoke('recent:list'),
  terakhirBuka: (path) => ipcRenderer.invoke('recent:open', path),
  terakhirHapus: (path) => ipcRenderer.invoke('recent:remove', path),
  otomatisTulis: (args) => ipcRenderer.invoke('auto:write', args),
  otomatisDaftar: () => ipcRenderer.invoke('auto:list'),
  otomatisBaca: (id) => ipcRenderer.invoke('auto:read', id),
  otomatisHapus: (id) => ipcRenderer.invoke('auto:remove', id),
  openAsset: (args) => ipcRenderer.invoke('file:openAsset', args),
  exportMany: (args) => ipcRenderer.invoke('file:exportMany', args),
  openLink: (url) => ipcRenderer.invoke('shell:openLink', url),
  exportFile: (args) => ipcRenderer.invoke('file:export', args),
});

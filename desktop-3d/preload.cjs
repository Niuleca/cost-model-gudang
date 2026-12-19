// Jembatan aman antara tampilan dan proses utama.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rancang', {
  save: (args) => ipcRenderer.invoke('file:save', args),
  open: () => ipcRenderer.invoke('file:open'),
  exportFile: (args) => ipcRenderer.invoke('file:export', args),
});

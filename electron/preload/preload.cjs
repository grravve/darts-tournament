const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dartsDesktop', {
  load: () => ipcRenderer.invoke('darts:load'),
  loadBackup: () => ipcRenderer.invoke('darts:load-backup'),
  save: (contents, previous) => ipcRenderer.invoke('darts:save', contents, previous),
  exportData: (contents) => ipcRenderer.invoke('darts:export', contents),
  toggleFullscreen: () => ipcRenderer.invoke('darts:fullscreen'),
});

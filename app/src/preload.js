const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ace', {
  getStatus: () => ipcRenderer.invoke('status'),
  retry: () => ipcRenderer.invoke('retry'),
});

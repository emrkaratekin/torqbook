const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('torqbook', {
  invoke: (channel, ...args) => ipcRenderer.invoke('torqbook', channel, ...args),
});

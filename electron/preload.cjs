const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  request: (route, body) => ipcRenderer.invoke('api', route, body),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
});

const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  loadData: force => ipcRenderer.invoke('market:load', { force: Boolean(force) }),
  exportFile: (content, filename) => ipcRenderer.invoke('file:export', { content, filename }),
  openSource: id => ipcRenderer.invoke('source:open', id),
  onProgress: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('market:progress', listener);
    return () => ipcRenderer.removeListener('market:progress', listener);
  }
});

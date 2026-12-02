// Pont minimal entre l'interface et le fichier de données.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('finance', {
  load: () => ipcRenderer.invoke('fin:load'),
  save: (text) => ipcRenderer.invoke('fin:save', text),
  openPath: (p) => ipcRenderer.invoke('fin:openPath', p),
  backups: () => ipcRenderer.invoke('fin:backups'),
  backupNow: () => ipcRenderer.invoke('fin:backupNow'),
  restore: (name) => ipcRenderer.invoke('fin:restore', name),
  addPiece: (name, bytes) => ipcRenderer.invoke('fin:addPiece', name, bytes),
  openPiece: (name) => ipcRenderer.invoke('fin:openPiece', name),
  quotes: (ticker, range, interval) => ipcRenderer.invoke('fin:quotes', ticker, range, interval),
  onExternalChange: (cb) => {
    const handler = (_e, text) => cb(text)
    ipcRenderer.on('fin:changed', handler)
    return () => ipcRenderer.removeListener('fin:changed', handler)
  },
})

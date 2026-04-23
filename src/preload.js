const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getNotes: () => ipcRenderer.invoke('get-notes'),
  saveNote: (note) => ipcRenderer.invoke('save-note', note),
  deleteNote: (noteId) => ipcRenderer.invoke('delete-note', noteId),
  createNote: (name) => ipcRenderer.invoke('create-note', name),
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  getNotesDir: () => ipcRenderer.invoke('get-notes-dir'),
  exportPDF: (title, content) => ipcRenderer.invoke('export-pdf', title, content),
  closeWindow: () => ipcRenderer.send('close-window'),
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  maximizeWindow: () => ipcRenderer.send('maximize-window')
});

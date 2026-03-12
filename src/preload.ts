import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('fileAPI', {
  openFile: () => ipcRenderer.invoke('file:open'),
  saveFile: (content: string, filePath?: string) =>
    ipcRenderer.invoke('file:save', content, filePath),
});

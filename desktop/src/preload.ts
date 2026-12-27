import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { DesktopBridge, UpdateState } from '../../shared/src/desktop.ts'

// só estas ações, sem parâmetros: a tela não recebe acesso ao Node nem aos arquivos
const bridge: DesktopBridge = {
  exportBackup: () => ipcRenderer.send('export-backup'),
  restoreBackup: () => ipcRenderer.send('restore-backup'),
  onUpdate: (listener) => {
    const receive = (_event: IpcRendererEvent, update: UpdateState | null) => listener(update)
    ipcRenderer.on('update', receive)
    ipcRenderer.send('watch-update')
    return () => ipcRenderer.off('update', receive)
  },
  downloadUpdate: () => ipcRenderer.send('download-update'),
  installUpdate: () => ipcRenderer.send('install-update'),
}

contextBridge.exposeInMainWorld('desktop', bridge)

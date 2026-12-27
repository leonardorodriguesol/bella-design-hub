import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopBridge } from '../../shared/src/desktop.ts'

// só estas duas ações, sem parâmetros: a tela não recebe acesso ao Node nem aos arquivos
const bridge: DesktopBridge = {
  exportBackup: () => ipcRenderer.send('export-backup'),
  restoreBackup: () => ipcRenderer.send('restore-backup'),
}

contextBridge.exposeInMainWorld('desktop', bridge)

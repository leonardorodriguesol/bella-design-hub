import { app, BrowserWindow } from 'electron'

/** Janela presa ao endereço local: sem Node, sem outros sites, sem janelas novas e sem permissões. */
export function createWindow(serverUrl: string) {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  })
  const { origin } = new URL(serverUrl)
  const stayLocal = (event: { url: string; preventDefault(): void }) => {
    if (new URL(event.url).origin !== origin) event.preventDefault()
  }
  const { webContents } = window
  webContents.on('will-frame-navigate', stayLocal)
  webContents.on('will-redirect', stayLocal)
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  webContents.session.setPermissionCheckHandler(() => false)
  webContents.session.setDevicePermissionHandler(() => false)
  return window
}

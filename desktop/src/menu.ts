import { app, Menu, type MenuItemConstructorOptions } from 'electron'

/** A janela não mostra a barra de menu: este menu só mantém os atalhos do teclado (copiar, zoom, recarregar). */
export function setShortcuts() {
  const view: MenuItemConstructorOptions[] = [
    { role: 'zoomIn' },
    // Ctrl e a tecla "=", sem precisar do Shift
    { role: 'zoomIn', accelerator: 'CommandOrControl+=' },
    { role: 'zoomOut' },
    { role: 'resetZoom' },
    { role: 'reload' },
  ]
  if (!app.isPackaged) view.push({ role: 'toggleDevTools' })

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'editMenu' },
      { label: 'Exibir', submenu: view },
    ]),
  )
}

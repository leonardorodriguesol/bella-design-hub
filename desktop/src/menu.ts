import { app, Menu, type MenuItemConstructorOptions } from 'electron'

export function setMenu() {
  const view: MenuItemConstructorOptions[] = [
    { role: 'zoomIn', label: 'Aumentar zoom' },
    { role: 'zoomOut', label: 'Diminuir zoom' },
    { role: 'resetZoom', label: 'Tamanho normal' },
    { type: 'separator' },
    { role: 'reload', label: 'Recarregar' },
  ]
  if (!app.isPackaged) view.push({ role: 'toggleDevTools', label: 'Ferramentas de desenvolvedor' })

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: 'Arquivo', submenu: [{ role: 'quit', label: 'Sair' }] },
      {
        label: 'Editar',
        submenu: [
          { role: 'undo', label: 'Desfazer' },
          { role: 'redo', label: 'Refazer' },
          { type: 'separator' },
          { role: 'cut', label: 'Recortar' },
          { role: 'copy', label: 'Copiar' },
          { role: 'paste', label: 'Colar' },
          { role: 'selectAll', label: 'Selecionar tudo' },
        ],
      },
      { label: 'Exibir', submenu: view },
    ]),
  )
}

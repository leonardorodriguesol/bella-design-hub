/** O que a janela do programa oferece às telas, em `window.desktop`. No navegador não existe. */
export interface DesktopBridge {
  exportBackup: () => void
  restoreBackup: () => void
}

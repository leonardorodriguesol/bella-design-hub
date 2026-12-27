/** Versão nova encontrada. Sem versão nova, é nulo. */
export interface UpdateState {
  version: string
  status: 'available' | 'downloading' | 'ready'
  /** Quanto já baixou, de 0 a 100. */
  percent: number
  /** A última tentativa de baixar falhou. */
  failed: boolean
}

/** O que a janela do programa oferece às telas, em `window.desktop`. No navegador não existe. */
export interface DesktopBridge {
  exportBackup: () => void
  restoreBackup: () => void
  /** Avisa a situação atual e cada mudança. Devolve a função que para de avisar. */
  onUpdate: (listener: (update: UpdateState | null) => void) => () => void
  downloadUpdate: () => void
  /** Fecha o programa, instala e abre de novo. */
  installUpdate: () => void
}

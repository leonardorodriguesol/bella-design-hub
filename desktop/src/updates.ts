import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { autoUpdater } from 'electron-updater'
import type { Log } from '../../server/src/lib/log.ts'
import type { UpdateState } from '../../shared/src/desktop.ts'

const FOUR_HOURS = 4 * 60 * 60 * 1000

/** Erro de rede ou de arquivo, sem dado de cliente: a mensagem pode ir para o log. Só o começo, porque ela pode trazer a resposta inteira. */
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error)).split('\n')[0]!.slice(0, 300)

/**
 * Procura versão nova nas Releases do GitHub, ao abrir e a cada 4 horas. Só baixa e instala quando a pessoa pede.
 * Sem internet, só registra no log: o programa funciona do mesmo jeito.
 */
export function startUpdates(log: Log, notify: (update: UpdateState | null) => void) {
  let update: UpdateState | null = null
  let installer: string | undefined
  // uma consulta não pode desfazer o que já está baixando ou baixado
  const busy = () => update !== null && update.status !== 'available'
  const change = (next: UpdateState) => {
    update = next
    notify(update)
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.logger = null
  // o erro também chega pela promessa; sem este ouvinte, o evento derrubaria o programa
  autoUpdater.on('error', () => {})
  autoUpdater.on('update-available', ({ version }) => {
    if (!busy()) change({ version, status: 'available', percent: 0, failed: false })
  })
  autoUpdater.on('download-progress', ({ percent }) => {
    if (update?.status === 'downloading') change({ ...update, percent: Math.floor(percent) })
  })

  const check = () => {
    if (busy()) return
    autoUpdater.checkForUpdates().catch((error: unknown) => log(`Não foi possível procurar atualização. ${reason(error)}`))
  }
  check()
  const timer = setInterval(check, FOUR_HOURS)

  return {
    current: () => update,
    stop: () => clearInterval(timer),
    async download() {
      if (update?.status !== 'available') return
      const found = update
      change({ ...found, status: 'downloading', percent: 0, failed: false })
      try {
        const [file] = await autoUpdater.downloadUpdate()
        installer = file
        change({ ...found, status: 'ready', percent: 100, failed: false })
      } catch (error) {
        log(`Não foi possível baixar a atualização. ${reason(error)}`)
        change({ ...found, status: 'available', percent: 0, failed: true })
      }
    },
    /** Abre o instalador, que espera o programa fechar. Falha se ele não abriu, por exemplo se o antivírus o apagou. */
    async install() {
      if (!installer) throw new Error('A atualização ainda não foi baixada.')
      try {
        await openInstaller(installer)
      } catch (error) {
        log(`Não foi possível abrir o instalador. ${reason(error)}`)
        throw error
      }
    },
  }
}

/** O `quitAndInstall` fecha o programa mesmo quando o instalador não abre; aqui a abertura é confirmada antes. */
async function openInstaller(file: string) {
  // como o electron-updater: atualiza mostrando o andamento e abre o programa no fim
  const child = spawn(file, ['--updated', '--force-run'], { detached: true, stdio: 'ignore' })
  await once(child, 'spawn')
  child.unref()
}

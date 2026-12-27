import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { BackupError } from '../../server/src/db/backup.ts'
import { CorruptDatabaseError } from '../../server/src/db/client.ts'
import { createFileLog, describeError } from '../../server/src/lib/log.ts'
import { startServer } from '../../server/src/server.ts'
import { exportWithDialog, restoreWithDialog, startDailyBackup } from './backup.ts'
import { setShortcuts } from './menu.ts'
import { runSmokeTest } from './smoke-test.ts'
import { createWindow } from './window.ts'

/** No pacote vêm de extraResources; em desenvolvimento, das pastas do projeto. */
const resource = (packaged: string, development: string) =>
  app.isPackaged ? path.join(process.resourcesPath, packaged) : path.join(__dirname, development)

const folders = {
  migrationsDir: resource('drizzle', '../../server/drizzle'),
  webDir: resource('web', '../../frontend/dist'),
}

if (process.argv.includes('--smoke-test')) void smokeTest()
else start()

function start() {
  // desenvolvimento não mexe nos dados do programa instalado
  if (!app.isPackaged && !app.commandLine.hasSwitch('user-data-dir')) {
    app.setPath('userData', path.join(app.getPath('appData'), 'Bella Design Hub (desenvolvimento)'))
  }
  // a trava vale por pasta de dados, por isso vem depois de defini-la
  if (!app.requestSingleInstanceLock()) {
    app.quit()
    return
  }

  const dataFolder = app.getPath('userData')
  const databaseFile = path.join(dataFolder, 'bella-design-hub.db')
  const logFile = path.join(dataFolder, 'bella-design-hub.log')
  const log = createFileLog(logFile)

  const backupsDir = path.join(dataFolder, 'backups')
  const files = { databaseFile, backupsDir, migrationsDir: folders.migrationsDir, log }

  let window: BrowserWindow | undefined
  let opened = false
  // fechando ou reiniciando: a carga interrompida da janela não é uma falha
  let leaving = false

  const restart = () => {
    leaving = true
    app.relaunch()
    app.quit()
  }

  const fail = (error: unknown) => {
    log(describeError(error))
    const reason = opened
      ? 'Ocorreu um erro inesperado e o programa precisa ser fechado. O que já estava salvo continua salvo.'
      : error instanceof BackupError
        ? error.message
        : 'Não foi possível iniciar o programa.'
    dialog.showErrorBox('Bella Design Hub', `${reason}\n\nDetalhes no arquivo de log:\n${logFile}`)
    app.exit(1)
  }

  /** A tela de backup não é alcançável com o banco danificado, por isso a restauração é oferecida aqui. */
  const failCorrupt = async (error: CorruptDatabaseError) => {
    log(describeError(error))
    for (;;) {
      const { response } = await dialog.showMessageBox({
        type: 'error',
        title: 'Bella Design Hub',
        message: 'O banco de dados está danificado e não pôde ser aberto.',
        detail: `O arquivo não foi apagado:\n${databaseFile}\n\nDetalhes no arquivo de log:\n${logFile}`,
        buttons: ['Restaurar backup...', 'Fechar'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      })
      if (response !== 0) return app.exit(1)
      if (await restoreWithDialog(files)) return restart()
    }
  }
  process.on('uncaughtException', fail)
  process.on('unhandledRejection', (error) => log(describeError(error)))

  app.on('second-instance', () => {
    if (!window || window.isDestroyed()) return
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('render-process-gone', (_event, _contents, details) => log(`A janela parou: ${details.reason}`))

  const open = async () => {
    await app.whenReady()
    const server = await startServer({ ...folders, databaseFile, backupsDir, port: 0, log })

    let stopDailyBackup = () => {}
    let closing: Promise<void> | undefined
    const close = () => {
      stopDailyBackup()
      return (closing ??= server.close())
    }

    // só sai depois de fechar o servidor e o banco
    let closed = false
    app.on('will-quit', (event) => {
      if (closed) return
      event.preventDefault()
      void close()
        .catch((error: unknown) => log(describeError(error)))
        .finally(() => {
          closed = true
          // o Electron ignora um quit() chamado ainda dentro deste evento
          setImmediate(() => app.quit())
        })
    })

    if (!fs.existsSync(path.join(folders.webDir, 'index.html'))) throw new Error('Telas não encontradas.')
    const mainWindow = createWindow(server.url)
    window = mainWindow
    mainWindow.on('close', () => (leaving = true))
    mainWindow.once('ready-to-show', () => mainWindow.show())

    // uma ação por vez: a segunda poderia usar o banco já fechado
    let busy = false
    const once = (action: () => Promise<void>) => () => {
      if (busy || leaving) return
      busy = true
      void action()
        .catch(fail)
        .finally(() => (busy = false))
    }
    // só a janela principal pode pedir
    const onRequest = (channel: string, action: () => Promise<void>) => {
      const run = once(action)
      ipcMain.on(channel, (event) => {
        if (event.sender === mainWindow.webContents) run()
      })
    }
    onRequest('export-backup', () => exportWithDialog(mainWindow, server.sqlite, log))
    onRequest('restore-backup', async () => {
      const closeForRestore = () => {
        leaving = true
        return close()
      }
      if (await restoreWithDialog({ ...files, window: mainWindow, close: closeForRestore })) restart()
    })
    setShortcuts()

    try {
      await mainWindow.loadURL(server.url)
    } catch (error) {
      // recarregar também interrompe a primeira carga
      const aborted = error instanceof Error && 'code' in error && error.code === 'ERR_ABORTED'
      if (!leaving && !aborted) throw error
    }
    if (leaving) return
    opened = true
    stopDailyBackup = startDailyBackup(server.sqlite, backupsDir, log)
  }
  void open()
    .catch((error: unknown) => (error instanceof CorruptDatabaseError ? failCorrupt(error) : fail(error)))
    .catch(fail)
}

async function smokeTest() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-smoke-'))
  app.setPath('userData', path.join(folder, 'profile'))
  // sem este ouvinte, fechar a janela encerra o programa antes do código de saída
  app.on('window-all-closed', () => {})

  const code = await runSmokeTest(folder, folders)

  try {
    fs.rmSync(folder, { recursive: true, force: true })
  } catch {
    // o Electron ainda pode estar usando o perfil; a pasta fica nos temporários
  }
  app.exit(code)
}

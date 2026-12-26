import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, dialog } from 'electron'
import { CorruptDatabaseError } from '../../server/src/db/client.ts'
import { createFileLog, describeError } from '../../server/src/lib/log.ts'
import { startServer } from '../../server/src/server.ts'
import { setMenu } from './menu.ts'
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

  const fail = (error: unknown) => {
    log(describeError(error))
    const reason =
      error instanceof CorruptDatabaseError
        ? `O banco de dados está danificado e não pôde ser aberto. O arquivo não foi apagado:\n${databaseFile}`
        : 'Não foi possível iniciar o programa.'
    dialog.showErrorBox('Bella Design Hub', `${reason}\n\nDetalhes no arquivo de log:\n${logFile}`)
    app.exit(1)
  }
  process.on('uncaughtException', fail)
  process.on('unhandledRejection', (error) => log(describeError(error)))

  let window: BrowserWindow | undefined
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
    const server = await startServer({ ...folders, databaseFile, port: 0, log })

    // só sai depois de fechar o servidor e o banco
    let closed = false
    app.on('will-quit', (event) => {
      if (closed) return
      event.preventDefault()
      void server
        .close()
        .catch((error: unknown) => log(describeError(error)))
        .finally(() => {
          closed = true
          app.quit()
        })
    })

    if (!fs.existsSync(path.join(folders.webDir, 'index.html'))) throw new Error('Telas não encontradas.')
    setMenu()
    window = createWindow(server.url)
    window.once('ready-to-show', () => window?.show())
    await window.loadURL(server.url)
  }
  void open().catch(fail)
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

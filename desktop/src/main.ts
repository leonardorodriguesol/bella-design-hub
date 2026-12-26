import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, dialog } from 'electron'
import { startServer } from '../../server/src/server.ts'
import { runSmokeTest } from './smoke-test.ts'

const migrationsDir = app.isPackaged
  ? path.join(process.resourcesPath, 'drizzle')
  : path.join(__dirname, '../../server/drizzle')

if (process.argv.includes('--smoke-test')) void smokeTest()
else void main().catch(fail)

async function main() {
  await app.whenReady()
  const server = await startServer({
    databaseFile: path.join(app.getPath('userData'), 'bella-design-hub.db'),
    migrationsDir,
    port: 0,
  })
  app.on('window-all-closed', () => {
    void server.close().finally(() => app.quit())
  })
  const window = new BrowserWindow({ width: 1280, height: 800 })
  await window.loadURL(`${server.url}/health`)
}

function fail(error: unknown) {
  dialog.showErrorBox('Bella Design Hub', `Não foi possível iniciar o programa.\n\n${String(error)}`)
  app.exit(1)
}

async function smokeTest() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-smoke-'))
  app.setPath('userData', path.join(folder, 'profile'))
  // sem este ouvinte, fechar a janela encerra o programa antes do código de saída
  app.on('window-all-closed', () => {})

  const code = await runSmokeTest(folder, migrationsDir)

  try {
    fs.rmSync(folder, { recursive: true, force: true })
  } catch {
    // o Electron ainda pode estar usando o perfil; a pasta fica nos temporários
  }
  app.exit(code)
}

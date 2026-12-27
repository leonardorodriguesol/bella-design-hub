import path from 'node:path'
import { app, type BrowserWindow, dialog, type MessageBoxOptions } from 'electron'
import {
  BackupError,
  checkBackupFile,
  exportBackup,
  localDate,
  restoreBackup,
  runDailyBackup,
} from '../../server/src/db/backup.ts'
import { describeError, type Log } from '../../server/src/lib/log.ts'
import type { startServer } from '../../server/src/server.ts'

type Sqlite = Awaited<ReturnType<typeof startServer>>['sqlite']

const TITLE = 'Bella Design Hub'
const ONE_HOUR = 60 * 60 * 1000
const FILTERS = [{ name: 'Backup do Bella Design Hub', extensions: ['db'] }]

/** Sem janela, quando o programa não chegou a abrir, a caixa aparece sozinha. */
const showMessage = (window: BrowserWindow | undefined, options: MessageBoxOptions) =>
  window ? dialog.showMessageBox(window, { title: TITLE, ...options }) : dialog.showMessageBox({ title: TITLE, ...options })

async function showFailure(window: BrowserWindow | undefined, log: Log, error: unknown) {
  log(describeError(error))
  const message = error instanceof BackupError ? error.message : 'Ocorreu um erro inesperado.'
  await showMessage(window, { type: 'error', message, buttons: ['OK'] })
}

/** Confere ao abrir e de hora em hora. Devolve a função que para a conferência. */
export function startDailyBackup(sqlite: Sqlite, backupsDir: string, log: Log) {
  const check = () => {
    try {
      runDailyBackup(sqlite, backupsDir)
    } catch (error) {
      // tenta de novo na próxima hora
      log(describeError(error))
    }
  }
  check()
  const timer = setInterval(check, ONE_HOUR)
  return () => clearInterval(timer)
}

export async function exportWithDialog(window: BrowserWindow, sqlite: Sqlite, log: Log) {
  const { canceled, filePath } = await dialog.showSaveDialog(window, {
    title: 'Exportar backup',
    defaultPath: path.join(app.getPath('documents'), `backup-bella-${localDate(new Date())}.db`),
    filters: FILTERS,
  })
  if (canceled || !filePath) return
  try {
    exportBackup(sqlite, filePath)
  } catch (error) {
    await showFailure(window, log, error)
    return
  }
  await showMessage(window, {
    type: 'info',
    message: 'Backup gravado.',
    detail: `${filePath}\n\nO arquivo tem dados de clientes e não é protegido por senha. Guarde em um lugar seguro, de preferência fora deste computador.`,
    buttons: ['OK'],
  })
}

interface RestoreOptions {
  window?: BrowserWindow
  databaseFile: string
  backupsDir: string
  migrationsDir: string
  log: Log
  /** Fecha o servidor e o banco, depois da confirmação. */
  close?: () => Promise<void>
}

/** Devolve false se foi cancelada ou recusada antes de mexer no programa; com true, é preciso reiniciar. */
export async function restoreWithDialog({ window, databaseFile, backupsDir, migrationsDir, log, close }: RestoreOptions) {
  const options = { title: 'Restaurar backup', defaultPath: backupsDir, filters: FILTERS, properties: ['openFile' as const] }
  const { canceled, filePaths } = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options))
  const [backupFile] = filePaths
  if (canceled || !backupFile) return false

  try {
    checkBackupFile(backupFile, migrationsDir)
  } catch (error) {
    await showFailure(window, log, error)
    return false
  }

  const { response } = await showMessage(window, {
    type: 'warning',
    message: 'Substituir os dados atuais pelos do backup?',
    detail: `${backupFile}\n\nTudo o que foi cadastrado depois desse backup sai do programa. Antes da troca, os dados atuais são guardados em:\n${backupsDir}\n\nO programa vai reiniciar.`,
    buttons: ['Restaurar', 'Cancelar'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  })
  if (response !== 0) return false

  try {
    await close?.()
    restoreBackup({ backupFile, databaseFile, backupsDir, migrationsDir })
  } catch (error) {
    await showFailure(window, log, error)
    // com o servidor já fechado, só reiniciando o programa volta a funcionar
    return close !== undefined
  }
  return true
}

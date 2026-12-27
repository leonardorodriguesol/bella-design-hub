import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { is } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { SQLiteTable } from 'drizzle-orm/sqlite-core'
import { checkIntegrity, CorruptDatabaseError } from './client.ts'
import { appliedVersions, hasPendingMigrations, knownVersions, runMigrations } from './migrate.ts'
import * as schema from './schema.ts'

/** A mensagem vai para o usuário; o motivo técnico fica em `cause`. */
export class BackupError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause })
    this.name = 'BackupError'
  }
}

/** O arquivo escolhido não serve para restaurar. */
export class InvalidBackupError extends BackupError {
  constructor(message: string, cause?: unknown) {
    super(message, cause)
    this.name = 'InvalidBackupError'
  }
}

const DAILY = { prefix: 'bella-', stamp: /^\d{4}-\d{2}-\d{2}$/, keep: 7 }
const BEFORE_MIGRATION = { prefix: 'antes-de-atualizar-', stamp: /^\d{4}-\d{2}-\d{2}-\d{6}$/, keep: 3 }
const BEFORE_RESTORE = { ...BEFORE_MIGRATION, prefix: 'antes-de-restaurar-' }
type Series = typeof DAILY

/** Data local do computador, em AAAA-MM-DD. */
export function localDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function localTime(date: Date) {
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map((value) => String(value).padStart(2, '0')).join('')
}

/** Grava em `destination` uma cópia do banco em uso. Em falha, o que havia lá continua. */
export function exportBackup(sqlite: Database.Database, destination: string) {
  try {
    const inUse = ['', '-journal', '-wal', '-shm'].map((suffix) => realFile(sqlite.name + suffix))
    if (inUse.includes(realFile(destination))) {
      throw new BackupError('Este é o arquivo de dados em uso pelo programa. Escolha outro nome ou outra pasta.')
    }
    writeCopy(sqlite, destination)
  } catch (error) {
    if (error instanceof BackupError) throw error
    throw new BackupError(
      'Não foi possível gravar o backup. Confira se há espaço livre e permissão para gravar na pasta escolhida.',
      error,
    )
  }
}

/** Faz a cópia do dia, se ainda não existe, e mantém as mais novas. */
export function runDailyBackup(sqlite: Database.Database, backupsDir: string, now = new Date()) {
  const file = path.join(backupsDir, `${DAILY.prefix}${localDate(now)}.db`)
  if (fs.existsSync(file)) return
  try {
    fs.mkdirSync(backupsDir, { recursive: true })
    writeCopy(sqlite, file)
    keepNewest(file, DAILY)
  } catch (error) {
    throw new BackupError('Não foi possível fazer a cópia automática do dia.', error)
  }
}

/** Guarda o banco como está se ele já tem dados e vai ser migrado. */
export function backupBeforeMigration(sqlite: Database.Database, backupsDir: string, migrationsDir: string) {
  if (!hasPendingMigrations(sqlite, migrationsDir)) return
  try {
    fs.mkdirSync(backupsDir, { recursive: true })
    const file = newFile(backupsDir, BEFORE_MIGRATION, new Date())
    writeCopy(sqlite, file)
    keepNewest(file, BEFORE_MIGRATION)
  } catch (error) {
    throw new BackupError(
      'Não foi possível fazer a cópia de segurança antes de atualizar os dados. Eles não foram alterados. ' +
        'Confira se há espaço livre no disco.',
      error,
    )
  }
}

/** Recusa, com InvalidBackupError, o arquivo que não pode ser restaurado. Não altera nada. */
export function checkBackupFile(backupFile: string, migrationsDir: string) {
  readBackup(backupFile, migrationsDir)
}

interface RestoreOptions {
  backupFile: string
  /** O banco precisa estar fechado. */
  databaseFile: string
  backupsDir: string
  migrationsDir: string
  now?: Date
}

/** Troca o banco pelo backup, guardando antes os dados atuais. Em falha, o banco atual continua. */
export function restoreBackup({ backupFile, databaseFile, backupsDir, migrationsDir, now = new Date() }: RestoreOptions) {
  const content = readBackup(backupFile, migrationsDir)
  const staged = `${databaseFile}.restaurar`
  try {
    fs.mkdirSync(path.dirname(databaseFile), { recursive: true })
    // ao lado do banco: a troca é só uma mudança de nome
    fs.writeFileSync(staged, content, { flush: true })
    const safetyCopy = fs.existsSync(databaseFile) ? saveCurrent(databaseFile, backupsDir, now) : undefined
    replaceDatabase(databaseFile, staged)
    // só depois da troca, para uma falha não custar uma cópia antiga
    if (safetyCopy) tryKeepNewest(safetyCopy, BEFORE_RESTORE)
  } catch (error) {
    throw new BackupError('Não foi possível restaurar o backup. Os dados atuais foram mantidos.', error)
  } finally {
    remove(staged)
  }
}

/** Confere em memória, para não criar arquivo auxiliar ao lado do escolhido. */
function readBackup(backupFile: string, migrationsDir: string) {
  let content: Buffer
  let unfinished: boolean
  try {
    content = fs.readFileSync(backupFile)
    unfinished = ['-journal', '-wal'].some((suffix) => fs.statSync(backupFile + suffix, { throwIfNoEntry: false })?.size)
  } catch (error) {
    throw new InvalidBackupError('Não foi possível ler o arquivo escolhido.', error)
  }
  // sem o arquivo auxiliar, a gravação interrompida ficaria pela metade
  if (unfinished) {
    throw new InvalidBackupError('O arquivo escolhido está em uso ou tem uma gravação interrompida. Escolha outro backup.')
  }

  let sqlite: Database.Database | undefined
  try {
    sqlite = new Database(content)
    checkIntegrity(sqlite, 'integrity_check')
    checkOrigin(sqlite, migrationsDir)
  } catch (error) {
    if (error instanceof BackupError) throw error
    throw new InvalidBackupError('O arquivo escolhido está danificado ou não é um backup do Bella Design Hub.', error)
  } finally {
    sqlite?.close()
  }
  return content
}

function checkOrigin(sqlite: Database.Database, migrationsDir: string) {
  // antes de tudo, para um gatilho nunca rodar no ensaio da migração.
  // O sistema não usa gatilhos nem views: se uma migração criar algum, esta conferência muda junto.
  // Vale o que é permitido: em um arquivo adulterado, o SQLite executa também o gatilho de tipo 'TRIGGER'
  if (sqlite.prepare("select 1 from sqlite_master where type is null or type not in ('table', 'index') limit 1").get()) {
    throw new InvalidBackupError('O backup tem comandos que não são do Bella Design Hub e não pode ser restaurado.')
  }
  const known = knownVersions(migrationsDir)
  const applied = appliedVersions(sqlite)
  if (applied.some((version) => version > Math.max(...known))) {
    throw new InvalidBackupError(
      'O backup foi feito por uma versão mais nova do programa. Atualize o programa e tente de novo.',
    )
  }
  if (!applied.length || !applied.every((version) => known.includes(version))) {
    throw new InvalidBackupError('O arquivo escolhido não é um backup do Bella Design Hub.')
  }
  if ((sqlite.pragma('foreign_key_check') as unknown[]).length) {
    throw new InvalidBackupError('O backup tem registros incompletos e não pode ser restaurado.')
  }
  // ensaia a migração: depois da troca, o programa precisa conseguir abrir o banco
  const db = drizzle(sqlite, { schema })
  runMigrations(db, migrationsDir)
  // a consulta falha se faltar uma tabela ou coluna do sistema
  for (const table of Object.values(schema)) if (is(table, SQLiteTable)) db.select().from(table).limit(1).all()
}

/** Guarda os dados atuais. O banco danificado não pode ser lido, então é copiado como está. */
function saveCurrent(databaseFile: string, backupsDir: string, now: Date) {
  fs.mkdirSync(backupsDir, { recursive: true })
  const target = newFile(backupsDir, BEFORE_RESTORE, now)
  const temporary = temporaryFile(backupsDir)
  try {
    // abrir pode desfazer uma gravação interrompida: isso acontece na cópia, não no original
    copyAsIs(databaseFile, temporary)
    if (!copyIfHealthy(temporary, target)) {
      copyAsIs(databaseFile, temporary)
      if (fs.existsSync(`${temporary}-journal`)) fs.renameSync(`${temporary}-journal`, `${target}-journal`)
      fs.renameSync(temporary, target)
    }
    return target
  } catch (error) {
    remove(`${target}-journal`)
    throw error
  } finally {
    remove(temporary)
    remove(`${temporary}-journal`)
  }
}

function copyIfHealthy(file: string, target: string) {
  let sqlite: Database.Database | undefined
  try {
    sqlite = new Database(file)
    checkIntegrity(sqlite, 'integrity_check')
    writeCopy(sqlite, target)
    return true
  } catch (error) {
    if (error instanceof CorruptDatabaseError) return false
    throw error
  } finally {
    sqlite?.close()
  }
}

function copyAsIs(databaseFile: string, target: string) {
  for (const suffix of ['', '-journal']) {
    remove(target + suffix)
    if (!fs.existsSync(databaseFile + suffix)) continue
    fs.copyFileSync(databaseFile + suffix, target + suffix)
    flush(target + suffix)
  }
}

/** O -journal antigo sai antes da troca, para nunca ser aplicado ao banco restaurado. */
function replaceDatabase(databaseFile: string, staged: string) {
  const journal = `${databaseFile}-journal`
  const oldJournal = `${journal}.anterior`
  const hasJournal = fs.existsSync(journal)
  if (hasJournal) fs.renameSync(journal, oldJournal)
  try {
    fs.renameSync(staged, databaseFile)
  } catch (error) {
    if (hasJournal) fs.renameSync(oldJournal, journal)
    throw error
  }
  remove(oldJournal)
}

/** Só aparece em `target` uma cópia inteira e conferida. */
function writeCopy(sqlite: Database.Database, target: string) {
  const temporary = temporaryFile(path.dirname(target))
  try {
    sqlite.prepare('VACUUM INTO ?').run(temporary)
    // o VACUUM INTO não garante que os dados já chegaram ao disco
    flush(temporary)
    const copy = new Database(temporary, { readonly: true, fileMustExist: true })
    try {
      checkIntegrity(copy, 'integrity_check')
    } finally {
      copy.close()
    }
    fs.renameSync(temporary, target)
  } finally {
    remove(temporary)
  }
}

const temporaryFile = (folder: string) => path.join(folder, `bella-${randomUUID()}.tmp`)

function flush(file: string) {
  const descriptor = fs.openSync(file, 'r+')
  try {
    fs.fsyncSync(descriptor)
  } finally {
    fs.closeSync(descriptor)
  }
}

/** Sobra que não pôde ser apagada não invalida o que já foi feito. */
function remove(file: string) {
  try {
    fs.rmSync(file, { force: true })
  } catch {
    // arquivo preso por outro programa
  }
}

/** Nome com data e hora; se já existe um deste segundo, usa o seguinte. */
function newFile(folder: string, { prefix }: Series, now: Date) {
  for (let time = now.getTime(); ; time += 1000) {
    const date = new Date(time)
    const file = path.join(folder, `${prefix}${localDate(date)}-${localTime(date)}.db`)
    if (!fs.existsSync(file)) return file
  }
}

/** Mantém `created` mesmo que o relógio do computador tenha voltado. */
function keepNewest(created: string, { prefix, stamp, keep }: Series) {
  const folder = path.dirname(created)
  const older = fs
    .readdirSync(folder)
    .filter((name) => name.startsWith(prefix) && name.endsWith('.db') && stamp.test(name.slice(prefix.length, -3)))
    .filter((name) => name !== path.basename(created))
    .sort()
    .reverse()
  for (const name of older.slice(keep - 1)) {
    remove(path.join(folder, name))
    remove(path.join(folder, `${name}-journal`))
  }
}

function tryKeepNewest(created: string, series: Series) {
  try {
    keepNewest(created, series)
  } catch {
    // o banco já foi trocado: cópia antiga a mais não é falha
  }
}

/** Caminho comparável: resolve atalhos e ignora maiúsculas e os pontos finais, como o Windows. */
function realFile(file: string) {
  const real = fs.existsSync(file)
    ? fs.realpathSync.native(file)
    : path.join(fs.realpathSync.native(path.dirname(file)), path.basename(file))
  return real.replace(/[. ]+$/, '').toLowerCase()
}

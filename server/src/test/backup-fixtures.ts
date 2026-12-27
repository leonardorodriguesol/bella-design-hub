import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { openDatabase } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'
import { customers } from '../db/schema.ts'

export const migrationsDir = fileURLToPath(new URL('../../drizzle', import.meta.url))

/** Cópia das migrações só com as primeiras, para simular uma versão antiga do programa. */
export function olderMigrationsDir(folder: string, count = 1) {
  const target = path.join(folder, `drizzle-${count}`)
  fs.cpSync(migrationsDir, target, { recursive: true })
  const journalFile = path.join(target, 'meta', '_journal.json')
  const journal = JSON.parse(fs.readFileSync(journalFile, 'utf8')) as { entries: unknown[] }
  fs.writeFileSync(journalFile, JSON.stringify({ ...journal, entries: journal.entries.slice(0, count) }))
  return target
}

export function addCustomers(file: string, ...names: string[]) {
  const { sqlite, db } = openDatabase(file)
  // uma transação só: centenas de gravações soltas estouram o tempo do teste
  sqlite.transaction(() => {
    for (const name of names) {
      db.insert(customers).values({ id: crypto.randomUUID(), name, createdAt: '2026-02-01T12:00:00.000Z' }).run()
    }
  })()
  sqlite.close()
}

export function createDatabase(file: string, names: string[], migrations = migrationsDir) {
  const { sqlite, db } = openDatabase(file)
  runMigrations(db, migrations)
  sqlite.close()
  addCustomers(file, ...names)
}

/** Lê sem gravar nada no arquivo. Só usa colunas que existem desde a primeira migração. */
export function readCustomers(file: string) {
  const sqlite = new Database(file, { readonly: true, fileMustExist: true })
  try {
    return sqlite.prepare('select name from customers order by name').pluck().all() as string[]
  } finally {
    sqlite.close()
  }
}

export function integrityOf(file: string) {
  const sqlite = new Database(file, { readonly: true, fileMustExist: true })
  try {
    return sqlite.pragma('integrity_check', { simple: true })
  } finally {
    sqlite.close()
  }
}

/** Nomes e conteúdo de todos os arquivos, para conferir que nada mudou. */
export function snapshot(folder: string) {
  const files: Record<string, string> = {}
  for (const entry of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const file = path.join(entry.parentPath, entry.name)
    files[path.relative(folder, file)] = fs.readFileSync(file).toString('base64')
  }
  return files
}

export function filesIn(folder: string) {
  return fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []
}

/** Várias páginas de dados, com as do meio estragadas. */
export function createDamagedDatabase(file: string) {
  createDatabase(
    file,
    Array.from({ length: 300 }, (_, index) => `Cliente ${index} ${'x'.repeat(200)}`),
  )
  const content = fs.readFileSync(file)
  // as últimas páginas são dos dados dos clientes
  content.fill(0xab, content.length - 4096 * 6, content.length - 4096 * 2)
  fs.writeFileSync(file, content)
}

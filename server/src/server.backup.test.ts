import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BackupError } from './db/backup.ts'
import { CorruptDatabaseError } from './db/client.ts'
import { startServer } from './server.ts'
import {
  addCustomers,
  createDamagedDatabase,
  createDatabase,
  filesIn,
  integrityOf,
  migrationsDir,
  olderMigrationsDir,
  readCustomers,
  snapshot,
} from './test/backup-fixtures.ts'

describe('cópia antes de migrar', () => {
  let folder: string
  let databaseFile: string
  let backupsDir: string
  let oldMigrations: string

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-migrate-'))
    databaseFile = path.join(folder, 'data', 'bella-design-hub.db')
    backupsDir = path.join(folder, 'data', 'backups')
    oldMigrations = olderMigrationsDir(folder)
  })

  afterEach(() => {
    vi.useRealTimers()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  async function startAndClose(migrations = migrationsDir) {
    const server = await startServer({ databaseFile, migrationsDir: migrations, backupsDir, port: 0 })
    await server.close()
  }

  const copies = () => filesIn(backupsDir).filter((name) => /^antes-de-atualizar-.+\.db$/.test(name))

  const versionOf = (file: string) => {
    // uma tabela que só existe depois das migrações novas indica que migrou
    const content = fs.readFileSync(file)
    return content.includes('service_order_items') ? 'nova' : 'antiga'
  }

  it('copia o banco como estava antes de aplicar a migração pendente', async () => {
    createDatabase(databaseFile, ['Ana'], oldMigrations)

    await startAndClose()

    expect(copies()).toHaveLength(1)
    const copy = path.join(backupsDir, copies()[0])
    expect(integrityOf(copy)).toBe('ok')
    expect(readCustomers(copy)).toEqual(['Ana'])
    expect(versionOf(copy)).toBe('antiga')
    expect(versionOf(databaseFile)).toBe('nova')
  })

  it('não copia um banco novo', async () => {
    await startAndClose()

    expect(copies()).toEqual([])
  })

  it('não copia um arquivo de banco vazio, ainda sem dados', async () => {
    fs.mkdirSync(path.dirname(databaseFile), { recursive: true })
    fs.writeFileSync(databaseFile, '')

    await startAndClose()

    expect(copies()).toEqual([])
  })

  it('não copia quando não há migração pendente', async () => {
    createDatabase(databaseFile, ['Ana'])

    await startAndClose()

    expect(copies()).toEqual([])
  })

  it('mantém as 3 cópias mais novas e não apaga outros arquivos', async () => {
    const others = ['antes-de-restaurar-antiga.db', 'bella-2026-01-01.db', 'notas.txt']
    fs.mkdirSync(backupsDir, { recursive: true })
    for (const name of others) fs.writeFileSync(path.join(backupsDir, name), name)
    vi.useFakeTimers({ toFake: ['Date'] })

    for (let turn = 1; turn <= 5; turn++) {
      vi.setSystemTime(new Date(2026, 2, turn, 12))
      for (const suffix of ['', '-journal']) fs.rmSync(databaseFile + suffix, { force: true })
      createDatabase(databaseFile, [], oldMigrations)
      addCustomers(databaseFile, `Vez ${turn}`)
      await startAndClose()
    }

    expect(copies().flatMap((name) => readCustomers(path.join(backupsDir, name))).sort()).toEqual([
      'Vez 3',
      'Vez 4',
      'Vez 5',
    ])
    expect(filesIn(backupsDir)).toEqual(expect.arrayContaining(others))
  })

  it('se a cópia falhar, avisa em português e não migra', async () => {
    createDatabase(databaseFile, ['Ana'], oldMigrations)
    fs.writeFileSync(backupsDir, 'não é uma pasta')
    const before = snapshot(folder)

    const error = await startAndClose().then(
      () => undefined,
      (reason: unknown) => reason,
    )

    expect(error).toBeInstanceOf(BackupError)
    expect((error as Error).message).toMatch(/cópia|backup/i)
    expect(snapshot(folder)).toEqual(before)
  })

  it('não faz cópia de um banco corrompido nem o altera', async () => {
    createDamagedDatabase(databaseFile)
    const before = fs.readFileSync(databaseFile)

    await expect(startAndClose(migrationsDir)).rejects.toThrow(CorruptDatabaseError)

    expect(copies()).toEqual([])
    expect(fs.readFileSync(databaseFile).equals(before)).toBe(true)
  })
})

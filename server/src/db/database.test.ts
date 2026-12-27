import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { customerInputSchema } from '../../../shared/src/customer.ts'
import { openDatabase } from './client.ts'
import { runMigrations } from './migrate.ts'
import { customers } from './schema.ts'

const migrationsDir = fileURLToPath(new URL('../../drizzle', import.meta.url))

describe('banco SQLite', () => {
  let folder: string

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
  })

  afterEach(() => {
    fs.rmSync(folder, { recursive: true, force: true })
  })

  it('grava e lê um cliente', () => {
    const { sqlite, db } = openDatabase(path.join(folder, 'test.db'))
    runMigrations(db, migrationsDir)
    const customer = {
      ...customerInputSchema.parse({ name: 'Maria da Conceição', phone: '11 99999-0000' }),
      id: crypto.randomUUID(),
      createdAt: '2026-02-01T12:00:00.000Z',
    }

    db.insert(customers).values(customer).run()

    expect(db.select().from(customers).all()).toEqual([{ ...customer, email: null, address: null, updatedAt: null }])
    sqlite.close()
  })

  it('liga as chaves estrangeiras', () => {
    const { sqlite } = openDatabase(path.join(folder, 'test.db'))

    expect(sqlite.pragma('foreign_keys', { simple: true })).toBe(1)
    sqlite.close()
  })

  it('não deixa no arquivo os dados do cliente excluído', () => {
    const file = path.join(folder, 'test.db')
    const { sqlite, db } = openDatabase(file)
    runMigrations(db, migrationsDir)
    const name = 'Cliente Que Pediu Exclusão'
    const id = crypto.randomUUID()
    db.insert(customers).values({ id, name, createdAt: '2026-02-01T12:00:00.000Z' }).run()
    expect(fs.readFileSync(file).includes(name)).toBe(true)

    db.delete(customers).run()
    sqlite.close()

    expect(fs.readFileSync(file).includes(name)).toBe(false)
  })
})

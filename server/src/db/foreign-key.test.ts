import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isForeignKeyError, openDatabase } from './client.ts'
import { runMigrations } from './migrate.ts'
import { customers } from './schema.ts'

const migrationsDir = fileURLToPath(new URL('../../drizzle', import.meta.url))

describe('isForeignKeyError', () => {
  let folder: string
  let connection: ReturnType<typeof openDatabase>

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
    connection = openDatabase(path.join(folder, 'test.db'))
    runMigrations(connection.db, migrationsDir)
    connection.db.run(sql`insert into customers (id, name, created_at) values ('c1', 'Ana', '2026-02-01T12:00:00.000Z')`)
    connection.db.run(sql`insert into orders (id, code, customer_id, status, total_amount_cents, created_at)
      values ('o1', 'P1', 'c1', 0, 0, '2026-02-01T12:00:00.000Z')`)
  })

  afterEach(() => {
    connection.sqlite.close()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  function errorOf(action: () => unknown): unknown {
    try {
      action()
    } catch (error) {
      return error
    }
    throw new Error('a operação deveria ter falhado')
  }

  it('reconhece a exclusão de um cliente com pedido pelo Drizzle', () => {
    const error = errorOf(() => connection.db.delete(customers).where(eq(customers.id, 'c1')).run())

    expect(isForeignKeyError(error)).toBe(true)
    expect(connection.db.select().from(customers).all()).toHaveLength(1)
  })

  it('reconhece a violação dentro de uma transação', () => {
    const error = errorOf(() =>
      connection.db.transaction((tx) => tx.delete(customers).where(eq(customers.id, 'c1')).run()),
    )

    expect(isForeignKeyError(error)).toBe(true)
  })

  it('reconhece o erro direto do driver', () => {
    const error = errorOf(() => connection.sqlite.prepare("delete from customers where id = 'c1'").run())

    expect(isForeignKeyError(error)).toBe(true)
  })

  it('reconhece a inclusão que aponta para um registro inexistente', () => {
    const error = errorOf(() => connection.db.run(sql`update orders set customer_id = 'nao-existe'`))

    expect(isForeignKeyError(error)).toBe(true)
  })

  it('não confunde com outros erros', () => {
    const duplicated = errorOf(() =>
      connection.db.insert(customers).values({ id: 'c1', name: 'Bia', createdAt: '2026-02-01T12:00:00.000Z' }).run(),
    )

    expect(isForeignKeyError(duplicated)).toBe(false)
    expect(isForeignKeyError(new Error('falhou'))).toBe(false)
    expect(isForeignKeyError(undefined)).toBe(false)
  })
})

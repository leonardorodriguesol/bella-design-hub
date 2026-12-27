import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from './client.ts'
import { runMigrations } from './migrate.ts'

const migrationsDir = fileURLToPath(new URL('../../drizzle', import.meta.url))

/** Colunas além de `id`; `?` indica que aceita nulo. */
const tables: Record<string, string[]> = {
  customers: ['name', 'email?', 'phone?', 'address?', 'created_at', 'updated_at?'],
  expenses: ['description', 'amount_cents', 'category', 'expense_date', 'notes?', 'created_at', 'updated_at?'],
  products: ['name', 'description?', 'default_sale_price_cents', 'is_active', 'created_at', 'updated_at?'],
  product_parts: ['product_id', 'name', 'measurements?', 'quantity'],
  production_schedules: ['product_id', 'scheduled_date', 'quantity', 'status', 'created_at', 'updated_at?'],
  production_schedule_parts: ['production_schedule_id', 'name', 'measurements?', 'quantity'],
  orders: ['code', 'customer_id', 'status', 'total_amount_cents', 'delivery_date?', 'created_at', 'updated_at?'],
  order_items: ['order_id', 'product_id?', 'description', 'quantity', 'unit_price_cents'],
  service_orders: ['order_id', 'customer_id', 'scheduled_date', 'status', 'responsible?', 'notes?', 'created_at', 'updated_at?'],
  service_order_items: ['service_order_id', 'order_item_id?', 'description', 'quantity', 'unit_price_cents'],
}

const foreignKeys = [
  ['orders', 'customer_id'],
  ['service_orders', 'customer_id'],
  ['service_orders', 'order_id'],
  ['production_schedules', 'product_id'],
  ['order_items', 'order_id'],
  ['order_items', 'product_id'],
  ['product_parts', 'product_id'],
  ['production_schedule_parts', 'production_schedule_id'],
  ['service_order_items', 'service_order_id'],
  ['service_order_items', 'order_item_id'],
]

describe('tabelas e migrações', () => {
  let folder: string
  let connection: ReturnType<typeof openDatabase>

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
    connection = openDatabase(path.join(folder, 'test.db'))
  })

  afterEach(() => {
    connection.sqlite.close()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  const migrate = () => runMigrations(connection.db, migrationsDir)

  const tableNames = () =>
    connection.sqlite
      .prepare("select name from sqlite_master where type = 'table' and name not like '\\_\\_%' escape '\\' and name not like 'sqlite%'")
      .pluck()
      .all()

  const columns = (table: string) =>
    connection.sqlite.pragma(`table_info(${table})`) as { name: string; type: string; notnull: number; pk: number }[]

  const insert = (table: string, row: Record<string, string | number>) => {
    const names = Object.keys(row)
    connection.sqlite
      .prepare(`insert into ${table} (${names.join()}) values (${names.map(() => '?').join()})`)
      .run(...Object.values(row))
  }

  const rows = (table: string) => connection.sqlite.prepare(`select * from ${table}`).all()

  it('cria as 10 tabelas em um banco novo', () => {
    migrate()

    expect(tableNames().sort()).toEqual(Object.keys(tables).sort())
  })

  it.each(Object.entries(tables))('cria %s com as colunas previstas', (table, expected) => {
    migrate()
    const actual = columns(table)

    expect(actual.find((column) => column.name === 'id')).toMatchObject({ pk: 1, type: expect.stringMatching(/text/i) })
    for (const spec of expected) {
      const name = spec.replace('?', '')
      const column = actual.find((candidate) => candidate.name === name)
      expect(column, `falta ${table}.${name}`).toBeDefined()
      expect(column?.notnull, `nulidade de ${table}.${name}`).toBe(spec.endsWith('?') ? 0 : 1)
      if (name.endsWith('_cents') || name.endsWith('_id')) {
        expect(column?.type, `tipo de ${table}.${name}`).toMatch(name.endsWith('_id') ? /text/i : /int/i)
      }
    }
  })

  it.each(foreignKeys)('cria índice em %s.%s', (table, column) => {
    migrate()
    const indexes = connection.sqlite.pragma(`index_list(${table})`) as { name: string }[]
    const firstColumns = indexes.map(
      (index) => (connection.sqlite.pragma(`index_info(${index.name})`) as { name: string }[])[0]?.name,
    )

    expect(firstColumns).toContain(column)
  })

  it('mantém o cliente de um banco criado na Parte 1', () => {
    const firstDir = path.join(folder, 'parte-1')
    fs.cpSync(migrationsDir, firstDir, { recursive: true })
    const journalFile = path.join(firstDir, 'meta', '_journal.json')
    const journal = JSON.parse(fs.readFileSync(journalFile, 'utf8'))
    journal.entries = journal.entries.slice(0, 1)
    fs.writeFileSync(journalFile, JSON.stringify(journal))
    runMigrations(connection.db, firstDir)
    insert('customers', { id: 'c1', name: 'Ana', created_at: '2026-02-01T12:00:00.000Z' })

    migrate()

    expect(tableNames()).toHaveLength(10)
    expect(rows('customers')).toMatchObject([{ id: 'c1', name: 'Ana', created_at: '2026-02-01T12:00:00.000Z' }])
  })

  describe('ao apagar o registro pai', () => {
    const now = '2026-02-01T12:00:00.000Z'

    beforeEach(() => {
      migrate()
      insert('customers', { id: 'customer', name: 'Ana', created_at: now })
      insert('products', { id: 'product', name: 'Mesa', default_sale_price_cents: 100, is_active: 1, created_at: now })
      insert('product_parts', { id: 'part', product_id: 'product', name: 'Tampo', quantity: 1 })
      insert('orders', { id: 'order', code: 'P1', customer_id: 'customer', status: 0, total_amount_cents: 100, created_at: now })
      insert('order_items', { id: 'item', order_id: 'order', product_id: 'product', description: 'Mesa', quantity: 1, unit_price_cents: 100 })
      insert('service_orders', { id: 'service', order_id: 'order', customer_id: 'customer', scheduled_date: '2026-02-02', status: 0, created_at: now })
      insert('service_order_items', { id: 'service-item', service_order_id: 'service', order_item_id: 'item', description: 'Mesa', quantity: 1, unit_price_cents: 100 })
    })

    const remove = (table: string, id: string) => connection.sqlite.prepare(`delete from ${table} where id = ?`).run(id)

    const schedule = () => {
      insert('production_schedules', { id: 'schedule', product_id: 'product', scheduled_date: '2026-02-02', quantity: 1, status: 0, created_at: now })
      insert('production_schedule_parts', { id: 'schedule-part', production_schedule_id: 'schedule', name: 'Tampo', quantity: 1 })
    }

    it('apaga os itens do pedido junto com o pedido (CASCADE)', () => {
      remove('service_orders', 'service')
      remove('orders', 'order')

      expect(rows('order_items')).toEqual([])
    })

    it('apaga as peças junto com o produto (CASCADE)', () => {
      remove('products', 'product')

      expect(rows('product_parts')).toEqual([])
    })

    it('apaga as peças planejadas junto com o planejamento (CASCADE)', () => {
      schedule()

      remove('production_schedules', 'schedule')

      expect(rows('production_schedule_parts')).toEqual([])
    })

    it('apaga os itens junto com a OS (CASCADE)', () => {
      remove('service_orders', 'service')

      expect(rows('service_order_items')).toEqual([])
    })

    it('mantém o item do pedido sem produto (SET NULL)', () => {
      remove('products', 'product')

      expect(rows('order_items')).toMatchObject([{ id: 'item', product_id: null }])
    })

    it('mantém o item da OS sem o item do pedido (SET NULL)', () => {
      remove('order_items', 'item')

      expect(rows('service_order_items')).toMatchObject([{ id: 'service-item', order_item_id: null }])
    })

    it.each([
      ['cliente com pedido', 'customers', 'customer', () => remove('service_orders', 'service')],
      ['cliente com OS', 'customers', 'customer', () => {
        insert('customers', { id: 'other', name: 'Bia', created_at: now })
        connection.sqlite.prepare("update orders set customer_id = 'other'").run()
      }],
      ['pedido com OS', 'orders', 'order', () => {}],
      ['produto com produção', 'products', 'product', () => schedule()],
    ])('impede apagar %s (RESTRICT)', (_, table, id, arrange) => {
      arrange()

      expect(() => remove(table, id)).toThrow(/FOREIGN KEY/i)
      expect(rows(table).length).toBeGreaterThan(0)
    })
  })
})

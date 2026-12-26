import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDatabase } from '../src/db/client.ts'
import { runMigrations } from '../src/db/migrate.ts'
import {
  customers,
  expenses,
  orderItems,
  orders,
  productionScheduleParts,
  productionSchedules,
  productParts,
  products,
  serviceOrderItems,
  serviceOrders,
} from '../src/db/schema.ts'
import { runSeed, seed } from './seed.ts'

const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url))

let folder: string
let database: ReturnType<typeof openDatabase>

// os testes nunca abrem server/data/dev.db: o banco é sempre temporário
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-seed-'))
  database = openDatabase(path.join(folder, 'test.db'))
  runMigrations(database.db, migrationsDir)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2031-03-15T12:00:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
  database.sqlite.close()
  fs.rmSync(folder, { recursive: true, force: true })
})

const tables = {
  customers,
  products,
  productParts,
  orders,
  orderItems,
  expenses,
  productionSchedules,
  productionScheduleParts,
  serviceOrders,
  serviceOrderItems,
}

function snapshot() {
  return Object.fromEntries(Object.entries(tables).map(([name, table]) => [name, database.db.select().from(table).all()]))
}

function counts() {
  return Object.fromEntries(Object.entries(snapshot()).map(([name, rows]) => [name, rows.length]))
}

const seededCounts = {
  customers: 20,
  products: 6,
  productParts: 18,
  orders: 15,
  orderItems: 30,
  expenses: 12,
  productionSchedules: 12,
  productionScheduleParts: 36,
  serviceOrders: 0,
  serviceOrderItems: 0,
}

const months = (values: (string | null)[]) => [...new Set(values.map((value) => value!.slice(0, 7)))].sort()
const lastSixMonths = ['2030-10', '2030-11', '2030-12', '2031-01', '2031-02', '2031-03']

describe('seed em um banco vazio', () => {
  beforeEach(async () => {
    await seed(database.db)
  })

  it('grava as quantidades dos dados de desenvolvimento', () => {
    expect(counts()).toEqual(seededCounts)
  })

  it('grava em cada pedido um total igual à soma dos itens, em centavos', () => {
    const items = database.db.select().from(orderItems).all()
    for (const order of database.db.select().from(orders).all()) {
      const own = items.filter((item) => item.orderId === order.id)
      expect(own.length).toBeGreaterThan(0)
      expect(order.totalAmountCents).toBe(own.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0))
    }
    const first = database.db.select().from(orders).all().find((order) => order.code === 'BEL-2025-001')
    expect(first?.totalAmountCents).toBe(984000)
  })

  it('grava as peças de cada planejamento como peça do produto vezes a quantidade', () => {
    const parts = database.db.select().from(productParts).all()
    const planned = database.db.select().from(productionScheduleParts).all()
    for (const schedule of database.db.select().from(productionSchedules).all()) {
      const expected = parts
        .filter((part) => part.productId === schedule.productId)
        .map((part) => `${part.name}|${part.measurements}|${part.quantity * schedule.quantity}`)
      const actual = planned
        .filter((part) => part.productionScheduleId === schedule.id)
        .map((part) => `${part.name}|${part.measurements}|${part.quantity}`)
      expect(actual.sort()).toEqual(expected.sort())
    }
  })

  it('mantém as datas relativas ao mês atual, nos formatos do banco', () => {
    const orderRows = database.db.select().from(orders).all()
    const expenseRows = database.db.select().from(expenses).all()
    const schedules = database.db.select().from(productionSchedules).all()

    expect(months(orderRows.map((order) => order.createdAt))).toEqual(lastSixMonths)
    expect(months(expenseRows.map((expense) => expense.expenseDate))).toEqual(lastSixMonths)
    expect(expenseRows.find((expense) => expense.description === 'Reposição de MDF branco TX')).toMatchObject({
      expenseDate: '2030-10-09',
      amountCents: 62000,
    })
    expect(orderRows.find((order) => order.code === 'BEL-2025-001')?.deliveryDate).toBe('2030-10-17')
    expect(schedules.map((schedule) => schedule.scheduledDate)).toEqual(
      expect.arrayContaining(['2031-03-15', '2031-03-18']),
    )
    for (const order of orderRows) {
      expect(order.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
      expect(order.deliveryDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('sem limpar, para pedindo --limpar e não muda nada', async () => {
    const before = snapshot()
    await expect(async () => seed(database.db)).rejects.toThrow('--limpar')
    expect(snapshot()).toEqual(before)
  })

  it('com limpar, substitui os dados, inclusive as ordens de serviço, sem duplicar', async () => {
    const order = database.db.select().from(orders).all()[0]!
    database.db
      .insert(serviceOrders)
      .values({
        id: randomUUID(),
        orderId: order.id,
        customerId: order.customerId,
        scheduledDate: '2031-03-20',
        status: 0,
        createdAt: '2031-03-15T12:00:00.000Z',
      })
      .run()

    await seed(database.db, { clear: true })

    expect(counts()).toEqual(seededCounts)
  })
})

describe('seed em um banco que já tem dados', () => {
  const createdAt = '2031-01-01T12:00:00.000Z'

  it.each([
    ['um cliente', () => database.db.insert(customers).values({ id: randomUUID(), name: 'Meu', createdAt }).run()],
    [
      'uma despesa',
      () =>
        database.db
          .insert(expenses)
          .values({
            id: randomUUID(),
            description: 'Minha',
            amountCents: 100,
            category: 0,
            expenseDate: '2031-01-01',
            createdAt,
          })
          .run(),
    ],
  ])('com só %s, não grava nem apaga sem --limpar', async (_name, insert) => {
    insert()
    const before = snapshot()
    await expect(async () => seed(database.db)).rejects.toThrow('--limpar')
    expect(snapshot()).toEqual(before)
  })
})

describe('banco aceito pelo seed', () => {
  it.each([['outro.db'], ['dev.db'], ['server/data/dev.db']])(
    'recusa %s fora de server/data/dev.db, sem criar o arquivo',
    async (name) => {
      const file = path.join(folder, name)
      await expect(async () => runSeed(file)).rejects.toThrow('dev.db')
      await expect(async () => runSeed(file, { clear: true })).rejects.toThrow('dev.db')
      expect(fs.existsSync(file)).toBe(false)
    },
  )

  it('recusa um banco existente mesmo com --limpar, sem mexer nos dados', async () => {
    database.db
      .insert(customers)
      .values({ id: randomUUID(), name: 'Meu', createdAt: '2031-01-01T12:00:00.000Z' })
      .run()
    const before = snapshot()

    await expect(async () => runSeed(path.join(folder, 'test.db'), { clear: true })).rejects.toThrow('dev.db')

    expect(snapshot()).toEqual(before)
  })
})

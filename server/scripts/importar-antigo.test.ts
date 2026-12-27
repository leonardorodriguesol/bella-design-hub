import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { restoreBackup } from '../src/db/backup.ts'
import { openDatabase } from '../src/db/client.ts'
import { listExpenses } from '../src/modules/expenses/expenses.service.ts'
import { listOrders } from '../src/modules/orders/orders.service.ts'
import { listServiceOrders } from '../src/modules/service-orders/service-orders.service.ts'
import { convertOldData } from './importar-antigo.ts'

const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url))
// o formato do json_agg do PostgreSQL, em UTC
const dates = { CreatedAt: '2026-01-31T23:30:00.123456+00:00', UpdatedAt: null }

const customer = { Id: 'c1', Name: 'Cliente fictício', Email: null, Phone: '11 9', Address: null, ...dates }
const order = {
  Id: 'o1', Code: 'PED-1', CustomerId: 'c1', Status: 3, TotalAmount: 1234.56, DeliveryDate: '2026-02-01T03:00:00+00:00', ...dates,
}
const orderItem = { Id: 'i1', OrderId: 'o1', ProductId: 'p1', Description: 'Mesa', Quantity: 1, UnitPrice: 1234.56 }
const serviceOrder = {
  Id: 's1', OrderId: 'o1', CustomerId: 'c1', ScheduledDate: '2026-02-02', Status: 0, Responsible: null, Notes: 'Obs', ...dates,
}
const linked = { Id: 'x1', ServiceOrderId: 's1', OrderItemId: 'i1' as string | null, Description: 'Mesa', Quantity: 1, UnitPrice: 1234.56 }
const loose = { Id: 'x2', ServiceOrderId: 's1', OrderItemId: null, Description: 'Entrega', Quantity: 1, UnitPrice: 150 }

const oldData = () => ({
  customers: [customer],
  products: [{ Id: 'p1', Name: 'Mesa', Description: null, DefaultSalePrice: 0.29, IsActive: false, ...dates }],
  product_parts: [{ Id: 'pp1', ProductId: 'p1', Name: 'Tampo', Measurements: '90x45', Quantity: 1 }],
  expenses: [
    { Id: 'e1', Description: 'MDF', Amount: 19.99, Category: 0, ExpenseDate: '2026-02-01T00:00:00+00:00', Notes: null, ...dates },
  ],
  orders: [order],
  order_items: [orderItem],
  production_schedules: [{ Id: 'ps1', ProductId: 'p1', ScheduledDate: '2026-02-01', Quantity: 2, Status: 2, ...dates }],
  production_schedule_parts: [{ Id: 'psp1', ProductionScheduleId: 'ps1', Name: 'Tampo', Measurements: '90x45', Quantity: 2 }],
  service_orders: [serviceOrder],
  service_order_items: [linked, loose],
})

let folder: string
let source: string
let target: string

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-importar-'))
  source = path.join(folder, 'dados.json')
  target = path.join(folder, 'importado.db')
})

afterEach(() => fs.rmSync(folder, { recursive: true, force: true }))

function convert(data: unknown = oldData()) {
  fs.writeFileSync(source, JSON.stringify(data))
  return convertOldData(source, target)
}

function read<T>(query: (db: ReturnType<typeof openDatabase>['db']) => T) {
  const { sqlite, db } = openDatabase(target)
  try {
    return query(db)
  } finally {
    sqlite.close()
  }
}

describe('importação do sistema antigo', () => {
  it('mantém ids, centavos, status e dias', () => {
    convert()
    expect(read((db) => listOrders(db, {}))).toEqual([
      expect.objectContaining({
        id: 'o1', code: 'PED-1', status: 3, totalAmount: 1234.56, deliveryDate: '2026-02-01', createdAt: '2026-01-31T23:30:00.123Z',
        items: [expect.objectContaining({ id: 'i1', productId: 'p1', unitPrice: 1234.56 })],
      }),
    ])
    expect(read((db) => listExpenses(db, {}))).toEqual([expect.objectContaining({ amount: 19.99, expenseDate: '2026-02-01' })])
  })

  it('gera um arquivo que o programa aceita em Restaurar backup', () => {
    convert()
    const databaseFile = path.join(folder, 'programa', 'bella.db')
    restoreBackup({ backupFile: target, databaseFile, backupsDir: path.join(folder, 'backups'), migrationsDir })
    expect(fs.existsSync(databaseFile)).toBe(true)
  })

  const extra = { orderCode: 'PED-1', description: 'Entrega', cents: 15000 }
  const product = { orderCode: 'PED-1', description: 'Mesa', cents: 123456 }

  it.each([
    ['OS intacta: o item solto é extra', [linked, loose], [false, true], [extra], []],
    ['pedido editado: produto reconhecido, extra em dúvida', [{ ...linked, OrderItemId: null }, loose], [false, false], [], [extra]],
    [
      'pedido editado e OS salva de novo: o produto repetido não vira extra',
      [linked, { ...linked, Id: 'x3', OrderItemId: null }, loose],
      [false, false, true],
      [extra],
      [product],
    ],
    [
      'pedido editado, com um extra de mesma descrição e outro preço',
      [{ ...linked, OrderItemId: null }, { ...loose, Description: 'Mesa' }],
      [false, false],
      [],
      [{ ...extra, description: 'Mesa' }],
    ],
    [
      'pedido editado, com um extra igual ao produto',
      [{ ...linked, OrderItemId: null }, { ...linked, Id: 'x3', OrderItemId: null }],
      [false, false],
      [],
      [product],
    ],
  ])('%s', (_name, items, isExtra, extras, toReview) => {
    expect(convert({ ...oldData(), service_order_items: items })).toMatchObject({ extras, toReview })
    const [imported] = read((db) => listServiceOrders(db, {}))
    expect(imported!.items.map((item) => item.isExtra)).toEqual(isExtra)
  })

  it('não grava por cima de um arquivo existente', () => {
    fs.writeFileSync(target, 'meu arquivo')
    expect(() => convert()).toThrow('já existe')
    expect(fs.readFileSync(target, 'utf8')).toBe('meu arquivo')
  })

  it.each([
    ['tabela ausente', { ...oldData(), expenses: undefined }, 'expenses'],
    ['status desconhecido', { ...oldData(), orders: [{ ...order, Status: 9 }] }, 'orders.0.Status'],
    ['pedido sem cliente', { ...oldData(), customers: [] }, 'FOREIGN KEY'],
  ])('com %s, falha e não deixa arquivo pela metade', (_name, data, message) => {
    expect(() => convert(data)).toThrow(message)
    expect(fs.existsSync(target)).toBe(false)
  })

  it('recusa um arquivo que não é JSON', () => {
    fs.writeFileSync(source, 'erro do psql')
    expect(() => convertOldData(source, target)).toThrow('JSON válido')
  })
})

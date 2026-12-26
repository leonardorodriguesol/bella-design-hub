import { describe, expect, it } from 'vitest'
import {
  calendarDateSchema,
  moneySchema,
  quantitySchema,
  requiredTextSchema,
} from '../../../shared/src/common.ts'
import { ExpenseCategory, OrderStatus, ProductionStatus, ServiceOrderStatus } from '../../../shared/src/enums.ts'

/** Recusa com mensagem própria, e não com o texto padrão em inglês do Zod. */
function expectRejected(schema: typeof moneySchema | typeof quantitySchema | typeof calendarDateSchema, value: unknown) {
  const result = schema.safeParse(value)
  expect(result.success, `aceitou ${String(value)}`).toBe(false)
  const message = result.error?.issues[0]?.message ?? ''
  expect(message).not.toBe('')
  expect(message).not.toMatch(/invalid|expected|too (small|big)/i)
}

describe('dinheiro', () => {
  it.each([0, 0.1, 0.29, 1470, 1234.56, 999999999])('aceita %s', (value) => {
    expect(moneySchema.parse(value)).toBe(value)
  })

  it.each([10.999, 0.001, -1, 'texto', '10', Number.NaN, Number.POSITIVE_INFINITY, null, undefined])(
    'recusa %s com mensagem em português',
    (value) => expectRejected(moneySchema, value),
  )
})

describe('quantidade', () => {
  it.each([1, 2147483647])('aceita %s', (value) => {
    expect(quantitySchema.parse(value)).toBe(value)
  })

  it.each([0, -1, 1.5, 2147483648, '1', Number.NaN, undefined])('recusa %s com mensagem em português', (value) =>
    expectRejected(quantitySchema, value),
  )
})

describe('data de calendário', () => {
  it.each([
    ['2026-02-01', '2026-02-01'],
    ['2026-02-01T00:00:00.000Z', '2026-02-01'],
    ['2026-02-28T23:59:59.999Z', '2026-02-28'],
    ['2028-02-29', '2028-02-29'],
  ])('lê %s como %s', (input, output) => {
    expect(calendarDateSchema.parse(input)).toBe(output)
  })

  it.each([
    '2026-02-30',
    '2026-02-29',
    '2026-13-01',
    '01/02/2026',
    '2026-2-1',
    '2026-02-01T00:00:00',
    '2026-02-01T00:00:00-03:00',
    '',
    20260201,
    undefined,
  ])('recusa %s com mensagem em português', (value) => expectRejected(calendarDateSchema, value))
})

describe('texto obrigatório', () => {
  const schema = requiredTextSchema(5)

  it('aceita um texto no limite', () => {
    expect(schema.parse('abcde')).toBe('abcde')
  })

  it.each(['', '   ', 'abcdef', null, undefined])('recusa %j', (value) => {
    expect(schema.safeParse(value).success).toBe(false)
  })
})

describe('enums', () => {
  it('têm os nomes e números do contrato', () => {
    expect(OrderStatus).toEqual({ Pending: 0, InProduction: 1, Shipped: 2, Delivered: 3, Cancelled: 4 })
    expect(ServiceOrderStatus).toEqual({ Scheduled: 0, InRoute: 1, Delivered: 2, Cancelled: 3 })
    expect(ProductionStatus).toEqual({ Planned: 0, InProgress: 1, Completed: 2, Cancelled: 3 })
    expect(ExpenseCategory).toEqual({ Materials: 0, Labor: 1, Logistics: 2, Utilities: 3, Other: 99 })
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { countInTab, getOrderSituation, hasServiceOrder, isOrderOverdue } from '../../src/lib/orders'

describe('atraso do pedido', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 1, 10, 23, 30))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['entrega hoje', 'Pending', '2026-02-10', false],
    ['entrega ontem', 'Pending', '2026-02-09', true],
    ['enviado, entrega ontem', 'Shipped', '2026-02-09T00:00:00.000Z', true],
    ['entregue', 'Delivered', '2026-02-09', false],
    ['cancelado', 'Cancelled', '2026-02-09', false],
    ['sem data', 'InProduction', undefined, false],
  ] as const)('%s', (_case, status, deliveryDate, overdue) => {
    expect(isOrderOverdue({ status, deliveryDate })).toBe(overdue)
    expect(getOrderSituation({ status, deliveryDate })).toBe(overdue ? 'Overdue' : status)
  })

  it('o atrasado conta na aba do status gravado e em Atrasados', () => {
    const orders = [{ status: 'Pending' as const, deliveryDate: '2026-02-09' }]

    expect(countInTab(orders, 'Pending')).toBe(1)
    expect(countInTab(orders, 'Overdue')).toBe(1)
  })
})

describe('ordem de serviço do pedido', () => {
  it('não conta a cancelada nem a de outro pedido', () => {
    expect(hasServiceOrder([{ orderId: 'o1', status: 'Scheduled' }], 'o1')).toBe(true)
    expect(hasServiceOrder([{ orderId: 'o1', status: 'Cancelled' }], 'o1')).toBe(false)
    expect(hasServiceOrder([{ orderId: 'o2', status: 'Delivered' }], 'o1')).toBe(false)
  })
})

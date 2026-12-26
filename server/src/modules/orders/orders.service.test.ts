import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { customers, orderItems, orders } from '../../db/schema.ts'
import { createTestClient } from '../../test/client.ts'
import { getOrder } from './orders.service.ts'

const api = createTestClient()
afterAll(() => api.close())

// usado pelas ordens de serviço; precisa do banco, por isso não roda contra um servidor externo
describe.skipIf(Boolean(process.env.CONTRACT_BASE_URL))('service de pedidos', () => {
  it('getOrder devolve o pedido em reais e com os itens', () => {
    const [customerId, id, itemId] = [randomUUID(), randomUUID(), randomUUID()]
    const createdAt = '2026-02-01T12:00:00.000Z'
    api.db!.insert(customers).values({ id: customerId, name: 'Cliente', createdAt }).run()
    api.db!.insert(orders).values({ id, code: 'PED-1', customerId, status: 1, totalAmountCents: 2100, createdAt }).run()
    api.db!
      .insert(orderItems)
      .values({ id: itemId, orderId: id, description: 'Painel', quantity: 2, unitPriceCents: 1050 })
      .run()

    expect(getOrder(api.db!, id)).toMatchObject({
      id,
      code: 'PED-1',
      customerId,
      status: 1,
      totalAmount: 21,
      items: [{ id: itemId, orderId: id, description: 'Painel', quantity: 2, unitPrice: 10.5, total: 21 }],
    })
  })
})

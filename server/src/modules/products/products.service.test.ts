import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { productParts, products } from '../../db/schema.ts'
import { createTestClient } from '../../test/client.ts'
import { findExistingProductIds, getProduct } from './products.service.ts'

const api = createTestClient()
afterAll(() => api.close())

// usado pelos outros módulos; precisa do banco, por isso não roda contra um servidor externo
describe.skipIf(Boolean(process.env.CONTRACT_BASE_URL))('service de produtos', () => {
  const insert = () => {
    const id = randomUUID()
    api
      .db!.insert(products)
      .values({ id, name: 'Produto Service', defaultSalePriceCents: 1050, isActive: true, createdAt: '2026-02-01T12:00:00.000Z' })
      .run()
    api.db!.insert(productParts).values({ id: randomUUID(), productId: id, name: 'Tampo', quantity: 2 }).run()
    return id
  }

  it('getProduct devolve o produto em reais e com as peças', () => {
    const id = insert()

    expect(getProduct(api.db!, id)).toMatchObject({
      id,
      name: 'Produto Service',
      defaultSalePrice: 10.5,
      parts: [{ productId: id, name: 'Tampo', quantity: 2 }],
    })
  })

  it('findExistingProductIds devolve só os ids que existem', () => {
    const [first, second] = [insert(), insert()]

    expect([...findExistingProductIds(api.db!, [first, randomUUID(), second])].sort()).toEqual([first, second].sort())
    expect([...findExistingProductIds(api.db!, [randomUUID()])]).toEqual([])
    expect([...findExistingProductIds(api.db!, [])]).toEqual([])
  })
})

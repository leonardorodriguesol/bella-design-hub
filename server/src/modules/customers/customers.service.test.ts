import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { customers } from '../../db/schema.ts'
import { createTestClient } from '../../test/client.ts'
import { customerExists, getCustomer } from './customers.service.ts'

const api = createTestClient()
afterAll(() => api.close())

// usado pelos outros módulos; precisa do banco, por isso não roda contra um servidor externo
describe.skipIf(Boolean(process.env.CONTRACT_BASE_URL))('service de clientes', () => {
  const insert = () => {
    const id = randomUUID()
    api.db!.insert(customers).values({ id, name: 'Cliente Service', createdAt: '2026-02-01T12:00:00.000Z' }).run()
    return id
  }

  it('customerExists diz se o cliente existe', () => {
    expect(customerExists(api.db!, insert())).toBe(true)
    expect(customerExists(api.db!, randomUUID())).toBe(false)
  })

  it('getCustomer devolve o cliente', () => {
    const id = insert()

    expect(getCustomer(api.db!, id)).toMatchObject({ id, name: 'Cliente Service' })
  })
})

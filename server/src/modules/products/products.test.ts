import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { customers, orderItems, orders, products } from '../../db/schema.ts'
import { byDifference, createTestClient, differs, external } from '../../test/client.ts'

const api = createTestClient()
afterAll(() => api.close())

const URL = '/api/products'
const UUID = /^[0-9a-f-]{36}$/i
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const NOT_FOUND = { message: 'Produto não encontrado.' }
const IN_USE = { message: 'Não é possível excluir o produto porque ele possui produção planejada.' }

const part = { name: 'Lateral', measurements: '50 x 70 cm', quantity: 2 }
const full = { name: 'Armário', description: 'Duas portas', defaultSalePrice: 1234.56, isActive: false, parts: [part] }
const minimal = { name: 'Mesa', defaultSalePrice: 100, parts: [{ name: 'Tampo', quantity: 1 }] }

interface Part {
  id: string
  productId: string
  name: string
  measurements?: string
  quantity: number
}

interface Product {
  id: string
  name: string
  description?: string
  defaultSalePrice: number
  isActive: boolean
  createdAt: string
  updatedAt?: string
  parts: Part[]
}

const json = (response: Response): Promise<unknown> => response.json().catch(() => null)

/** A ordem das peças não faz parte do contrato. */
const sorted = (product: Product) => ({ ...product, parts: [...product.parts].sort((a, b) => a.id.localeCompare(b.id)) })

async function find(id: string) {
  const response = await api.get(`${URL}/${id}`)
  expect(response.status).toBe(200)
  return sorted((await response.json()) as Product)
}

async function create(body: object = full) {
  const response = await api.post(URL, body)
  expect(response.status).toBe(201)
  return sorted((await response.json()) as Product)
}

async function expectFieldError(response: Response, field: string) {
  expect(response.status).toBe(400)
  // o corpo do 404 e do 400 é diferença listada: contra o .NET, vale só o status
  if (external) return
  const body = (await response.json()) as { title: string; status: number; errors: Record<string, string[]> }
  expect(body).toMatchObject({ title: 'Dados inválidos.', status: 400 })
  expect(Object.keys(body.errors)).toEqual([field])
  expect(body.errors[field]?.[0]).toBeTruthy()
  expect(body.errors[field]?.[0]).not.toMatch(/invalid|expected|required|too (small|big)/i)
}

describe('cadastro de produtos', () => {
  it('cria com todos os campos e devolve 201 com as peças', async () => {
    const created = await create()

    expect(created).toEqual({
      ...full,
      id: expect.stringMatching(UUID),
      createdAt: expect.stringMatching(INSTANT),
      parts: [{ ...part, id: expect.stringMatching(UUID), productId: created.id }],
    })
    expect(await find(created.id)).toEqual(created)
    const list = (await json(await api.get(URL))) as Product[]
    expect(list.filter((p) => p.id === created.id).map(sorted)).toEqual([created])
  })

  it('nasce ativo e omite os campos nulos', async () => {
    const created = await create({ ...minimal, description: null, parts: [{ name: 'Tampo', measurements: null, quantity: 1 }] })

    expect(created.isActive).toBe(true)
    expect(Object.keys(created).sort()).toEqual(['createdAt', 'defaultSalePrice', 'id', 'isActive', 'name', 'parts'])
    expect(Object.keys(created.parts[0]!).sort()).toEqual(['id', 'name', 'productId', 'quantity'])
  })

  it.skipIf(external)('guarda o preço em centavos', async () => {
    const { id } = await create()

    const [row] = api.db!.select().from(products).where(eq(products.id, id)).all()
    expect(row?.defaultSalePriceCents).toBe(123456)
  })

  it.skipIf(differs('ordenação alfabética'))('lista na ordem alfabética do português', async () => {
    const ids: string[] = []
    for (const name of ['Carla', 'bruno', 'Álvaro']) ids.push((await create({ ...minimal, name })).id)

    const list = (await json(await api.get(URL))) as Product[]

    expect(list.filter((p) => ids.includes(p.id)).map((p) => p.name)).toEqual(['Álvaro', 'bruno', 'Carla'])
  })

  it('no PUT substitui todas as peças, preenche updatedAt, mantém createdAt e anula o opcional ausente', async () => {
    const created = await create()

    const response = await api.put(`${URL}/${created.id}`, {
      name: 'Armário novo',
      defaultSalePrice: 0.3,
      parts: [
        { name: 'Porta', quantity: 1 },
        { name: 'Fundo', quantity: 3 },
      ],
    })

    expect(response.status).toBe(200)
    const updated = sorted((await response.json()) as Product)
    expect(updated).toEqual({
      id: created.id,
      name: 'Armário novo',
      defaultSalePrice: 0.3,
      isActive: true,
      createdAt: created.createdAt,
      updatedAt: expect.stringMatching(INSTANT),
      parts: expect.any(Array),
    })
    expect(updated.parts.map((p) => [p.name, p.quantity, p.productId]).sort()).toEqual([
      ['Fundo', 3, created.id],
      ['Porta', 1, created.id],
    ])
    expect(await find(created.id)).toEqual(updated)
  })

  it('exclui com 204 sem corpo', async () => {
    const created = await create()

    const response = await api.delete(`${URL}/${created.id}`)

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect((await api.get(`${URL}/${created.id}`)).status).toBe(404)
  })
})

describe('validação do produto', () => {
  it('aceita os limites', async () => {
    const limits = {
      name: 'n'.repeat(200),
      description: 'd'.repeat(500),
      defaultSalePrice: 999999999,
      parts: [{ name: 'p'.repeat(200), measurements: 'm'.repeat(200), quantity: 2147483647 }],
    }

    expect(await create(limits)).toMatchObject(limits)
    expect((await create({ ...minimal, defaultSalePrice: 0 })).defaultSalePrice).toBe(0)
  })

  const withPart = (change: object) => ({ parts: [{ ...part, ...change }] })
  const invalid: [string, string, object][] = [
    ['nome ausente', 'name', { name: undefined }],
    ['nome só com espaços', 'name', { name: '   ' }],
    ['nome acima de 200', 'name', { name: 'n'.repeat(201) }],
    ['descrição acima de 500', 'description', { description: 'd'.repeat(501) }],
    ['preço ausente', 'defaultSalePrice', { defaultSalePrice: undefined }],
    ['preço negativo', 'defaultSalePrice', { defaultSalePrice: -1 }],
    ['preço com 3 casas', 'defaultSalePrice', { defaultSalePrice: 10.999 }],
    ['preço em texto', 'defaultSalePrice', { defaultSalePrice: '10' }],
    ['preço acima do limite', 'defaultSalePrice', { defaultSalePrice: 999999999.01 }],
    ['isActive em texto', 'isActive', { isActive: 'sim' }],
    ['peças ausentes', 'parts', { parts: undefined }],
    ['lista de peças vazia', 'parts', { parts: [] }],
    ['peça sem nome', 'parts.0.name', withPart({ name: '  ' })],
    ['nome de peça acima de 200', 'parts.0.name', withPart({ name: 'p'.repeat(201) })],
    ['medidas acima de 200', 'parts.0.measurements', withPart({ measurements: 'm'.repeat(201) })],
    ['quantidade ausente', 'parts.0.quantity', withPart({ quantity: undefined })],
    ['quantidade zero', 'parts.0.quantity', withPart({ quantity: 0 })],
    ['quantidade fracionada', 'parts.0.quantity', withPart({ quantity: 1.5 })],
    ['quantidade acima do limite', 'parts.0.quantity', withPart({ quantity: 2147483648 })],
  ]

  /** Casos em que o status do .NET é outro, com o motivo. Os demais são comparados com ele. */
  const reasons: Parameters<typeof byDifference>[1] = {
    'preço com 3 casas': 'dinheiro com 3 casas',
    'preço ausente': 'campo ausente ou número em texto',
    'preço em texto': 'campo ausente ou número em texto',
  }

  for (const [reason, cases] of byDifference(invalid, reasons)) {
    it.skipIf(differs(reason)).each(cases)('recusa %s no POST', async (_case, field, change) => {
      await expectFieldError(await api.post(URL, { ...full, ...change }), field)
    })

    it.skipIf(differs(reason)).each(cases)('recusa %s no PUT e não altera o produto', async (_case, field, change) => {
      const created = await create()

      await expectFieldError(await api.put(`${URL}/${created.id}`, { ...full, ...change }), field)
      expect(await find(created.id)).toEqual(created)
    })
  }

  it.each([
    ['ausentes', undefined],
    ['vazias', []],
  ])('explica que falta peça quando as peças estão %s', async (_case, parts) => {
    const response = await api.post(URL, { ...full, parts })

    expect(response.status).toBe(400)
    if (external) return
    const body = (await response.json()) as { errors: Record<string, string[]> }
    expect(body.errors.parts?.[0]).toMatch(/^Produto deve ter ao menos uma peça\.?$/)
  })
})

describe('produto que não existe', () => {
  it.each([
    ['inexistente', randomUUID()],
    ['que não é UUID', 'abc'],
  ])('devolve 404 para id %s em GET, PUT e DELETE', async (_case, id) => {
    const responses = [await api.get(`${URL}/${id}`), await api.put(`${URL}/${id}`, full), await api.delete(`${URL}/${id}`)]

    for (const response of responses) {
      expect(response.status).toBe(404)
      if (!external) expect(await json(response)).toEqual(NOT_FOUND)
    }
  })
})

describe.skipIf(external)('gravação do produto', () => {
  it('mantém o produto e as peças antigas quando o PUT falha no meio', async () => {
    const created = await create()
    api.db!.run(
      sql.raw(`create trigger fail_part before insert on product_parts
        when new.name = 'Falha' begin select raise(abort, 'falha provocada'); end`),
    )
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await api.put(`${URL}/${created.id}`, {
      ...full,
      name: 'Não deve ficar',
      parts: [
        { name: 'Porta', quantity: 1 },
        { name: 'Falha', quantity: 1 },
      ],
    })

    log.mockRestore()
    api.db!.run(sql.raw('drop trigger fail_part'))
    expect(response.status).toBe(500)
    expect(await find(created.id)).toEqual(created)
  })
})

describe('exclusão de produto com vínculo', () => {
  it.skipIf(differs('409 em vez de 500'))('recusa com 409 o produto com produção planejada', async () => {
    const created = await create()
    const planned = await api.post('/api/productionSchedules', {
      productId: created.id,
      scheduledDate: '2026-02-10',
      quantity: 1,
    })
    expect(planned.status).toBe(201)

    const response = await api.delete(`${URL}/${created.id}`)

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual(IN_USE)
    expect(await find(created.id)).toEqual(created)
  })

  it.skipIf(external)('exclui o produto que só está em pedido e mantém o item sem produto', async () => {
    const { id: productId } = await create()
    const [customerId, orderId, itemId] = [randomUUID(), randomUUID(), randomUUID()]
    const createdAt = '2026-02-01T12:00:00.000Z'
    api.db!.insert(customers).values({ id: customerId, name: 'Cliente', createdAt }).run()
    api.db!.insert(orders).values({ id: orderId, code: 'PED-1', customerId, status: 0, totalAmountCents: 100, createdAt }).run()
    api.db!
      .insert(orderItems)
      .values({ id: itemId, orderId, productId, description: 'Armário', quantity: 1, unitPriceCents: 100 })
      .run()

    const response = await api.delete(`${URL}/${productId}`)

    expect(response.status).toBe(204)
    const [item] = api.db!.select().from(orderItems).where(eq(orderItems.id, itemId)).all()
    expect(item).toMatchObject({ orderId, productId: null, description: 'Armário' })
  })
})

describe('isActive nulo', () => {
  it('é recusado no campo certo', async () => {
    await expectFieldError(await api.post(URL, { ...full, isActive: null }), 'isActive')
  })
})

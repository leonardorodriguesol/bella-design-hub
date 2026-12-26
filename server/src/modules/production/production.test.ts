import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { productParts } from '../../db/schema.ts'
import { createTestClient, differs, external } from '../../test/client.ts'

const api = createTestClient()
afterAll(() => api.close())

const URL = '/api/productionSchedules'
const UUID = /^[0-9a-f-]{36}$/i
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const DATE = '2026-02-10'
const OVER_LIMIT = { message: 'Quantidade acima do limite permitido.' }

interface PartInput {
  name: string
  measurements?: string
  quantity: number
}

interface Schedule {
  id: string
  productId: string
  product: { id: string; name: string }
  scheduledDate: string
  quantity: number
  status: number
  createdAt: string
  updatedAt?: string
  parts: (PartInput & { id: string; productionScheduleId: string })[]
}

const twoParts: PartInput[] = [
  { name: 'Lateral', measurements: '50 cm', quantity: 1 },
  { name: 'Prateleira', quantity: 2 },
]

const json = (response: Response): Promise<unknown> => response.json().catch(() => null)

const productBody = (parts: PartInput[], name = 'Armário') => ({ name, defaultSalePrice: 100, parts })

async function createProduct(parts: PartInput[] = twoParts, name?: string) {
  const response = await api.post('/api/products', productBody(parts, name))
  expect(response.status).toBe(201)
  return ((await response.json()) as { id: string }).id
}

async function updateParts(productId: string, parts: PartInput[]) {
  expect((await api.put(`/api/products/${productId}`, productBody(parts))).status).toBe(200)
}

async function plan(productId: string, quantity: number, scheduledDate = DATE, status = 201) {
  const response = await api.post(URL, { productId, scheduledDate, quantity })
  expect(response.status).toBe(status)
  return (await response.json()) as Schedule
}

async function find(id: string) {
  const response = await api.get(`${URL}/${id}`)
  expect(response.status).toBe(200)
  return (await response.json()) as Schedule
}

/** Só os planejamentos dos produtos do teste, na ordem da resposta. */
async function list(query: string, productIds: string[]) {
  const response = await api.get(`${URL}${query}`)
  expect(response.status).toBe(200)
  return ((await response.json()) as Schedule[]).filter((s) => productIds.includes(s.productId))
}

/** Nome, medidas e quantidade, sem depender da ordem das peças. */
const summary = (schedule: Schedule) =>
  schedule.parts.map((p) => `${p.name}|${p.measurements ?? ''}|${p.quantity}`).sort()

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

describe('planejamento novo', () => {
  it('responde 201, status 0 e multiplica as peças pela quantidade', async () => {
    const productId = await createProduct()

    const created = await plan(productId, 5)

    expect(created).toEqual({
      id: expect.stringMatching(UUID),
      productId,
      product: expect.objectContaining({ id: productId, name: 'Armário', defaultSalePrice: 100 }),
      scheduledDate: DATE,
      quantity: 5,
      status: 0,
      createdAt: expect.stringMatching(INSTANT),
      parts: expect.any(Array),
    })
    expect(summary(created)).toEqual(['Lateral|50 cm|5', 'Prateleira||10'])
    for (const part of created.parts) {
      expect(part).toMatchObject({ id: expect.stringMatching(UUID), productionScheduleId: created.id })
    }
    const found = await find(created.id)
    expect(found).toMatchObject({ id: created.id, productId, product: { id: productId }, quantity: 5 })
    expect(summary(found)).toEqual(summary(created))
  })

  it.skipIf(differs('formato das datas'))('aceita a data em ISO e devolve só o dia', async () => {
    const created = await plan(await createProduct(), 1, '2026-02-10T00:00:00.000Z')

    expect(created.scheduledDate).toBe(DATE)
  })

  it('em datas diferentes cria registros separados', async () => {
    const productId = await createProduct()

    const first = await plan(productId, 5)
    const second = await plan(productId, 3, '2026-02-11')

    expect(second.id).not.toBe(first.id)
    expect((await list('', [productId])).map((s) => s.quantity)).toEqual([5, 3])
  })

  it('de produtos diferentes na mesma data cria registros separados', async () => {
    const first = await plan(await createProduct(), 5)
    const second = await plan(await createProduct(), 3)

    expect(second.id).not.toBe(first.id)
    expect((await find(first.id)).quantity).toBe(5)
  })
})

describe('soma no mesmo produto e data', () => {
  it('responde 200, mantém um só registro e recalcula as peças', async () => {
    const productId = await createProduct()
    const first = await plan(productId, 5)

    const summed = await plan(productId, 3, DATE, 200)

    expect(summed).toMatchObject({
      id: first.id,
      productId,
      product: { id: productId },
      quantity: 8,
      status: 0,
      createdAt: first.createdAt,
      updatedAt: expect.stringMatching(INSTANT),
    })
    expect(summary(summed)).toEqual(['Lateral|50 cm|8', 'Prateleira||16'])
    const all = await list('', [productId])
    expect(all).toHaveLength(1)
    expect(summary(all[0]!)).toEqual(summary(summed))
  })

  const usesCurrentProduct = async (_case: string, parts: PartInput[], expected: string[]) => {
    const productId = await createProduct()
    await plan(productId, 5)
    await updateParts(productId, parts)

    const summed = await plan(productId, 3, DATE, 200)

    expect(summary(summed)).toEqual(expected)
    expect(summary(await find(summed.id))).toEqual(expected)
  }

  it.skipIf(differs('soma na produção depois de mudar as peças')).each([
    ['ganhou peça', [...twoParts, { name: 'Porta', quantity: 3 }], ['Lateral|50 cm|8', 'Porta||24', 'Prateleira||16']],
    [
      'mudou peças',
      [
        { name: 'Lateral', measurements: '70 cm', quantity: 4 },
        { name: 'Gaveta', quantity: 2 },
      ],
      ['Gaveta||16', 'Lateral|70 cm|32'],
    ],
  ])('usa o produto atual quando ele %s', usesCurrentProduct)

  it.each([['perdeu peça', [twoParts[0]!], ['Lateral|50 cm|8']]])('usa o produto atual quando ele %s', usesCurrentProduct)

  it.skipIf(differs('peças de mesmo nome na soma'))('calcula separadamente duas peças de mesmo nome', async () => {
    const productId = await createProduct([
      { name: 'Lateral', quantity: 1 },
      { name: 'Lateral', quantity: 2 },
    ])

    expect(summary(await plan(productId, 5))).toEqual(['Lateral||10', 'Lateral||5'])
    const summed = await plan(productId, 3, DATE, 200)

    expect(summary(summed)).toEqual(['Lateral||16', 'Lateral||8'])
    expect(summary(await find(summed.id))).toEqual(['Lateral||16', 'Lateral||8'])
  })

  it.each([1, 2, 3])('mantém o status %i', async (status) => {
    const productId = await createProduct()
    const { id } = await plan(productId, 5)
    expect((await api.patch(`${URL}/${id}/status`, { status })).status).toBe(200)

    const summed = await plan(productId, 3, DATE, 200)

    expect(summed).toMatchObject({ id, status, quantity: 8 })
  })
})

describe('limite da quantidade', () => {
  const MAX = 2147483647

  it.skipIf(differs('quantidade de peça acima do limite'))('aceita a peça exatamente no maior inteiro seguro', async () => {
    // 20394401 * 441650591 = Number.MAX_SAFE_INTEGER
    const productId = await createProduct([{ name: 'Pino', quantity: 20394401 }])

    const created = await plan(productId, 441650591)

    expect(created.parts[0]?.quantity).toBe(Number.MAX_SAFE_INTEGER)
  })

  it.skipIf(differs('quantidade de peça acima do limite'))('recusa o planejamento novo acima do limite e não grava nada', async () => {
    const productId = await createProduct([{ name: 'Pino', quantity: MAX }])

    const response = await api.post(URL, { productId, scheduledDate: DATE, quantity: MAX })

    expect(response.status).toBe(400)
    expect(await json(response)).toEqual(OVER_LIMIT)
    expect(await list('', [productId])).toEqual([])
  })

  it.skipIf(differs('quantidade de peça acima do limite'))('recusa a soma acima do limite e não altera o registro', async () => {
    const productId = await createProduct([
      { name: 'Base', quantity: 1 },
      { name: 'Pino', quantity: MAX },
    ])
    const first = await plan(productId, 1)
    const before = await find(first.id)

    const response = await api.post(URL, { productId, scheduledDate: DATE, quantity: MAX - 1 })

    expect(response.status).toBe(400)
    expect(await json(response)).toEqual(OVER_LIMIT)
    expect(await find(first.id)).toEqual(before)
  })
})

describe('alteração do produto', () => {
  it('não muda a produção já planejada', async () => {
    const productId = await createProduct()
    const { id } = await plan(productId, 5)
    const before = await find(id)

    await updateParts(productId, [{ name: 'Porta', quantity: 7 }])

    const after = await find(id)
    expect(after.parts).toEqual(before.parts)
    expect(after).toMatchObject({ quantity: 5, status: 0 })
    expect(after.updatedAt).toBeUndefined()
  })
})

describe('validação do planejamento', () => {
  let productId: string
  beforeAll(async () => {
    productId = await createProduct()
  })

  it('recusa produto inexistente', async () => {
    const response = await api.post(URL, { productId: randomUUID(), scheduledDate: DATE, quantity: 1 })

    expect(response.status).toBe(400)
    if (!external) expect(await json(response)).toEqual({ message: 'Produto não encontrado.' })
  })

  it.skipIf(external)('recusa produto sem peças', async () => {
    const id = await createProduct()
    api.db!.delete(productParts).where(eq(productParts.productId, id)).run()

    const response = await api.post(URL, { productId: id, scheduledDate: DATE, quantity: 1 })

    expect(response.status).toBe(400)
    if (!external) expect(await json(response)).toEqual({ message: 'Produto não possui peças cadastradas.' })
    expect(await list('', [id])).toEqual([])
  })

  it.each([
    ['sem produto', 'productId', { productId: undefined }],
    ['com data inexistente', 'scheduledDate', { scheduledDate: '2026-02-30' }],
    ['com data em outro formato', 'scheduledDate', { scheduledDate: '10/02/2026' }],
    ['sem quantidade', 'quantity', { quantity: undefined }],
    ['com quantidade zero', 'quantity', { quantity: 0 }],
    ['com quantidade negativa', 'quantity', { quantity: -1 }],
    ['com quantidade fracionada', 'quantity', { quantity: 1.5 }],
    ['com quantidade acima do limite', 'quantity', { quantity: 2147483648 }],
  ])('recusa planejamento %s', async (_case, field, change) => {
    await expectFieldError(await api.post(URL, { productId, scheduledDate: DATE, quantity: 1, ...change }), field)
    expect(await list('', [productId])).toEqual([])
  })

  it.skipIf(differs('scheduledDate obrigatória'))('recusa planejamento sem data', async () => {
    await expectFieldError(await api.post(URL, { productId, quantity: 1 }), 'scheduledDate')
    expect(await list('', [productId])).toEqual([])
  })
})

describe('status da produção', () => {
  it.each([0, 1, 2, 3])('o PATCH grava o status %i e devolve o registro completo', async (status) => {
    const productId = await createProduct()
    const created = await plan(productId, 5)

    const response = await api.patch(`${URL}/${created.id}/status`, { status })

    expect(response.status).toBe(200)
    const updated = (await response.json()) as Schedule
    expect(updated).toMatchObject({
      id: created.id,
      productId,
      product: { id: productId },
      scheduledDate: DATE,
      quantity: 5,
      status,
      createdAt: created.createdAt,
      updatedAt: expect.stringMatching(INSTANT),
    })
    expect(summary(updated)).toEqual(summary(created))
    expect((await find(created.id)).status).toBe(status)
  })

  const refuseStatus = async (_case: string, status: unknown) => {
    const { id } = await plan(await createProduct(), 1)

    await expectFieldError(await api.patch(`${URL}/${id}/status`, { status }), 'status')
    expect((await find(id)).status).toBe(0)
  }

  it.skipIf(differs('enum fora da lista')).each([['fora da lista', 9]])('recusa status %s', refuseStatus)
  it.each([['em texto', 'Completed']])('recusa status %s', refuseStatus)
  it.skipIf(differs('campo ausente ou número em texto')).each([['ausente', undefined]])('recusa status %s', refuseStatus)
})

describe('exclusão e registro inexistente', () => {
  it('exclui com 204 sem corpo e libera a exclusão do produto', async () => {
    const productId = await createProduct()
    const { id } = await plan(productId, 1)

    const response = await api.delete(`${URL}/${id}`)

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect((await api.get(`${URL}/${id}`)).status).toBe(404)
    expect((await api.delete(`/api/products/${productId}`)).status).toBe(204)
  })

  it.each([
    ['inexistente', randomUUID()],
    ['que não é UUID', 'abc'],
  ])('devolve 404 para id %s em GET, PATCH e DELETE', async (_case, id) => {
    const responses = [
      await api.get(`${URL}/${id}`),
      await api.patch(`${URL}/${id}/status`, { status: 1 }),
      await api.delete(`${URL}/${id}`),
    ]

    for (const response of responses) {
      expect(response.status).toBe(404)
      // o nome do recurso na mensagem não está definido no plano
      if (!external) expect(await json(response)).toEqual({ message: expect.stringMatching(/ não encontrad[oa]\.$/) })
    }
  })
})

describe('filtros e ordem', () => {
  let cabinet: string, bench: string
  let ids: string[]

  beforeAll(async () => {
    cabinet = await createProduct(twoParts, 'Armário')
    bench = await createProduct(twoParts, 'Banco')
    ids = [cabinet, bench]
    // fora de ordem, para a lista não sair certa por acaso
    await plan(bench, 1, '2025-03-02')
    await plan(bench, 1, '2025-03-01')
    const { id } = await plan(cabinet, 1, '2025-03-03')
    await plan(cabinet, 1, '2025-03-02')
    expect((await api.patch(`${URL}/${id}/status`, { status: 2 })).status).toBe(200)
  })

  const keys = async (query: string) =>
    (await list(query, ids)).map((s) => `${s.scheduledDate} ${s.productId === cabinet ? 'Armário' : 'Banco'}`)

  it('lista por data e depois pelo nome do produto, com produto e peças', async () => {
    expect(await keys('')).toEqual(['2025-03-01 Banco', '2025-03-02 Armário', '2025-03-02 Banco', '2025-03-03 Armário'])
    const [first] = await list('', ids)
    expect(first?.product).toMatchObject({ id: bench, name: 'Banco' })
    expect(summary(first!)).toEqual(['Lateral|50 cm|1', 'Prateleira||2'])
  })

  it.each([
    ['scheduledDate=2025-03-02', ['2025-03-02 Armário', '2025-03-02 Banco']],
    ['startDate=2025-03-02&endDate=2025-03-02', ['2025-03-02 Armário', '2025-03-02 Banco']],
    ['startDate=2025-03-03', ['2025-03-03 Armário']],
    ['endDate=2025-03-01', ['2025-03-01 Banco']],
    ['status=2', ['2025-03-03 Armário']],
    ['status=Completed', ['2025-03-03 Armário']],
    ['status=0&startDate=2025-03-02', ['2025-03-02 Armário', '2025-03-02 Banco']],
  ])('filtra por %s', async (query, expected) => {
    expect(await keys(`?${query}`)).toEqual(expected)
  })

  it.each([
    ['status', '9'],
    ['status', 'Feito'],
    ['scheduledDate', '2025-02-30'],
    ['endDate', 'abc'],
  ])('recusa o filtro %s=%s', async (field, value) => {
    await expectFieldError(await api.get(`${URL}?${field}=${value}`), field)
  })

  it.skipIf(differs('filtro de data fora do formato'))('recusa o filtro startDate em outro formato', async () => {
    await expectFieldError(await api.get(`${URL}?startDate=01/03/2025`), 'startDate')
  })
})

describe('decisões do contrato da produção', () => {
  it.skipIf(differs('product da produção com parts'))('devolve o produto completo, com peças, em GET, POST e PATCH', async () => {
    const productId = await createProduct()
    const product = await json(await api.get(`/api/products/${productId}`))

    const created = await plan(productId, 1)
    const summed = await plan(productId, 1, DATE, 200)
    const patched = (await json(await api.patch(`${URL}/${created.id}/status`, { status: 1 }))) as Schedule

    for (const schedule of [created, summed, patched, await find(created.id), ...(await list('', [productId]))]) {
      expect(schedule.product).toEqual(product)
      expect(schedule.product).toHaveProperty('parts')
    }
  })

  it('usa a mensagem "Planejamento não encontrado." no 404', async () => {
    const response = await api.get(`${URL}/${randomUUID()}`)

    expect(response.status).toBe(404)
    if (!external) expect(await json(response)).toEqual({ message: 'Planejamento não encontrado.' })
  })

  it.skipIf(differs('soma de produção acima de 2147483647'))('recusa a soma em que a quantidade passa do limite, sem mudar nada', async () => {
    const productId = await createProduct([{ name: 'Pino', quantity: 1 }])
    const { id } = await plan(productId, 2147483647)
    const before = await find(id)

    const response = await api.post(URL, { productId, scheduledDate: DATE, quantity: 1 })

    expect(response.status).toBe(400)
    expect(await json(response)).toEqual(OVER_LIMIT)
    expect(await find(id)).toEqual(before)
  })

  it.skipIf(differs('ordenação alfabética'))('ordena o nome do produto na ordem alfabética do português', async () => {
    const ids: string[] = []
    for (const name of ['Carla', 'bruno', 'Álvaro']) {
      const productId = await createProduct(twoParts, name)
      await plan(productId, 1, '2025-04-01')
      ids.push(productId)
    }

    expect((await list('', ids)).map((s) => s.product.name)).toEqual(['Álvaro', 'bruno', 'Carla'])
  })
})

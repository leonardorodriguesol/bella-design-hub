import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import type { CustomerResponse } from '../../../../shared/src/customer.ts'
import { customers, orders, serviceOrders } from '../../db/schema.ts'
import { createTestClient, differs, external } from '../../test/client.ts'

const api = createTestClient()
afterAll(() => api.close())

const URL = '/api/customers'
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const NOT_FOUND = { message: 'Cliente não encontrado.' }
const IN_USE = { message: 'Não é possível excluir o cliente porque ele possui pedidos ou ordens de serviço.' }

const full = { name: 'Maria Souza', email: 'maria@exemplo.com', phone: '11999999999', address: 'Rua A, 123' }

const json = (response: Response): Promise<unknown> => response.json().catch(() => null)

async function create(body: object = full) {
  const response = await api.post(URL, body)
  expect(response.status).toBe(201)
  return (await response.json()) as CustomerResponse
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

describe('cadastro de clientes', () => {
  it('cria com todos os campos e devolve 201', async () => {
    const created = await create()

    expect(created).toEqual({
      ...full,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/i),
      createdAt: expect.stringMatching(INSTANT),
    })
  })

  it.each([
    ['ausentes', { name: 'Só o nome' }],
    ['nulos', { name: 'Só o nome', email: null, phone: null, address: null }],
  ])('omite da resposta os campos opcionais %s', async (_case, body) => {
    const created = await create(body)

    expect(Object.keys(created).sort()).toEqual(['createdAt', 'id', 'name'])
  })

  it('devolve o cliente gravado na consulta por id e na lista', async () => {
    const created = await create()

    const found = await api.get(`${URL}/${created.id}`)
    expect(found.status).toBe(200)
    expect(await found.json()).toEqual(created)

    const list = await api.get(URL)
    expect(list.status).toBe(200)
    expect(await list.json()).toContainEqual(created)
  })

  it.skipIf(differs('ordenação alfabética'))('lista na ordem alfabética do português', async () => {
    const ids: string[] = []
    for (const name of ['Carla', 'bruno', 'Álvaro']) ids.push((await create({ name })).id)

    const response = await api.get(URL)
    expect(response.status).toBe(200)
    const list = (await response.json()) as CustomerResponse[]

    expect(list.filter((c) => ids.includes(c.id)).map((c) => c.name)).toEqual(['Álvaro', 'bruno', 'Carla'])
  })

  it('no PUT preenche updatedAt, mantém createdAt e anula o opcional ausente', async () => {
    const created = await create()

    const response = await api.put(`${URL}/${created.id}`, { name: 'Maria Lima', phone: null })

    expect(response.status).toBe(200)
    const updated = await response.json()
    expect(updated).toEqual({
      id: created.id,
      name: 'Maria Lima',
      createdAt: created.createdAt,
      updatedAt: expect.stringMatching(INSTANT),
    })
    expect(await json(await api.get(`${URL}/${created.id}`))).toEqual(updated)
  })

  it('exclui com 204 sem corpo', async () => {
    const created = await create()

    const response = await api.delete(`${URL}/${created.id}`)

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect((await api.get(`${URL}/${created.id}`)).status).toBe(404)
  })
})

describe('validação do cliente', () => {
  const email = (length: number) => `${'a'.repeat(length - '@exemplo.com'.length)}@exemplo.com`

  it('aceita os textos no limite', async () => {
    const body = { name: 'n'.repeat(150), email: email(150), phone: '1'.repeat(40), address: 'r'.repeat(300) }

    expect(await create(body)).toMatchObject(body)
  })

  const invalid: [string, string, object][] = [
    ['nome ausente', 'name', { name: undefined }],
    ['nome vazio', 'name', { name: '' }],
    ['nome só com espaços', 'name', { name: '   ' }],
    ['nome acima de 150', 'name', { name: 'n'.repeat(151) }],
    ['e-mail inválido', 'email', { email: 'maria.exemplo.com' }],
    ['e-mail acima de 150', 'email', { email: email(151) }],
    ['telefone acima de 40', 'phone', { phone: '1'.repeat(41) }],
    ['endereço acima de 300', 'address', { address: 'r'.repeat(301) }],
  ]

  it.each(invalid)('recusa %s no POST', async (_case, field, change) => {
    await expectFieldError(await api.post(URL, { ...full, ...change }), field)
  })

  it.each(invalid)('recusa %s no PUT e não altera o cliente', async (_case, field, change) => {
    const created = await create()

    await expectFieldError(await api.put(`${URL}/${created.id}`, { ...full, ...change }), field)
    expect(await json(await api.get(`${URL}/${created.id}`))).toEqual(created)
  })
})

describe('cliente que não existe', () => {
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

describe.skipIf(external)('exclusão de cliente com vínculo', () => {
  const createdAt = '2026-02-01T12:00:00.000Z'

  function insertOrder(customerId: string) {
    const id = randomUUID()
    api.db!.insert(orders).values({ id, code: 'PED-1', customerId, status: 0, totalAmountCents: 0, createdAt }).run()
    return id
  }

  async function expectRefused(id: string) {
    const response = await api.delete(`${URL}/${id}`)

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual(IN_USE)
    expect(api.db!.select().from(customers).where(eq(customers.id, id)).all()).toHaveLength(1)
  }

  it('recusa com 409 o cliente com pedido', async () => {
    const { id } = await create()
    insertOrder(id)

    await expectRefused(id)
  })

  it('recusa com 409 o cliente que só tem ordem de serviço', async () => {
    const { id } = await create()
    const orderId = insertOrder((await create()).id)
    api.db!
      .insert(serviceOrders)
      .values({ id: randomUUID(), orderId, customerId: id, scheduledDate: '2026-02-01', status: 0, createdAt })
      .run()

    await expectRefused(id)
  })
})

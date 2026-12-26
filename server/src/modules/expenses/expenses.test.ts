import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { expenses } from '../../db/schema.ts'
import { byDifference, createTestClient, differs, external } from '../../test/client.ts'

const api = createTestClient()
afterAll(() => api.close())

const URL = '/api/expenses'
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const NOT_FOUND = { message: 'Despesa não encontrada.' }

const valid = { description: 'Compra MDF', amount: 1200, category: 0, expenseDate: '2026-02-10' }

interface Expense {
  id: string
  description: string
  amount: number
  category: number
  expenseDate: string
  notes?: string
  createdAt: string
  updatedAt?: string
}

const json = (response: Response): Promise<unknown> => response.json().catch(() => null)

async function create(change: object = {}) {
  const response = await api.post(URL, { ...valid, ...change })
  expect(response.status).toBe(201)
  return (await response.json()) as Expense
}

/** O banco pode ter outras despesas: ficam só as criadas pelo teste, na ordem da resposta. */
async function list(query: string, own: Expense[]) {
  const response = await api.get(`${URL}${query}`)
  expect(response.status).toBe(200)
  const ids = own.map((e) => e.id)
  return ((await response.json()) as Expense[]).filter((e) => ids.includes(e.id)).map((e) => e.id)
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

describe('cadastro de despesas', () => {
  it('cria e devolve 201 sem os campos nulos', async () => {
    const created = await create({ notes: null })

    expect(created).toEqual({
      ...valid,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/i),
      createdAt: expect.stringMatching(INSTANT),
    })
    expect(await json(await api.get(`${URL}/${created.id}`))).toEqual(created)
  })

  it('devolve o valor em reais', async () => {
    const created = await create({ amount: 1234.56 })

    expect(created.amount).toBe(1234.56)
    expect(await json(await api.get(`${URL}/${created.id}`))).toMatchObject({ amount: 1234.56 })
  })

  it.skipIf(external)('guarda o valor em centavos', async () => {
    const { id } = await create({ amount: 1234.56 })

    const [row] = api.db!.select().from(expenses).where(eq(expenses.id, id)).all()
    expect(row?.amountCents).toBe(123456)
  })

  it.each([0, 1, 2, 3, 99])('aceita a categoria %i', async (category) => {
    expect((await create({ category })).category).toBe(category)
  })

  it.skipIf(differs('formato das datas')).each(['2026-02-01T00:00:00.000Z', '2026-02-01'])('devolve a data %s como 2026-02-01', async (expenseDate) => {
    const created = await create({ expenseDate })

    expect(created.expenseDate).toBe('2026-02-01')
    expect(await json(await api.get(`${URL}/${created.id}`))).toMatchObject({ expenseDate: '2026-02-01' })
  })

  it('no PUT grava os campos, preenche updatedAt, mantém createdAt e anula o opcional ausente', async () => {
    const created = await create({ notes: 'Nota inicial' })
    const change = { description: 'Frete', amount: 900.1, category: 2, expenseDate: '2026-02-13T00:00:00.000Z' }

    const response = await api.put(`${URL}/${created.id}`, change)

    expect(response.status).toBe(200)
    const updated = await response.json()
    expect(updated).toEqual({
      ...change,
      expenseDate: '2026-02-13',
      id: created.id,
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

describe('validação da despesa', () => {
  it('aceita os limites', async () => {
    const limits = { description: 'd'.repeat(200), notes: 'n'.repeat(500), amount: 0.01 }

    expect(await create(limits)).toMatchObject(limits)
  })

  const invalid: [string, string, object][] = [
    ['descrição ausente', 'description', { description: undefined }],
    ['descrição só com espaços', 'description', { description: '   ' }],
    ['descrição acima de 200', 'description', { description: 'd'.repeat(201) }],
    ['valor ausente', 'amount', { amount: undefined }],
    ['valor zero', 'amount', { amount: 0 }],
    ['valor negativo', 'amount', { amount: -5 }],
    ['valor com 3 casas', 'amount', { amount: 10.999 }],
    ['valor em texto', 'amount', { amount: '10' }],
    ['valor acima do limite', 'amount', { amount: 1000000000000 }],
    ['categoria ausente', 'category', { category: undefined }],
    ['categoria fora da lista', 'category', { category: 7 }],
    ['data ausente', 'expenseDate', { expenseDate: undefined }],
    ['data inexistente', 'expenseDate', { expenseDate: '2026-02-30' }],
    ['data em outro formato', 'expenseDate', { expenseDate: '01/02/2026' }],
    ['observação acima de 500', 'notes', { notes: 'n'.repeat(501) }],
  ]

  /** Casos em que o status do .NET é outro, com o motivo. Os demais são comparados com ele. */
  const reasons: Parameters<typeof byDifference>[1] = {
    'valor zero': 'despesa zero ou negativa',
    'valor negativo': 'despesa zero ou negativa',
    'valor com 3 casas': 'dinheiro com 3 casas',
    'categoria fora da lista': 'enum fora da lista',
    'valor ausente': 'campo ausente ou número em texto',
    'valor em texto': 'campo ausente ou número em texto',
    'categoria ausente': 'campo ausente ou número em texto',
    'data ausente': 'campo ausente ou número em texto',
    'valor acima do limite': 'valor acima do limite',
  }

  for (const [reason, cases] of byDifference(invalid, reasons)) {
    it.skipIf(differs(reason)).each(cases)('recusa %s no POST', async (_case, field, change) => {
      await expectFieldError(await api.post(URL, { ...valid, ...change }), field)
    })

    it.skipIf(differs(reason)).each(cases)('recusa %s no PUT e não altera a despesa', async (_case, field, change) => {
      const created = await create()

      await expectFieldError(await api.put(`${URL}/${created.id}`, { ...valid, ...change }), field)
      expect(await json(await api.get(`${URL}/${created.id}`))).toEqual(created)
    })
  }
})

describe('despesa que não existe', () => {
  it.each([
    ['inexistente', randomUUID()],
    ['que não é UUID', 'abc'],
  ])('devolve 404 para id %s em GET, PUT e DELETE', async (_case, id) => {
    const responses = [await api.get(`${URL}/${id}`), await api.put(`${URL}/${id}`, valid), await api.delete(`${URL}/${id}`)]

    for (const response of responses) {
      expect(response.status).toBe(404)
      if (!external) expect(await json(response)).toEqual(NOT_FOUND)
    }
  })
})

describe('filtros e ordem', () => {
  let january: Expense, firstOfFebruary: Expense, endOfFebruary: Expense, march: Expense
  let all: Expense[]

  beforeAll(async () => {
    // fora de ordem, para a lista não sair certa por acaso
    endOfFebruary = await create({ expenseDate: '2025-02-28', category: 99 })
    january = await create({ expenseDate: '2025-01-31', category: 99 })
    march = await create({ expenseDate: '2025-03-01', category: 0 })
    firstOfFebruary = await create({ expenseDate: '2025-02-01', category: 0 })
    all = [january, firstOfFebruary, endOfFebruary, march]
  })

  const ids = (...items: Expense[]) => items.map((e) => e.id)

  it('lista da data mais nova para a mais antiga', async () => {
    expect(await list('', all)).toEqual(ids(march, endOfFebruary, firstOfFebruary, january))
  })

  it.skipIf(differs('despesas da mesma data sem ordem'))('no empate de data, lista a criada por último primeiro', async () => {
    const older = await create({ expenseDate: '2025-06-15' })
    await sleep(10)
    const newer = await create({ expenseDate: '2025-06-15' })

    expect(await list('', [older, newer])).toEqual(ids(newer, older))
  })

  it.each([
    'startDate=2025-02-01T00:00:00.000Z&endDate=2025-02-28T23:59:59.999Z',
    'startDate=2025-02-01&endDate=2025-02-28',
  ])('inclui as duas pontas do período: %s', async (query) => {
    expect(await list(`?${query}`, all)).toEqual(ids(endOfFebruary, firstOfFebruary))
  })

  it('aceita só o início ou só o fim do período', async () => {
    expect(await list('?startDate=2025-02-28', all)).toEqual(ids(march, endOfFebruary))
    expect(await list('?endDate=2025-02-01', all)).toEqual(ids(firstOfFebruary, january))
  })

  it.each(['99', 'Other'])('filtra a categoria por ?category=%s', async (category) => {
    expect(await list(`?category=${category}`, all)).toEqual(ids(endOfFebruary, january))
  })

  it.each(['0', 'Materials'])('filtra a categoria por ?category=%s', async (category) => {
    expect(await list(`?category=${category}`, all)).toEqual(ids(march, firstOfFebruary))
  })

  it('combina período e categoria', async () => {
    expect(await list('?startDate=2025-02-01&endDate=2025-02-28&category=0', all)).toEqual(ids(firstOfFebruary))
  })

  it.each([
    ['category', '7'],
    ['category', 'Outros'],
    ['startDate', '2025-02-30'],
    ['endDate', '28/02/2025'],
  ])('recusa o filtro %s=%s', async (field, value) => {
    await expectFieldError(await api.get(`${URL}?${field}=${value}`), field)
  })
})

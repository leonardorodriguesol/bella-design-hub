import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { orderItems, orders, serviceOrders } from '../../db/schema.ts'
import { byDifference, createTestClient, differs, external } from '../../test/client.ts'

const api = createTestClient()
afterAll(() => api.close())

const URL = '/api/orders'
const UUID = /^[0-9a-f-]{36}$/i
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const AUTO_CODE = /^PED-\d{14}(-\d+)?$/
const NOT_FOUND = { message: 'Pedido não encontrado.' }
const NO_CUSTOMER = { message: 'Cliente não encontrado.' }
const NO_PRODUCT = { message: 'Um ou mais produtos informados não foram encontrados.' }
const OVER_LIMIT = { message: 'Valor total do pedido acima do limite permitido.' }
const IN_USE = { message: 'Não é possível excluir o pedido porque ele possui ordens de serviço.' }

interface Item {
  id: string
  orderId: string
  productId?: string
  description: string
  quantity: number
  unitPrice: number
  total: number
}

interface Order {
  id: string
  code: string
  customerId: string
  status: number
  totalAmount: number
  createdAt: string
  updatedAt?: string
  deliveryDate?: string
  items: Item[]
}

const item = { description: 'Painel', quantity: 1, unitPrice: 1000 }
let customerId: string
let productId: string

async function createCustomer() {
  const response = await api.post('/api/customers', { name: 'Cliente do pedido' })
  expect(response.status).toBe(201)
  return ((await response.json()) as { id: string }).id
}

beforeAll(async () => {
  customerId = await createCustomer()
  const response = await api.post('/api/products', {
    name: 'Armário',
    defaultSalePrice: 100,
    parts: [{ name: 'Tampo', quantity: 1 }],
  })
  expect(response.status).toBe(201)
  productId = ((await response.json()) as { id: string }).id
})

const json = (response: Response): Promise<unknown> => response.json().catch(() => null)

const body = (change: object = {}) => ({ customerId, items: [item], ...change })

async function create(change: object = {}) {
  const response = await api.post(URL, body(change))
  expect(response.status).toBe(201)
  return (await response.json()) as Order
}

async function find(id: string) {
  const response = await api.get(`${URL}/${id}`)
  expect(response.status).toBe(200)
  return (await response.json()) as Order
}

/** O corpo que o frontend envia na edição. */
const edit = (order: Order, change: object = {}) => ({
  customerId: order.customerId,
  code: order.code,
  status: order.status,
  deliveryDate: order.deliveryDate,
  items: [item],
  ...change,
})

async function update(order: Order, change: object = {}) {
  const response = await api.put(`${URL}/${order.id}`, edit(order, change))
  expect(response.status).toBe(200)
  return (await response.json()) as Order
}

async function list(query: string) {
  const response = await api.get(`${URL}${query}`)
  expect(response.status).toBe(200)
  return (await response.json()) as Order[]
}

async function expectFieldError(response: Response, field: string) {
  expect(response.status).toBe(400)
  // o corpo do 404 e do 400 é diferença listada: contra o .NET, vale só o status
  if (external) return
  const result = (await response.json()) as { title: string; status: number; errors: Record<string, string[]> }
  expect(result).toMatchObject({ title: 'Dados inválidos.', status: 400 })
  expect(Object.keys(result.errors)).toEqual([field])
  expect(result.errors[field]?.[0]).toBeTruthy()
  expect(result.errors[field]?.[0]).not.toMatch(/invalid|expected|required|too (small|big)/i)
}

/** Faz o banco falhar ao gravar um item com a descrição "Falha". */
async function withFailingItem(action: () => Promise<void>) {
  api.db!.run(
    sql.raw(`create trigger fail_item before insert on order_items
      when new.description = 'Falha' begin select raise(abort, 'falha provocada'); end`),
  )
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await action()
  } finally {
    log.mockRestore()
    api.db!.run(sql.raw('drop trigger fail_item'))
  }
}

/** O .NET devolve os itens sem ordem definida: só contra ele, compara ordenado pela descrição. */
const anyOrder = (order: Order) =>
  external ? { ...order, items: [...order.items].sort((a, b) => a.description.localeCompare(b.description)) } : order

describe('cadastro de pedidos', () => {
  it('cria com todos os campos, status 0, total e total de cada item', async () => {
    const created = await create({
      code: 'ABC-1',
      deliveryDate: '2026-03-10',
      items: [
        { productId, description: 'Armário', quantity: 2, unitPrice: 1000 },
        { description: 'Montagem', quantity: 1, unitPrice: 1000 },
      ],
    })

    expect(anyOrder(created)).toEqual({
      id: expect.stringMatching(UUID),
      code: 'ABC-1',
      customerId,
      status: 0,
      totalAmount: 3000,
      createdAt: expect.stringMatching(INSTANT),
      deliveryDate: '2026-03-10',
      items: [
        {
          id: expect.stringMatching(UUID),
          orderId: created.id,
          productId,
          description: 'Armário',
          quantity: 2,
          unitPrice: 1000,
          total: 2000,
        },
        {
          id: expect.stringMatching(UUID),
          orderId: created.id,
          description: 'Montagem',
          quantity: 1,
          unitPrice: 1000,
          total: 1000,
        },
      ],
    })
    expect(anyOrder(await find(created.id))).toEqual(anyOrder(created))
    const listed = (await list(`?customerId=${customerId}`)).find((o) => o.id === created.id)
    expect(anyOrder(listed!)).toEqual(anyOrder(created))
  })

  it('omite os campos nulos', async () => {
    const created = await create({ code: null, deliveryDate: null, items: [{ ...item, productId: null }] })

    expect(Object.keys(created).sort()).toEqual(['code', 'createdAt', 'customerId', 'id', 'items', 'status', 'totalAmount'])
    expect(Object.keys(created.items[0]!).sort()).toEqual(['description', 'id', 'orderId', 'quantity', 'total', 'unitPrice'])
  })

  it.skipIf(differs('itens do pedido sem ordem'))('mantém os itens na ordem enviada', async () => {
    const names = ['Zinco', 'Aço', 'Mármore', 'Cola', 'Vidro', 'Borda']
    const created = await create({ items: names.map((description) => ({ ...item, description })) })

    expect(created.items.map((i) => i.description)).toEqual(names)
    expect((await find(created.id)).items.map((i) => i.description)).toEqual(names)
    const updated = await update(created, { items: [...names].reverse().map((description) => ({ ...item, description })) })
    expect(updated.items.map((i) => i.description)).toEqual([...names].reverse())
    expect((await find(created.id)).items).toEqual(updated.items)
  })

  it('calcula em centavos, sem erro de arredondamento', async () => {
    const created = await create({ items: [{ ...item, quantity: 3, unitPrice: 0.1 }] })

    expect(created.totalAmount).toBe(0.3)
    expect(created.items[0]?.total).toBe(0.3)
    const summed = await create({
      items: [
        { ...item, unitPrice: 0.1 },
        { ...item, unitPrice: 0.2 },
      ],
    })
    expect(summed.totalAmount).toBe(0.3)
  })

  it('ignora os totais enviados no POST e no PUT', async () => {
    const fake = { totalAmount: 1, items: [{ ...item, quantity: 2, total: 1 }] }

    const created = await create(fake)
    const updated = await update(created, fake)

    for (const order of [created, updated, await find(created.id)]) {
      expect(order.totalAmount).toBe(2000)
      expect(order.items[0]?.total).toBe(2000)
    }
  })

  it.skipIf(differs('formato das datas'))('aceita preço zero, o mesmo produto em dois itens e a data em ISO', async () => {
    const line = { ...item, productId, unitPrice: 0 }

    const created = await create({ items: [line, line], deliveryDate: '2026-03-10T00:00:00.000Z' })

    expect(created).toMatchObject({ totalAmount: 0, deliveryDate: '2026-03-10' })
    expect(created.items.map((i) => i.productId)).toEqual([productId, productId])
  })

  it.skipIf(external)('guarda os valores em centavos', async () => {
    const created = await create({ items: [{ ...item, quantity: 2, unitPrice: 1234.56 }] })

    const [order] = api.db!.select().from(orders).where(eq(orders.id, created.id)).all()
    const [row] = api.db!.select().from(orderItems).where(eq(orderItems.orderId, created.id)).all()
    expect(order?.totalAmountCents).toBe(246912)
    expect(row?.unitPriceCents).toBe(123456)
  })
})

describe('código do pedido', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['ausente', undefined],
    ['nulo', null],
    ['vazio', ''],
    ['só com espaços', '   '],
  ])('é gerado quando vem %s', async (_case, code) => {
    expect((await create({ code })).code).toMatch(AUTO_CODE)
  })

  it.skipIf(differs('código repetido no mesmo segundo'))('não se repete em pedidos sem código no mesmo segundo', async () => {
    const codes = [(await create()).code, (await create()).code, (await create()).code]

    expect(new Set(codes).size).toBe(3)
    for (const code of codes) {
      expect(code).toMatch(AUTO_CODE)
      expect(code.length).toBeLessThanOrEqual(30)
    }
  })

  it.skipIf(external)('usa a hora em UTC e acrescenta -2, -3 na colisão', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2031-04-05T23:07:09.500Z') })

    const codes = [(await create()).code, (await create()).code, (await create()).code]

    expect(codes).toEqual(['PED-20310405230709', 'PED-20310405230709-2', 'PED-20310405230709-3'])
  })

  it.skipIf(external)('não colide com um código igual ao automático digitado antes', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2032-01-02T03:04:05.000Z') })
    await create({ code: 'PED-20320102030405' })

    expect((await create()).code).toBe('PED-20320102030405-2')
  })

  it('aceita código digitado igual ao de outro pedido, no POST e no PUT', async () => {
    await create({ code: 'REPETIDO' })
    expect((await create({ code: 'REPETIDO' })).code).toBe('REPETIDO')

    expect((await update(await create(), { code: 'REPETIDO' })).code).toBe('REPETIDO')
  })

  it.each([
    ['ausente', undefined],
    ['nulo', null],
    ['vazio', ''],
    ['só com espaços', '   '],
  ])('mantém o atual no PUT quando vem %s', async (_case, code) => {
    const created = await create({ code: 'MANTIDO' })

    expect((await update(created, { code })).code).toBe('MANTIDO')
    expect((await find(created.id)).code).toBe('MANTIDO')
  })
})

describe('alteração do pedido', () => {
  it('troca os itens, recalcula o total, preenche updatedAt e mantém createdAt', async () => {
    const created = await create({ items: [item, { ...item, description: 'Antigo' }] })

    const updated = await update(created, {
      code: 'NOVO',
      deliveryDate: '2026-04-01',
      items: [{ productId, description: 'Novo item', quantity: 3, unitPrice: 50 }],
    })

    expect(updated).toEqual({
      id: created.id,
      code: 'NOVO',
      customerId,
      status: 0,
      totalAmount: 150,
      createdAt: created.createdAt,
      updatedAt: expect.stringMatching(INSTANT),
      deliveryDate: '2026-04-01',
      items: [
        {
          id: expect.stringMatching(UUID),
          orderId: created.id,
          productId,
          description: 'Novo item',
          quantity: 3,
          unitPrice: 50,
          total: 150,
        },
      ],
    })
    expect(await find(created.id)).toEqual(updated)
  })

  it.skipIf(external)('apaga do banco os itens antigos', async () => {
    const created = await create({ items: [item, item] })

    const updated = await update(created)

    const rows = api.db!.select().from(orderItems).where(eq(orderItems.orderId, created.id)).all()
    expect(rows.map((r) => r.id)).toEqual(updated.items.map((i) => i.id))
  })

  it('limpa a data de entrega ausente', async () => {
    const created = await create({ deliveryDate: '2026-03-10' })

    const updated = await update(created, { deliveryDate: undefined })

    expect(updated).not.toHaveProperty('deliveryDate')
    expect(await find(created.id)).not.toHaveProperty('deliveryDate')
  })

  it('aceita qualquer status, inclusive voltar de 3 para 0', async () => {
    const order = await create()

    for (const status of [1, 2, 3, 0, 4, 0]) {
      expect((await update(order, { status })).status).toBe(status)
      expect((await find(order.id)).status).toBe(status)
    }
  })

  it.each([
    ['de outro cliente', createCustomer],
    ['inexistente', async () => randomUUID()],
  ])('ignora um customerId %s', async (_case, other) => {
    const created = await create()

    expect((await update(created, { customerId: await other() })).customerId).toBe(customerId)
    expect((await find(created.id)).customerId).toBe(customerId)
  })
})

describe('referências do pedido', () => {
  it('recusa cliente inexistente', async () => {
    const response = await api.post(URL, body({ customerId: randomUUID() }))

    expect(response.status).toBe(400)
    if (!external) expect(await json(response)).toEqual(NO_CUSTOMER)
  })

  it('recusa produto inexistente no POST e não grava nada', async () => {
    const customer = await createCustomer()
    const items = [{ ...item, productId }, { ...item, productId: randomUUID() }]

    const response = await api.post(URL, { customerId: customer, items })

    expect(response.status).toBe(400)
    if (!external) expect(await json(response)).toEqual(NO_PRODUCT)
    expect(await list(`?customerId=${customer}`)).toEqual([])
  })

  it('recusa produto inexistente no PUT e não altera o pedido', async () => {
    const created = await create()
    const items = [{ ...item, productId }, { ...item, productId: randomUUID() }]

    const response = await api.put(`${URL}/${created.id}`, edit(created, { code: 'NAO', items }))

    expect(response.status).toBe(400)
    if (!external) expect(await json(response)).toEqual(NO_PRODUCT)
    expect(await find(created.id)).toEqual(created)
  })
})

describe('validação do pedido', () => {
  it('aceita os limites', async () => {
    const limits = { description: 'd'.repeat(250), quantity: 2147483647, unitPrice: 0 }

    const created = await create({ code: 'c'.repeat(30), items: [limits] })

    expect(created).toMatchObject({ code: 'c'.repeat(30), items: [limits] })
    expect((await create({ items: [{ ...item, unitPrice: 999999999 }] })).totalAmount).toBe(999999999)
  })

  const withItem = (change: object) => ({ items: [{ ...item, ...change }] })
  const invalid: [string, string, object][] = [
    ['código acima de 30', 'code', { code: 'c'.repeat(31) }],
    ['data inexistente', 'deliveryDate', { deliveryDate: '2026-02-30' }],
    ['data em outro formato', 'deliveryDate', { deliveryDate: '10/03/2026' }],
    ['itens ausentes', 'items', { items: undefined }],
    ['lista de itens vazia', 'items', { items: [] }],
    ['item sem descrição', 'items.0.description', withItem({ description: undefined })],
    ['descrição só com espaços', 'items.0.description', withItem({ description: '  ' })],
    ['descrição acima de 250', 'items.0.description', withItem({ description: 'd'.repeat(251) })],
    ['quantidade ausente', 'items.0.quantity', withItem({ quantity: undefined })],
    ['quantidade zero', 'items.0.quantity', withItem({ quantity: 0 })],
    ['quantidade fracionada', 'items.0.quantity', withItem({ quantity: 1.5 })],
    ['quantidade acima do limite', 'items.0.quantity', withItem({ quantity: 2147483648 })],
    ['preço ausente', 'items.0.unitPrice', withItem({ unitPrice: undefined })],
    ['preço negativo', 'items.0.unitPrice', withItem({ unitPrice: -0.01 })],
    ['preço com 3 casas', 'items.0.unitPrice', withItem({ unitPrice: 10.999 })],
    ['preço em texto', 'items.0.unitPrice', withItem({ unitPrice: '10' })],
    ['preço acima do limite', 'items.0.unitPrice', withItem({ unitPrice: 999999999.01 })],
  ]

  /** Casos em que o status do .NET é outro, com o motivo. Os demais são comparados com ele. */
  const reasons: Parameters<typeof byDifference>[1] = {
    'preço com 3 casas': 'dinheiro com 3 casas',
    'preço ausente': 'campo ausente ou número em texto',
    'preço em texto': 'campo ausente ou número em texto',
  }

  for (const [reason, cases] of byDifference(invalid, reasons)) {
    it.skipIf(differs(reason)).each(cases)('recusa %s no POST', async (_case, field, change) => {
      await expectFieldError(await api.post(URL, body(change)), field)
    })

    it.skipIf(differs(reason)).each(cases)('recusa %s no PUT e não altera o pedido', async (_case, field, change) => {
      const created = await create()

      await expectFieldError(await api.put(`${URL}/${created.id}`, edit(created, change)), field)
      expect(await find(created.id)).toEqual(created)
    })
  }

  it('exige o cliente no POST', async () => {
    await expectFieldError(await api.post(URL, { items: [item] }), 'customerId')
  })

  it.skipIf(differs('enum fora da lista'))('recusa status fora da lista no PUT', async () => {
    const created = await create()

    await expectFieldError(await api.put(`${URL}/${created.id}`, edit(created, { status: 5 })), 'status')
    expect(await find(created.id)).toEqual(created)
  })

  it.each([
    ['ausentes', undefined],
    ['vazios', []],
  ])('explica que falta item quando os itens estão %s', async (_case, items) => {
    const response = await api.post(URL, body({ items }))

    expect(response.status).toBe(400)
    if (external) return
    const result = (await response.json()) as { errors: Record<string, string[]> }
    expect(result.errors.items?.[0]).toBe('O pedido deve ter ao menos um item.')
  })
})

describe('limite do total', () => {
  // 999999999 x 1000 + 999,99 = 999.999.999.999,99, o maior total aceito
  const atLimit = [
    { ...item, quantity: 1000, unitPrice: 999999999 },
    { ...item, unitPrice: 999.99 },
  ]
  const over: [string, object[]][] = [
    ['um centavo acima na soma', [atLimit[0]!, { ...item, unitPrice: 1000 }]],
    ['em um só item', [{ ...item, quantity: 1001, unitPrice: 999999999 }]],
    ['além do inteiro seguro', [{ ...item, quantity: 2147483647, unitPrice: 999999999 }]],
  ]

  it('aceita o total exatamente no limite', async () => {
    expect((await create({ items: atLimit })).totalAmount).toBe(999999999999.99)
  })

  it.skipIf(differs('valor acima do limite')).each(over)('recusa no POST o total %s e não grava nada', async (_case, items) => {
    const customer = await createCustomer()

    const response = await api.post(URL, { customerId: customer, items })

    expect(response.status).toBe(400)
    expect(await json(response)).toEqual(OVER_LIMIT)
    expect(await list(`?customerId=${customer}`)).toEqual([])
  })

  it.skipIf(differs('valor acima do limite')).each(over)('recusa no PUT o total %s e não altera o pedido', async (_case, items) => {
    const created = await create()

    const response = await api.put(`${URL}/${created.id}`, edit(created, { items }))

    expect(response.status).toBe(400)
    expect(await json(response)).toEqual(OVER_LIMIT)
    expect(await find(created.id)).toEqual(created)
  })
})

describe.skipIf(external)('gravação em transação', () => {
  const items = [item, { ...item, description: 'Falha' }]

  it('não deixa pedido pela metade quando o POST falha no meio', async () => {
    const customer = await createCustomer()

    await withFailingItem(async () => {
      expect((await api.post(URL, { customerId: customer, items })).status).toBe(500)
    })

    expect(api.db!.select().from(orders).where(eq(orders.customerId, customer)).all()).toEqual([])
  })

  it('mantém o pedido e os itens antigos quando o PUT falha no meio', async () => {
    const created = await create()

    await withFailingItem(async () => {
      expect((await api.put(`${URL}/${created.id}`, edit(created, { code: 'NAO', items }))).status).toBe(500)
    })

    expect(await find(created.id)).toEqual(created)
  })
})

describe('exclusão e pedido inexistente', () => {
  it('exclui com 204 sem corpo', async () => {
    const created = await create()

    const response = await api.delete(`${URL}/${created.id}`)

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect((await api.get(`${URL}/${created.id}`)).status).toBe(404)
  })

  it.skipIf(external)('recusa com 409 o pedido com OS e mantém pedido e itens', async () => {
    const created = await create()
    api.db!
      .insert(serviceOrders)
      .values({
        id: randomUUID(),
        orderId: created.id,
        customerId,
        scheduledDate: '2026-02-10',
        status: 0,
        createdAt: '2026-02-01T12:00:00.000Z',
      })
      .run()

    const response = await api.delete(`${URL}/${created.id}`)

    expect(response.status).toBe(409)
    expect(await json(response)).toEqual(IN_USE)
    expect(await find(created.id)).toEqual(created)
  })

  it.each([
    ['inexistente', randomUUID()],
    ['que não é UUID', 'abc'],
  ])('devolve 404 para id %s em GET, PUT e DELETE', async (_case, id) => {
    const change = { code: 'X', status: 0, items: [item] }
    const responses = [await api.get(`${URL}/${id}`), await api.put(`${URL}/${id}`, change), await api.delete(`${URL}/${id}`)]

    for (const response of responses) {
      expect(response.status).toBe(404)
      if (!external) expect(await json(response)).toEqual(NOT_FOUND)
    }
  })
})

describe('filtros e ordem', () => {
  let customer: string
  let oldest: Order, middle: Order, newest: Order

  const pause = () => new Promise((resolve) => setTimeout(resolve, 5))
  const ids = (list: Order[]) => list.map((o) => o.id)

  beforeAll(async () => {
    customer = await createCustomer()
    oldest = await create({ customerId: customer })
    await pause()
    middle = await create({ customerId: customer })
    await pause()
    newest = await create({ customerId: customer })
    // alterar não muda a ordem, que é por createdAt
    oldest = await update(oldest, { status: 3 })
  })

  const filtered = async (query: string) => ids(await list(`?customerId=${customer}${query}`))

  it('lista do mais novo para o mais antigo, com os itens', async () => {
    expect(await list(`?customerId=${customer}`)).toEqual([newest, middle, oldest])
  })

  it.each(['Delivered', '3'])('filtra por status=%s', async (status) => {
    expect(await filtered(`&status=${status}`)).toEqual([oldest.id])
  })

  it('filtra por status=Pending, como o frontend envia', async () => {
    expect(await filtered('&status=Pending')).toEqual([newest.id, middle.id])
  })

  it('inclui as duas pontas de createdFrom e createdTo', async () => {
    expect(await filtered(`&createdFrom=${middle.createdAt}`)).toEqual([newest.id, middle.id])
    expect(await filtered(`&createdTo=${middle.createdAt}`)).toEqual([middle.id, oldest.id])
    expect(await filtered(`&createdFrom=${middle.createdAt}&createdTo=${middle.createdAt}`)).toEqual([middle.id])
  })

  it.each([
    ['status', '7'],
    ['status', 'Feito'],
    ['createdFrom', 'abc'],
    ['createdTo', '2026-02-30T00:00:00.000Z'],
  ])('recusa o filtro %s=%s', async (field, value) => {
    await expectFieldError(await api.get(`${URL}?${field}=${value}`), field)
  })
})

describe('decisões sobre o contrato', () => {
  it.skipIf(differs('PUT de pedido sem status'))('exige o status no PUT e não altera o pedido', async () => {
    const created = await update(await create(), { status: 3 })

    await expectFieldError(await api.put(`${URL}/${created.id}`, edit(created, { status: undefined })), 'status')
    expect(await find(created.id)).toEqual(created)
  })

  it.skipIf(differs('createdFrom e createdTo só com a data')).each(['createdFrom', 'createdTo'])('recusa só a data em %s', async (field) => {
    await expectFieldError(await api.get(`${URL}?${field}=2026-02-01`), field)
  })

  it.skipIf(differs('id que não é UUID'))('devolve lista vazia para customerId que não é UUID', async () => {
    await create()

    expect(await list('?customerId=abc')).toEqual([])
  })
})

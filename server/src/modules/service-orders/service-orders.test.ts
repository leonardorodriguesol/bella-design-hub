import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { serviceOrderItems, serviceOrders } from '../../db/schema.ts'
import { byDifference, createTestClient, differs, external } from '../../test/client.ts'

const api = createTestClient()
afterAll(() => api.close())

const URL = '/api/serviceOrders'
const UUID = /^[0-9a-f-]{36}$/i
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const NOT_FOUND = { message: 'Ordem de serviço não encontrada.' }
const NO_ORDER = { message: 'Pedido não encontrado.' }
const WRONG_CUSTOMER = { message: 'O cliente informado não corresponde ao pedido.' }
const WRONG_ITEMS = { message: 'Um ou mais itens informados não pertencem ao pedido.' }

interface OrderItem {
  id: string
  productId?: string
  description: string
  quantity: number
  unitPrice: number
}

interface Order {
  id: string
  customerId: string
  status: number
  items: OrderItem[]
}

interface Item {
  id: string
  serviceOrderId: string
  orderItemId?: string
  description: string
  quantity: number
  unitPrice: number
  isExtra: boolean
}

interface ServiceOrder {
  id: string
  orderId: string
  customerId: string
  scheduledDate: string
  status: number
  responsible?: string
  notes?: string
  createdAt: string
  updatedAt?: string
  order: Order
  customer: { id: string; name: string }
  items: Item[]
}

const extra = { description: 'Instalação', quantity: 1, unitPrice: 150 }
let customerId: string
let productId: string

async function createCustomer() {
  const response = await api.post('/api/customers', { name: 'Cliente da OS', phone: '11 99999-0000' })
  expect(response.status).toBe(201)
  return ((await response.json()) as { id: string }).id
}

const orderLines = () => [
  { productId, description: 'Armário', quantity: 2, unitPrice: 1000 },
  { description: 'Montagem', quantity: 1, unitPrice: 200.5 },
]

async function createOrder(customer = customerId) {
  const response = await api.post('/api/orders', { customerId: customer, items: orderLines() })
  expect(response.status).toBe(201)
  return (await response.json()) as Order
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

const body = (order: Order, change: object = {}) => ({
  orderId: order.id,
  customerId: order.customerId,
  scheduledDate: '2026-03-10',
  ...change,
})

async function create(order: Order, change: object = {}) {
  const response = await api.post(URL, body(order, change))
  expect(response.status).toBe(201)
  return (await response.json()) as ServiceOrder
}

async function update(id: string, order: Order, change: object = {}) {
  const response = await api.put(`${URL}/${id}`, body(order, change))
  expect(response.status).toBe(200)
  return (await response.json()) as ServiceOrder
}

async function patch(id: string, status: number) {
  const response = await api.patch(`${URL}/${id}/status`, { status })
  expect(response.status).toBe(200)
  return (await response.json()) as ServiceOrder
}

async function find(id: string) {
  const response = await api.get(`${URL}/${id}`)
  expect(response.status).toBe(200)
  return (await response.json()) as ServiceOrder
}

async function list(query: string) {
  const response = await api.get(`${URL}${query}`)
  expect(response.status).toBe(200)
  return (await response.json()) as ServiceOrder[]
}

/** Os dados de um item, sem os ids da própria OS. */
const content = (items: Item[]) =>
  items.map(({ orderItemId, description, quantity, unitPrice, isExtra }) => ({
    orderItemId,
    description,
    quantity,
    unitPrice,
    isExtra,
  }))

const copied = (items: OrderItem[]) =>
  items.map(({ id, description, quantity, unitPrice }) => ({
    orderItemId: id,
    description,
    quantity,
    unitPrice,
    isExtra: false,
  }))

const asExtra = (item: typeof extra) => ({ ...item, orderItemId: undefined, isExtra: true })

/** Contra o .NET, que devolve os itens sem ordem (item g), compara ordenado; no servidor novo, a ordem vale. */
const anyOrder = <T>(values: T[]) =>
  external ? [...values].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : values

/** Para comparar itens: contra o .NET, sem ordem, sem `isExtra` e sem o `orderItem` aninhado, que só ele manda. */
const comparable = (items: object[]) =>
  external
    ? anyOrder(
        items.map((item) =>
          Object.fromEntries(Object.entries(item).filter(([key]) => key !== 'isExtra' && key !== 'orderItem')),
        ),
      )
    : items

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
    sql.raw(`create trigger fail_item before insert on service_order_items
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

describe('cadastro de ordens de serviço', () => {
  it.skipIf(differs('isExtra'))('cria com todos os campos, status 0, pedido e cliente', async () => {
    const order = await createOrder()

    const created = await create(order, { responsible: 'João', notes: 'Levar escada' })

    const orderNow = await json(await api.get(`/api/orders/${order.id}`))
    const customer = await json(await api.get(`/api/customers/${customerId}`))
    expect(created).toEqual({
      id: expect.stringMatching(UUID),
      orderId: order.id,
      customerId,
      scheduledDate: '2026-03-10',
      status: 0,
      responsible: 'João',
      notes: 'Levar escada',
      createdAt: expect.stringMatching(INSTANT),
      order: orderNow,
      customer,
      items: order.items.map((item) => ({
        id: expect.stringMatching(UUID),
        serviceOrderId: created.id,
        orderItemId: item.id,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        isExtra: false,
      })),
    })
    expect(await find(created.id)).toEqual(created)
    expect(await list(`?orderId=${order.id}`)).toEqual([created])
  })

  it('omite os campos nulos', async () => {
    const order = await createOrder()

    const created = await create(order, { responsible: null, notes: null, items: [{ ...extra, orderItemId: null }] })

    for (const field of ['responsible', 'notes', 'updatedAt']) expect(created).not.toHaveProperty(field)
    expect(created.items.at(-1)).not.toHaveProperty('orderItemId')
  })

  it('ignora o status enviado no POST', async () => {
    expect((await create(await createOrder(), { status: 2 })).status).toBe(0)
  })

  it.skipIf(differs('formato das datas'))('aceita a data em ISO e devolve só o dia', async () => {
    const created = await create(await createOrder(), { scheduledDate: '2026-03-10T00:00:00.000Z' })

    expect(created.scheduledDate).toBe('2026-03-10')
  })
})

describe('montagem dos itens', () => {
  it.each([
    ['ausentes', undefined],
    ['nulos', null],
    ['vazios', []],
  ])('copia todos os itens do pedido quando items vem %s', async (_case, items) => {
    const order = await createOrder()

    const created = await create(order, { items })

    expect(comparable(content(created.items))).toEqual(comparable(copied(order.items)))
  })

  it('copia o pedido e acrescenta os avulsos depois, na ordem enviada', async () => {
    const order = await createOrder()
    const second = { description: 'Frete', quantity: 2, unitPrice: 0 }

    const created = await create(order, { items: [extra, second] })

    expect(comparable(content(created.items))).toEqual(comparable([...copied(order.items), asExtra(extra), asExtra(second)]))
    expect(comparable(content((await find(created.id)).items))).toEqual(comparable(content(created.items)))
  })

  it('com item vinculado, entram só os vinculados com os valores enviados, e os avulsos depois', async () => {
    const order = await createOrder()
    const linked = { orderItemId: order.items[1]!.id, description: 'Montagem parcial', quantity: 3, unitPrice: 75.25 }

    const created = await create(order, { items: [extra, linked] })

    expect(comparable(content(created.items))).toEqual(comparable([{ ...linked, isExtra: false }, asExtra(extra)]))
  })

  it.skipIf(external)('guarda o preço em centavos', async () => {
    const created = await create(await createOrder(), { items: [{ ...extra, unitPrice: 1234.56 }] })

    const rows = api.db!.select().from(serviceOrderItems).where(eq(serviceOrderItems.serviceOrderId, created.id)).all()
    expect(rows.map((row) => row.unitPriceCents).sort((a, b) => a - b)).toEqual([20050, 100000, 123456])
  })

  it.skipIf(external)('trata como do pedido o item gravado sem informar is_extra', async () => {
    const order = await createOrder()
    const id = randomUUID()
    api.db!
      .insert(serviceOrders)
      .values({ id, orderId: order.id, customerId, scheduledDate: '2026-03-10', status: 0, createdAt: '2026-02-01T12:00:00.000Z' })
      .run()
    api.db!.run(
      sql`insert into service_order_items (id, service_order_id, description, quantity, unit_price_cents)
        values (${randomUUID()}, ${id}, 'Antigo', 1, 100)`,
    )

    expect((await find(id)).items).toMatchObject([{ description: 'Antigo', isExtra: false }])
  })
})

describe('mudanças no pedido depois da OS', () => {
  async function editOrder(order: Order) {
    const response = await api.put(`/api/orders/${order.id}`, {
      status: 0,
      items: orderLines().map((line) => ({ ...line, unitPrice: line.unitPrice + 10 })),
    })
    expect(response.status).toBe(200)
    return (await response.json()) as Order
  }

  it('guarda o preço antigo, e os itens de produto seguem com isExtra false sem o vínculo', async () => {
    const order = await createOrder()
    const created = await create(order, { items: [extra] })

    await editOrder(order)

    const found = await find(created.id)
    expect(found.items.map(({ orderItemId }) => orderItemId)).toEqual([undefined, undefined, undefined])
    expect(anyOrder(found.items.map(({ unitPrice }) => unitPrice))).toEqual(anyOrder([1000, 200.5, 150]))
    if (!external) expect(found.items.map(({ isExtra }) => isExtra)).toEqual([false, false, true])
  })

  it('passa a usar o preço atual no PUT', async () => {
    const order = await createOrder()
    const created = await create(order)
    const edited = await editOrder(order)

    const updated = await update(created.id, edited, { items: [extra] })

    expect(comparable(content(updated.items))).toEqual(comparable([...copied(edited.items), asExtra(extra)]))
    expect(anyOrder(updated.items.map(({ unitPrice }) => unitPrice))).toEqual(anyOrder([1010, 210.5, 150]))
  })
})

describe('alteração e status', () => {
  it.skipIf(differs('POST e PUT da OS sem o registro completo'))('troca os campos, preenche updatedAt, mantém createdAt e limpa os opcionais ausentes', async () => {
    const order = await createOrder()
    const created = await create(order, { responsible: 'João', notes: 'Levar escada' })

    const updated = await update(created.id, order, { scheduledDate: '2026-04-01' })

    expect(updated).toMatchObject({
      id: created.id,
      scheduledDate: '2026-04-01',
      createdAt: created.createdAt,
      updatedAt: expect.stringMatching(INSTANT),
    })
    expect(updated).not.toHaveProperty('responsible')
    expect(updated).not.toHaveProperty('notes')
    expect(await find(created.id)).toEqual(updated)
  })

  it.skipIf(differs('POST e PUT da OS sem o registro completo'))('permite trocar o pedido e o cliente da OS', async () => {
    const created = await create(await createOrder())
    const other = await createOrder(await createCustomer())

    const updated = await update(created.id, other)

    expect(updated).toMatchObject({ orderId: other.id, customerId: other.customerId })
    expect(updated.order.id).toBe(other.id)
    expect(updated.customer.id).toBe(other.customerId)
    expect(content(updated.items)).toEqual(copied(other.items))
  })

  it('o PUT não muda o status nem duplica os itens', async () => {
    const order = await createOrder()
    const created = await create(order, { items: [extra] })
    await patch(created.id, 1)

    await update(created.id, order, { items: [extra], status: 3 })
    const updated = await update(created.id, order, { items: [extra] })

    expect(updated.status).toBe(1)
    expect(comparable(content(updated.items))).toEqual(comparable(content(created.items)))
    expect(comparable((await find(created.id)).items)).toEqual(comparable(updated.items))
  })

  it.skipIf(external)('o PUT apaga do banco os itens antigos', async () => {
    const order = await createOrder()
    const created = await create(order, { items: [extra] })

    const updated = await update(created.id, order)

    const rows = api.db!.select().from(serviceOrderItems).where(eq(serviceOrderItems.serviceOrderId, created.id)).all()
    expect(rows.map(({ id }) => id).sort()).toEqual(updated.items.map(({ id }) => id).sort())
  })

  it.skipIf(differs('PATCH da OS devolve o registro completo'))('o PATCH muda para qualquer status e devolve o registro completo', async () => {
    const created = await create(await createOrder())

    for (const status of [1, 2, 3, 0]) {
      const patched = await patch(created.id, status)

      expect(patched).toEqual({ ...created, status, updatedAt: expect.stringMatching(INSTANT) })
      expect(await find(created.id)).toEqual(patched)
    }
  })

  const refuseStatus = async (_case: string, status: unknown) => {
    const created = await create(await createOrder())

    await expectFieldError(await api.patch(`${URL}/${created.id}/status`, { status }), 'status')
    expect(await find(created.id)).toEqual(created)
  }

  it.skipIf(differs('enum fora da lista')).each([['fora da lista', 4]])('recusa status %s no PATCH', refuseStatus)
  it.skipIf(differs('POST e PUT da OS sem o registro completo')).each([['em texto', 'InRoute']])('recusa status %s no PATCH', refuseStatus)
  it.skipIf(differs('campo ausente ou número em texto')).each([['ausente', undefined]])('recusa status %s no PATCH', refuseStatus)
})

describe('referências', () => {
  const cases: [string, (order: Order) => Promise<object>, object][] = [
    ['pedido inexistente', async () => ({ orderId: randomUUID() }), NO_ORDER],
    ['cliente diferente do pedido', async () => ({ customerId: await createCustomer() }), WRONG_CUSTOMER],
    ['cliente inexistente', async () => ({ customerId: randomUUID() }), WRONG_CUSTOMER],
    [
      'item de outro pedido',
      async () => ({ items: [extra, { ...extra, orderItemId: (await createOrder()).items[0]!.id }] }),
      WRONG_ITEMS,
    ],
    ['item inexistente', async () => ({ items: [{ ...extra, orderItemId: randomUUID() }] }), WRONG_ITEMS],
    ['pedido antes do cliente', async () => ({ orderId: randomUUID(), customerId: randomUUID() }), NO_ORDER],
    [
      'cliente antes dos itens',
      async () => ({ customerId: randomUUID(), items: [{ ...extra, orderItemId: randomUUID() }] }),
      WRONG_CUSTOMER,
    ],
  ]

  it.each(cases)('recusa no POST %s e não grava nada', async (_case, change, error) => {
    const order = await createOrder()

    const response = await api.post(URL, body(order, await change(order)))

    expect(response.status).toBe(400)
    if (!external) expect(await json(response)).toEqual(error)
    expect(await list(`?orderId=${order.id}`)).toEqual([])
  })

  it.skipIf(differs('POST e PUT da OS sem o registro completo')).each(cases)('recusa no PUT %s e não altera a OS', async (_case, change, error) => {
    const order = await createOrder()
    const created = await create(order)

    const response = await api.put(`${URL}/${created.id}`, body(order, await change(order)))

    expect(response.status).toBe(400)
    if (!external) expect(await json(response)).toEqual(error)
    expect(await find(created.id)).toEqual(created)
  })
})

describe('validação', () => {
  it('aceita os limites', async () => {
    const item = { description: 'd'.repeat(250), quantity: 2147483647, unitPrice: 9999999999 }
    const limits = { responsible: 'r'.repeat(150), notes: 'n'.repeat(1000) }

    const created = await create(await createOrder(), { ...limits, items: [item] })

    expect(created).toMatchObject(limits)
    expect(created.items.at(-1)).toMatchObject(item)
  })

  const withItem = (change: object) => ({ items: [{ ...extra, ...change }] })
  const invalid: [string, string, object][] = [
    ['sem pedido', 'orderId', { orderId: undefined }],
    ['sem cliente', 'customerId', { customerId: undefined }],
    ['sem data', 'scheduledDate', { scheduledDate: undefined }],
    ['data inexistente', 'scheduledDate', { scheduledDate: '2026-02-30' }],
    ['data em outro formato', 'scheduledDate', { scheduledDate: '10/03/2026' }],
    ['responsável acima de 150', 'responsible', { responsible: 'r'.repeat(151) }],
    ['observação acima de 1000', 'notes', { notes: 'n'.repeat(1001) }],
    ['item sem descrição', 'items.0.description', withItem({ description: undefined })],
    ['descrição só com espaços', 'items.0.description', withItem({ description: '  ' })],
    ['descrição acima de 250', 'items.0.description', withItem({ description: 'd'.repeat(251) })],
    ['quantidade zero', 'items.0.quantity', withItem({ quantity: 0 })],
    ['quantidade fracionada', 'items.0.quantity', withItem({ quantity: 1.5 })],
    ['quantidade acima do limite', 'items.0.quantity', withItem({ quantity: 2147483648 })],
    ['preço ausente', 'items.0.unitPrice', withItem({ unitPrice: undefined })],
    ['preço negativo', 'items.0.unitPrice', withItem({ unitPrice: -0.01 })],
    ['preço com 3 casas', 'items.0.unitPrice', withItem({ unitPrice: 10.999 })],
    ['preço acima do limite', 'items.0.unitPrice', withItem({ unitPrice: 9999999999.01 })],
  ]

  /** Casos em que o status do .NET é outro, com o motivo. Os demais são comparados com ele. */
  const reasons: Parameters<typeof byDifference>[1] = {
    'sem data': 'scheduledDate obrigatória',
    'preço com 3 casas': 'dinheiro com 3 casas',
    'preço ausente': 'campo ausente ou número em texto',
  }

  for (const [reason, cases] of byDifference(invalid, reasons)) {
    it.skipIf(differs(reason)).each(cases)('recusa %s no POST', async (_case, field, change) => {
      const order = await createOrder()

      await expectFieldError(await api.post(URL, body(order, change)), field)
    })

    // contra o .NET, o PUT que sobra não dá para comparar: o POST da OS não devolve o registro completo
    it.skipIf(differs(reason ?? 'POST e PUT da OS sem o registro completo')).each(cases)('recusa %s no PUT e não altera a OS', async (_case, field, change) => {
      const order = await createOrder()
      const created = await create(order)

      await expectFieldError(await api.put(`${URL}/${created.id}`, body(order, change)), field)
      expect(await find(created.id)).toEqual(created)
    })
  }
})

describe.skipIf(external)('gravação em transação', () => {
  const items = [extra, { ...extra, description: 'Falha' }]

  it('não deixa OS pela metade quando o POST falha no meio', async () => {
    const order = await createOrder()

    await withFailingItem(async () => {
      expect((await api.post(URL, body(order, { items }))).status).toBe(500)
    })

    expect(api.db!.select().from(serviceOrders).where(eq(serviceOrders.orderId, order.id)).all()).toEqual([])
  })

  it('mantém a OS e os itens antigos quando o PUT falha no meio', async () => {
    const order = await createOrder()
    const created = await create(order)

    await withFailingItem(async () => {
      const response = await api.put(`${URL}/${created.id}`, body(order, { notes: 'NAO', items }))
      expect(response.status).toBe(500)
    })

    expect(await find(created.id)).toEqual(created)
  })
})

describe('exclusão e OS inexistente', () => {
  it.skipIf(differs('409 em vez de 500'))('exclui com 204 e libera a exclusão do pedido', async () => {
    const order = await createOrder()
    const created = await create(order, { items: [extra] })
    expect((await api.delete(`/api/orders/${order.id}`)).status).toBe(409)

    const response = await api.delete(`${URL}/${created.id}`)

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect((await api.get(`${URL}/${created.id}`)).status).toBe(404)
    if (!external) {
      const rows = api.db!.select().from(serviceOrderItems).where(eq(serviceOrderItems.serviceOrderId, created.id)).all()
      expect(rows).toEqual([])
    }
    expect((await api.delete(`/api/orders/${order.id}`)).status).toBe(204)
  })

  it.each([
    ['inexistente', randomUUID()],
    ['que não é UUID', 'abc'],
  ])('devolve 404 para id %s em GET, PUT, PATCH e DELETE', async (_case, id) => {
    const order = await createOrder()
    const responses = [
      await api.get(`${URL}/${id}`),
      await api.put(`${URL}/${id}`, body(order)),
      await api.patch(`${URL}/${id}/status`, { status: 1 }),
      await api.delete(`${URL}/${id}`),
    ]

    for (const response of responses) {
      expect(response.status).toBe(404)
      if (!external) expect(await json(response)).toEqual(NOT_FOUND)
    }
  })
})

describe('filtros e ordem', () => {
  let customer: string
  let order: Order
  let early: ServiceOrder, firstOfDay: ServiceOrder, secondOfDay: ServiceOrder, late: ServiceOrder

  const pause = () => new Promise((resolve) => setTimeout(resolve, 5))
  const ids = (serviceOrders: ServiceOrder[]) => serviceOrders.map(({ id }) => id)

  beforeAll(async () => {
    customer = await createCustomer()
    order = await createOrder(customer)
    late = await create(order, { scheduledDate: '2026-05-11' })
    firstOfDay = await create(order, { scheduledDate: '2026-05-10' })
    await pause()
    secondOfDay = await create(await createOrder(customer), { scheduledDate: '2026-05-10' })
    early = await create(order, { scheduledDate: '2026-05-09' })
    // alterar não muda o desempate, que é por createdAt
    firstOfDay = await patch(firstOfDay.id, 1)
  })

  const filtered = async (query: string) => ids(await list(`?customerId=${customer}${query}`))

  it('lista por data e depois por criação, das mais antigas para as mais novas', async () => {
    expect(await filtered('')).toEqual(ids([early, firstOfDay, secondOfDay, late]))
  })

  it('filtra por orderId', async () => {
    expect(ids(await list(`?orderId=${order.id}`))).toEqual(ids([early, firstOfDay, late]))
  })

  it.each(['InRoute', '1'])('filtra por status=%s', async (status) => {
    expect(await filtered(`&status=${status}`)).toEqual([firstOfDay.id])
  })

  const wholeDay: [string, string] = ['2026-05-10T00:00:00.000Z', '2026-05-10T23:59:59.999Z']
  it.skipIf(differs('formato das datas')).each([wholeDay])('traz o dia inteiro de %s a %s', async (from, to) => {
    expect(await filtered(`&scheduledFrom=${from}&scheduledTo=${to}`)).toEqual(ids([firstOfDay, secondOfDay]))
  })

  it.each([
    ['2026-05-10', '2026-05-10'],
  ])('traz o dia inteiro de %s a %s', async (from, to) => {
    expect(await filtered(`&scheduledFrom=${from}&scheduledTo=${to}`)).toEqual(ids([firstOfDay, secondOfDay]))
  })

  it('aceita só uma das pontas, incluindo o próprio dia', async () => {
    expect(await filtered('&scheduledFrom=2026-05-10')).toEqual(ids([firstOfDay, secondOfDay, late]))
    expect(await filtered('&scheduledTo=2026-05-10')).toEqual(ids([early, firstOfDay, secondOfDay]))
  })

  it.each([
    ['status', '4'],
    ['status', 'Feito'],
    ['scheduledFrom', 'abc'],
    ['scheduledTo', '2026-02-30'],
  ])('recusa o filtro %s=%s', async (field, value) => {
    await expectFieldError(await api.get(`${URL}?${field}=${value}`), field)
  })
})

describe('itens repetidos, espaços e ids que não são UUID', () => {
  it('cria um item para cada orderItemId repetido', async () => {
    const order = await createOrder()
    const linked = { orderItemId: order.items[0]!.id, description: 'Armário', quantity: 1, unitPrice: 1000 }

    const created = await create(order, { items: [linked, linked] })

    expect(comparable(content(created.items))).toEqual(
      comparable([
        { ...linked, isExtra: false },
        { ...linked, isExtra: false },
      ]),
    )
  })

  it('apara os espaços da descrição dos itens', async () => {
    const order = await createOrder()
    const linked = { orderItemId: order.items[0]!.id, description: '  Porta  ', quantity: 1, unitPrice: 10 }

    const created = await create(order, { items: [linked, { ...extra, description: ' Frete ' }] })

    expect(anyOrder(created.items.map(({ description }) => description))).toEqual(anyOrder(['Porta', 'Frete']))
  })

  it.skipIf(differs('id que não é UUID')).each([
    ['orderId', { orderId: 'abc' }, NO_ORDER],
    ['customerId', { customerId: 'abc' }, WRONG_CUSTOMER],
    ['orderItemId', { items: [{ ...extra, orderItemId: 'abc' }] }, WRONG_ITEMS],
  ])('trata %s que não é UUID como id inexistente', async (_field, change, error) => {
    const response = await api.post(URL, body(await createOrder(), change))

    expect(response.status).toBe(400)
    if (!external) expect(await json(response)).toEqual(error)
  })

  it.skipIf(differs('id que não é UUID')).each(['customerId', 'orderId'])('devolve lista vazia no filtro %s que não é UUID', async (field) => {
    expect(await list(`?${field}=abc`)).toEqual([])
  })
})

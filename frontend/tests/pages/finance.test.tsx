import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Finance } from '../../src/pages/finance'
import { customer, expense, fakeApi, order, refuse, renderPage, setNow } from './fake-api'

const delivered = (id: string, deliveryDate: string | undefined, totalAmount: number, createdAt?: string) =>
  order({ id, code: id, status: 3, deliveryDate, totalAmount, ...(createdAt ? { createdAt } : {}) })

const extra = (unitPrice: number, quantity = 1) => ({ ...line, id: `extra-${unitPrice}`, isExtra: true, quantity, unitPrice })
const line = { id: 'linha', serviceOrderId: 'os', description: 'Item', quantity: 1, unitPrice: 1000, isExtra: false }

const serviceOrder = (orderId: string, items: unknown[], fields = {}) => ({
  id: `os-${orderId}`,
  orderId,
  customerId: customer.id,
  // o mês da OS não importa: vale o do pedido
  scheduledDate: '2026-05-10',
  status: 0,
  createdAt: '2026-01-10T15:00:00.000Z',
  order: order({ id: orderId }),
  customer,
  items,
  ...fields,
})

const card = (title: string) => screen.getByText(title, { selector: 'p' }).closest('article')

describe('Financeiro (America/Sao_Paulo)', () => {
  beforeEach(() => {
    setNow('2026-02-15T12:00:00-03:00')
    fakeApi({
      'GET /api/orders': [
        delivered('primeiro-dia', '2026-02-01', 1000),
        delivered('ultimo-dia', '2026-02-28', 500),
        delivered('janeiro', '2026-01-31', 9),
        delivered('marco', '2026-03-01', 7),
        // sem entrega: vale o instante da criação, 31/01 às 22h em Brasília
        delivered('sem-entrega', undefined, 4, '2026-02-01T01:00:00.000Z'),
      ],
      'GET /api/expenses': [
        expense({ id: 'a', amount: 100, expenseDate: '2026-02-01' }),
        expense({ id: 'b', amount: 20, expenseDate: '2026-02-28' }),
        expense({ id: 'c', amount: 3, expenseDate: '2026-01-31' }),
        expense({ id: 'd', amount: 5, expenseDate: '2026-03-01' }),
      ],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('conta em fevereiro os pedidos e despesas de 01/02 e 28/02', async () => {
    renderPage(<Finance />)

    await waitFor(() => expect(card('Faturamento')).toHaveTextContent('R$ 1.500,00'))
    expect(card('Faturamento')).toHaveTextContent('2 pedidos entregues')
    expect(card('Despesas')).toHaveTextContent('R$ 120,00')
  })

  it('não leva o dia 1º para janeiro e usa createdAt no pedido sem entrega', async () => {
    renderPage(<Finance />)

    fireEvent.change(screen.getByLabelText('Período'), { target: { value: '2026-01' } })

    await waitFor(() => expect(card('Faturamento')).toHaveTextContent('R$ 13,00'))
    expect(card('Faturamento')).toHaveTextContent('2 pedidos entregues')
    expect(card('Despesas')).toHaveTextContent('R$ 3,00')
  })
})

describe('Serviços extras no Financeiro', () => {
  const orders = [
    delivered('entregue', '2026-02-10', 1000),
    delivered('marco', '2026-03-01', 700),
    order({ id: 'pendente', code: 'pendente', status: 0, deliveryDate: '2026-02-10', totalAmount: 300 }),
  ]

  beforeEach(() => {
    setNow('2026-02-15T12:00:00-03:00')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('soma só os extras das OS de pedidos entregues no mês', async () => {
    fakeApi({
      'GET /api/orders': orders,
      'GET /api/expenses': [expense({ amount: 200, expenseDate: '2026-02-01' })],
      'GET /api/serviceOrders': [
        serviceOrder('entregue', [line, extra(150), extra(25.5, 2)]),
        serviceOrder('marco', [line, extra(7)]),
        serviceOrder('pendente', [line, extra(9)]),
      ],
    })
    renderPage(<Finance />)

    await waitFor(() => expect(card('Faturamento')).toHaveTextContent('R$ 1.201,00'))
    expect(card('Faturamento')).toHaveTextContent('Inclui R$ 201,00 em serviços extras')
    expect(card('Resultado')).toHaveTextContent('R$ 1.001,00')
    expect(card('Faturamento')).toHaveTextContent('1 pedido entregue')
  })

  it('não soma os extras de uma OS cancelada', async () => {
    fakeApi({
      'GET /api/orders': orders,
      'GET /api/serviceOrders': [serviceOrder('entregue', [line, extra(150)], { status: 3 })],
    })
    renderPage(<Finance />)

    await waitFor(() => expect(card('Faturamento')).toHaveTextContent('R$ 1.000,00'))
    expect(card('Faturamento')).toHaveTextContent('1 pedido entregue')
    expect(card('Faturamento')).not.toHaveTextContent('serviços extras')
  })

  it('não mostra valores se as ordens de serviço não carregam', async () => {
    fakeApi({ 'GET /api/orders': orders, 'GET /api/serviceOrders': refuse(400, 'erro') })
    renderPage(<Finance />)

    expect(await screen.findByText('Não foi possível carregar os dados do financeiro.')).toBeInTheDocument()
    expect(screen.queryByText('Faturamento', { selector: 'p' })).not.toBeInTheDocument()
  })
})

/** O quadro de uma lista: o primeiro ancestral do título que já tem a tabela. */
const panel = async (title: string) => {
  let element: HTMLElement = await screen.findByRole('heading', { name: title })
  while (!element.querySelector('table')) element = element.parentElement!
  return element
}
const ordersPanel = () => panel('Pedidos que entraram no mês')
const expensesPanel = () => panel('Despesas por categoria')
const rows = (element: HTMLElement, part: 'tbody' | 'tfoot') => [...element.querySelectorAll<HTMLElement>(`${part} tr`)]
const lastCell = (row: HTMLElement) => row.querySelector('td:last-child')!.textContent!
// na lista de pedidos, a célula do total pode ter embaixo a linha dos extras
const total = (row: HTMLElement) => (row.querySelector('td:last-child > p') ?? row.querySelector('td:last-child'))!.textContent!
const cents = (text: string) => Number(text.replace(/\D/g, ''))
const sum = (element: HTMLElement) => rows(element, 'tbody').reduce((result, row) => result + cents(total(row)), 0)

describe('Listas do Financeiro', () => {
  const orders = [
    delivered('com-extras', '2026-02-10', 1000.1),
    delivered('simples', '2026-02-20', 0.2),
    // sem entrega: aparece com a data de criação (02/02 em Brasília)
    order({ id: 'sem-data', code: 'sem-data', status: 3, totalAmount: 50.05, createdAt: '2026-02-03T01:00:00.000Z' }),
    delivered('marco', '2026-03-01', 700),
    order({ id: 'pendente', code: 'pendente', status: 0, deliveryDate: '2026-02-10', totalAmount: 300 }),
  ]
  const routes = {
    'GET /api/customers': [customer],
    'GET /api/orders': orders,
    'GET /api/expenses': [
      expense({ id: 'a', amount: 0.1, category: 2, expenseDate: '2026-02-01' }),
      expense({ id: 'b', amount: 0.2, category: 2, expenseDate: '2026-02-02' }),
      expense({ id: 'c', amount: 510.55, category: 99, expenseDate: '2026-02-03' }),
      expense({ id: 'd', amount: 9, category: 1, expenseDate: '2026-03-01' }),
    ],
    'GET /api/serviceOrders': [
      serviceOrder('com-extras', [line, extra(0.2)]),
      serviceOrder('com-extras', [extra(25.55, 2)], { id: 'os-2' }),
      serviceOrder('com-extras', [extra(999)], { id: 'os-cancelada', status: 3 }),
    ],
  }

  beforeEach(() => {
    setNow('2026-02-15T12:00:00-03:00')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('a soma dos pedidos é o Faturamento, com extras e centavos, uma linha por pedido', async () => {
    fakeApi(routes)
    renderPage(<Finance />)

    const list = await ordersPanel()
    await waitFor(() => expect(list).toHaveTextContent('Amanda'))
    expect(rows(list, 'tbody')).toHaveLength(3)
    expect(sum(list)).toBe(110165)
    expect(cents(lastCell(rows(list, 'tfoot')[0]))).toBe(110165)
    expect(card('Faturamento')).toHaveTextContent('R$ 1.101,65')
    expect(card('Faturamento')).toHaveTextContent('3 pedidos entregues')

    const row = within(list).getByText('com-extras').closest('tr')!
    expect(within(list).getAllByText('com-extras')).toHaveLength(1)
    expect(cents(total(row))).toBe(105140)
    expect(row).toHaveTextContent(/R\$\s51,30 (em|de) serviços extras/)
    expect(row).toHaveTextContent('10/02/2026')
    expect(within(list).getByText('simples').closest('tr')).not.toHaveTextContent(/extras/)
  })

  it('diz quando a data mostrada é a de criação', async () => {
    fakeApi(routes)
    renderPage(<Finance />)

    const row = (await within(await ordersPanel()).findByText('sem-data')).closest('tr')!
    expect(row).toHaveTextContent('02/02/2026')
    expect(row).toHaveTextContent(/criação|criado/i)
    expect(screen.getByText('simples').closest('tr')).not.toHaveTextContent(/criação|criado/i)
  })

  it('as categorias somam Despesas e a sem gasto no mês não aparece', async () => {
    fakeApi(routes)
    renderPage(<Finance />)

    const list = await expensesPanel()
    await waitFor(() => expect(list).toHaveTextContent('Logística'))
    expect(rows(list, 'tbody')).toHaveLength(2)
    expect(list).toHaveTextContent('Outros')
    for (const label of ['Materiais', 'Mão de obra', 'Utilidades']) expect(list).not.toHaveTextContent(label)
    expect(sum(list)).toBe(51085)
    expect(cents(lastCell(rows(list, 'tfoot')[0]))).toBe(51085)
    expect(card('Despesas')).toHaveTextContent('R$ 510,85')
  })

  it('falha em clientes mantém os valores, com o código e "—" no nome', async () => {
    fakeApi({ ...routes, 'GET /api/customers': refuse(500, 'erro') })
    renderPage(<Finance />)

    const list = await ordersPanel()
    const row = (await within(list).findByText('com-extras')).closest('tr')!
    expect(within(row).getByText('—')).toBeInTheDocument()
    expect(card('Faturamento')).toHaveTextContent('R$ 1.101,65')
  })

  it.each([
    ['positivo', 100, 40, 'R$ 60,00', /text-(emerald|green)-/],
    ['negativo', 40, 100, '-R$ 60,00', /text-red-/],
  ])('resultado %s tem a cor e o sinal certos', async (_name, revenue, cost, text, color) => {
    fakeApi({
      'GET /api/orders': [delivered('um', '2026-02-10', revenue)],
      'GET /api/expenses': [expense({ amount: cost })],
    })
    renderPage(<Finance />)

    const value = await waitFor(() => within(card('Resultado')!).getByText(text))
    expect(value.className).toMatch(color)
  })

  it.each(['orders', 'expenses', 'serviceOrders'])('falha em %s: nenhum valor nem lista', async (name) => {
    fakeApi({ ...routes, [`GET /api/${name}`]: refuse(400, 'erro') })
    renderPage(<Finance />)

    expect(await screen.findByText('Não foi possível carregar os dados do financeiro.')).toBeInTheDocument()
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it.each(['orders', 'expenses', 'serviceOrders'])('carregando %s não mostra valor zerado', async (name) => {
    const sent = fakeApi({ ...routes, [`GET /api/${name}`]: () => new Promise(() => {}) })
    renderPage(<Finance />)

    await waitFor(() => expect(sent.length).toBeGreaterThanOrEqual(3))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument()
    expect(screen.queryByText(/nenhum/i)).not.toBeInTheDocument()
  })

  it('mês sem movimento: as duas listas dizem que não há nada', async () => {
    fakeApi({})
    renderPage(<Finance />)

    const list = await ordersPanel()
    await waitFor(() => expect(list).toHaveTextContent(/nenhum/i))
    expect(await expensesPanel()).toHaveTextContent(/nenhum/i)
  })
})

import { fireEvent, screen, waitFor } from '@testing-library/react'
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
    expect(card('Pedidos entregues')).toHaveTextContent('2')
    expect(card('Resultado')).toHaveTextContent('R$ 120,00 em despesas')
  })

  it('não leva o dia 1º para janeiro e usa createdAt no pedido sem entrega', async () => {
    renderPage(<Finance />)

    fireEvent.change(screen.getByLabelText('Período'), { target: { value: '2026-01' } })

    await waitFor(() => expect(card('Faturamento')).toHaveTextContent('R$ 13,00'))
    expect(card('Pedidos entregues')).toHaveTextContent('2')
    expect(card('Resultado')).toHaveTextContent('R$ 3,00 em despesas')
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
    expect(card('Pedidos entregues')).toHaveTextContent('1')
  })

  it('não soma os extras de uma OS cancelada', async () => {
    fakeApi({
      'GET /api/orders': orders,
      'GET /api/serviceOrders': [serviceOrder('entregue', [line, extra(150)], { status: 3 })],
    })
    renderPage(<Finance />)

    await waitFor(() => expect(card('Faturamento')).toHaveTextContent('R$ 1.000,00'))
    expect(card('Faturamento')).toHaveTextContent('Soma dos pedidos entregues')
  })

  it('não mostra valores se as ordens de serviço não carregam', async () => {
    fakeApi({ 'GET /api/orders': orders, 'GET /api/serviceOrders': refuse(400, 'erro') })
    renderPage(<Finance />)

    expect(await screen.findByText('Não foi possível carregar os dados do financeiro.')).toBeInTheDocument()
    expect(screen.queryByText('Faturamento', { selector: 'p' })).not.toBeInTheDocument()
  })
})

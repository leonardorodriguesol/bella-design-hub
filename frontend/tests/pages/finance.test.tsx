import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Finance } from '../../src/pages/finance'
import { expense, fakeApi, order, renderPage, setNow } from './fake-api'

const delivered = (id: string, deliveryDate: string | undefined, totalAmount: number, createdAt?: string) =>
  order({ id, code: id, status: 3, deliveryDate, totalAmount, ...(createdAt ? { createdAt } : {}) })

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

    await userEvent.setup().selectOptions(screen.getByLabelText('Período'), '2026-0')

    await waitFor(() => expect(card('Faturamento')).toHaveTextContent('R$ 13,00'))
    expect(card('Pedidos entregues')).toHaveTextContent('2')
    expect(card('Resultado')).toHaveTextContent('R$ 3,00 em despesas')
  })
})

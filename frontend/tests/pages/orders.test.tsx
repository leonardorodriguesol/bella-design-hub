import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Orders } from '../../src/pages/orders'
import { customer, fakeApi, order, refuse, renderPage, setNow } from './fake-api'

const row = async (code: string) => (await screen.findByText(code, { selector: 'td' })).closest('tr')!

const open = (orders: unknown[], routes: Record<string, unknown> = {}) => {
  const sent = fakeApi({ 'GET /api/customers': [customer], 'GET /api/orders': orders, ...routes })
  renderPage(<Orders />)
  return sent
}

describe('Pedidos (America/Sao_Paulo)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['2026-02-01', '01/02/2026'],
    ['2026-02-28', '28/02/2026'],
  ])('mostra a entrega %s como %s na lista e nos detalhes', async (deliveryDate, shown) => {
    open([order({ deliveryDate })])

    const line = await row('PED-1')
    expect(within(line).getByText(shown)).toBeInTheDocument()

    await userEvent.setup().click(within(line).getByRole('button', { name: 'Detalhes' }))
    expect(screen.getByText('Entrega prevista', { selector: 'p' }).parentElement).toHaveTextContent(shown)
  })

  it.each([
    ['hoje, pendente', '2026-02-10', 0, 'Pendente'],
    ['ontem, pendente', '2026-02-09', 0, 'Atrasado'],
    ['ontem, em produção', '2026-02-09', 1, 'Atrasado'],
    ['ontem, enviado', '2026-02-09', 2, 'Atrasado'],
    ['ontem, entregue', '2026-02-09', 3, 'Entregue'],
    ['ontem, cancelado', '2026-02-09', 4, 'Cancelado'],
  ])('entrega %s: o status é o certo até o fim do dia', async (_case, deliveryDate, status, label) => {
    setNow('2026-02-10T23:30:00-03:00')
    open([order({ deliveryDate, status })])

    expect(within(await row('PED-1')).getByText(label)).toBeInTheDocument()
  })

  it('o filtro Atrasado deixa de fora o de hoje e o cancelado', async () => {
    setNow('2026-02-10T12:00:00-03:00')
    open([
      order({ id: 'o1', code: 'ONTEM', deliveryDate: '2026-02-09' }),
      order({ id: 'o2', code: 'HOJE', deliveryDate: '2026-02-10' }),
      order({ id: 'o3', code: 'CANCELADO', deliveryDate: '2026-02-09', status: 4 }),
    ])
    await row('ONTEM')

    await userEvent.setup().selectOptions(screen.getByLabelText('Status'), 'Overdue')

    await row('ONTEM')
    expect(screen.queryByText('HOJE', { selector: 'td' })).not.toBeInTheDocument()
    expect(screen.queryByText('CANCELADO', { selector: 'td' })).not.toBeInTheDocument()
  })

  it('editar sem mexer na data envia a mesma data, em YYYY-MM-DD', async () => {
    const sent = open([order({ deliveryDate: '2026-02-01' })], { 'PUT /api/orders/o1': order() })
    const user = userEvent.setup()

    await user.click(within(await row('PED-1')).getByRole('button', { name: 'Editar' }))
    expect(screen.getByLabelText('Data de entrega')).toHaveValue('2026-02-01')
    await user.click(screen.getByRole('button', { name: 'Salvar pedido' }))

    await waitFor(() => expect(sent.find((r) => r.method === 'PUT')?.body?.deliveryDate).toBe('2026-02-01'))
  })

  it('mostra a mensagem do servidor quando a exclusão é recusada', async () => {
    const message = 'Não é possível excluir o pedido porque ele possui ordens de serviço.'
    open([order()], { 'DELETE /api/orders/o1': refuse(409, message) })
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    await userEvent.setup().click(within(await row('PED-1')).getByRole('button', { name: 'Excluir' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})

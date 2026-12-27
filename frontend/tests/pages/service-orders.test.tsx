import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ServiceOrderForm } from '../../src/components/serviceOrders/ServiceOrderForm'
import { ServiceOrders } from '../../src/pages/service-orders'
import { customer, fakeApi, order, renderPage, setNow } from './fake-api'

// o pedido foi editado depois da OS: itens novos, preço novo e vínculo perdido
const editedOrder = order({
  totalAmount: 3000,
  items: [{ id: 'novo', orderId: 'o1', description: 'Mesa de jantar', quantity: 2, unitPrice: 1500, total: 3000 }],
})

const serviceOrder = {
  id: 'os1',
  orderId: 'o1',
  customerId: 'c1',
  scheduledDate: '2026-02-01',
  status: 0,
  createdAt: '2026-01-10T15:00:00.000Z',
  order: editedOrder,
  customer,
  items: [
    { id: 'a', serviceOrderId: 'os1', description: 'Mesa de jantar', quantity: 2, unitPrice: 1000, isExtra: false },
    { id: 'b', serviceOrderId: 'os1', description: 'Taxa de entrega', quantity: 1, unitPrice: 50, isExtra: true },
  ],
}

const open = async () => {
  const sent = fakeApi({
    'GET /api/customers': [customer],
    'GET /api/orders': [editedOrder],
    'GET /api/serviceOrders': [serviceOrder],
    'PUT /api/serviceOrders/os1': serviceOrder,
  })
  renderPage(<ServiceOrders />)
  const line = (await screen.findByText('PED-1', { selector: 'td' })).closest('tr')!
  await within(line).findByText('Amanda')
  return { sent, line }
}

describe('Ordens de serviço (America/Sao_Paulo)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('imprime cada produto uma vez por via, com o total certo', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {})
    const { line } = await open()

    await userEvent.setup().click(within(line).getByRole('button', { name: 'Imprimir' }))

    const printed = within(document.querySelector<HTMLElement>('.print-view')!)
    // duas vias
    expect(printed.getAllByText('Mesa de jantar')).toHaveLength(2)
    expect(printed.getAllByText('Taxa de entrega')).toHaveLength(2)
    expect(printed.getAllByText('Total: R$ 2.050,00')).toHaveLength(2)
    expect(printed.getAllByText('01/02/2026')).toHaveLength(2)
  })

  it('a edição traz só o avulso como serviço extra, mesmo sem orderItemId nos produtos', async () => {
    const { sent, line } = await open()
    const user = userEvent.setup()

    await user.click(within(line).getByRole('button', { name: 'Editar' }))

    expect(screen.getAllByLabelText('Descrição').map((input) => (input as HTMLInputElement).value)).toEqual([
      'Taxa de entrega',
    ])
    expect(screen.getByLabelText(/Data de execução/)).toHaveValue('2026-02-01')

    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => {
      const body = sent.find((r) => r.method === 'PUT')?.body
      expect(body?.scheduledDate).toBe('2026-02-01')
      expect(body?.items).toEqual([expect.objectContaining({ description: 'Taxa de entrega' })])
    })
  })

  it('às 22h de Brasília, uma OS nova sugere a data de hoje, inclusive depois de salvar', async () => {
    setNow('2026-02-10T22:00:00-03:00')
    const onSubmit = vi.fn()
    render(
      <ServiceOrderForm
        customers={[{ id: 'c1', name: 'Amanda' }]}
        orders={[{ id: 'o1', code: 'PED-1', customerId: 'c1' }]}
        onSubmit={onSubmit}
      />,
    )
    const date = screen.getByLabelText(/Data de execução/)
    expect(date).toHaveValue('2026-02-10')

    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText(/Cliente/), 'c1')
    await user.selectOptions(screen.getByLabelText(/Pedido/), 'o1')
    await user.click(screen.getByRole('button', { name: 'Gerar OS' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(date).toHaveValue('2026-02-10')
  })
})

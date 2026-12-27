import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Customers } from '../../src/pages/customers'
import { Production } from '../../src/pages/production'
import { Products } from '../../src/pages/products'
import { customer, fakeApi, refuse, renderPage } from './fake-api'

const product = {
  id: 'p1',
  name: 'Armário',
  defaultSalePrice: 100,
  isActive: true,
  createdAt: '2026-01-05T15:00:00.000Z',
  parts: [{ id: 'pp1', name: 'Porta', quantity: 2 }],
}

describe('exclusão recusada pelo servidor', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  it('cliente com pedido: mostra a mensagem do 409', async () => {
    const message = 'Não é possível excluir o cliente porque ele possui pedidos ou ordens de serviço.'
    fakeApi({ 'GET /api/customers': [customer], 'DELETE /api/customers/c1': refuse(409, message) })
    renderPage(<Customers />)

    const line = (await screen.findByText('Amanda', { selector: 'td, td *' })).closest('tr')!
    const user = userEvent.setup()
    await user.click(within(line).getByRole('button', { name: 'Mais opções' }))
    await user.click(screen.getByRole('menuitem', { name: 'Excluir' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('produto com produção: mostra a mensagem do 409', async () => {
    const message = 'Não é possível excluir o produto porque ele possui produção planejada.'
    fakeApi({ 'GET /api/products': [product], 'DELETE /api/products/p1': refuse(409, message) })
    renderPage(<Products />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Mais opções' }))
    await user.click(screen.getByRole('menuitem', { name: 'Remover produto' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('planejamento: mostra a mensagem do servidor', async () => {
    const message = 'Planejamento não encontrado.'
    const schedule = { id: 's1', productId: 'p1', product, scheduledDate: '2026-02-10', quantity: 1, status: 0, parts: [] }
    fakeApi({ 'GET /api/productionSchedules': [schedule], 'DELETE /api/productionSchedules/s1': refuse(404, message) })
    renderPage(<Production />)

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Remover do plano' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Expenses } from '../../src/pages/expenses'
import { expense, fakeApi, refuse, renderPage, setNow } from './fake-api'

const row = async () => (await screen.findByText('Compra de MDF', { selector: 'td' })).closest('tr')!

const open = (expenseDate: string, routes: Record<string, unknown> = {}) => {
  const sent = fakeApi({ 'GET /api/expenses': [expense({ expenseDate })], ...routes })
  renderPage(<Expenses />)
  return sent
}

describe('Despesas (America/Sao_Paulo)', () => {
  beforeEach(() => {
    setNow('2026-02-15T12:00:00-03:00')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['2026-02-01', '01/02/2026'],
    ['2026-02-28', '28/02/2026'],
  ])('mostra a despesa de %s como %s', async (expenseDate, shown) => {
    open(expenseDate)

    expect(within(await row()).getByText(shown)).toBeInTheDocument()
  })

  it('editar sem mexer na data envia a mesma data, em YYYY-MM-DD', async () => {
    const sent = open('2026-02-01', { 'PUT /api/expenses/e1': expense() })
    const user = userEvent.setup()

    await user.click(within(await row()).getByRole('button', { name: 'Editar' }))
    expect(screen.getByLabelText('Data*')).toHaveValue('2026-02-01')
    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))

    await waitFor(() => expect(sent.find((r) => r.method === 'PUT')?.body?.expenseDate).toBe('2026-02-01'))
  })

  it('cadastra enviando a data escolhida em YYYY-MM-DD', async () => {
    const sent = open('2026-02-01', { 'POST /api/expenses': expense() })
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /Nova despesa/ }))
    await user.type(screen.getByLabelText('Descrição*'), 'Frete')
    await user.clear(screen.getByLabelText('Valor*'))
    await user.type(screen.getByLabelText('Valor*'), '50')
    await user.type(screen.getByLabelText('Data*'), '2026-02-28')
    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))

    await waitFor(() => expect(sent.find((r) => r.method === 'POST')?.body?.expenseDate).toBe('2026-02-28'))
  })

  it('mostra a mensagem do servidor quando a exclusão é recusada', async () => {
    const message = 'Despesa não encontrada.'
    open('2026-02-01', { 'DELETE /api/expenses/e1': refuse(404, message) })
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    await userEvent.setup().click(within(await row()).getByRole('button', { name: 'Excluir' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})

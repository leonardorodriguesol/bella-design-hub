import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Expenses } from '../../src/pages/expenses'
import { expense, fakeApi, refuse, renderPage, renderRoutes, setNow } from './fake-api'

const row = async () => (await screen.findByText('Compra de MDF', { selector: 'td, td *' })).closest('tr')!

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

    const user = userEvent.setup()
    await user.click(within(await row()).getByRole('button', { name: 'Mais opções' }))
    await user.click(screen.getByRole('menuitem', { name: 'Excluir' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})

type Params = { startDate?: string; endDate?: string; category?: number }

const list = [
  expense({ id: 'e1', description: 'Compra de MDF', amount: 100.1, category: 0, notes: 'Chapa branca de 18 mm' }),
  expense({ id: 'e2', description: 'Cola', amount: 0.2, category: 0 }),
  expense({ id: 'e3', description: 'Frete', amount: 40, category: 2 }),
  expense({ id: 'e4', description: 'Parafusos', amount: 7.05, category: 0, expenseDate: '2026-01-20' }),
]

const filtered = ({ params }: { params?: Params }) =>
  list.filter(
    (item) =>
      item.expenseDate >= params!.startDate! &&
      item.expenseDate <= params!.endDate! &&
      (params!.category === undefined || item.category === params!.category),
  )

const topBar = () => screen.getByRole('heading', { level: 1 }).parentElement!
const tableFoot = () => screen.getByRole('table').querySelector('tfoot')

describe('Despesas: lista, mês e totais', () => {
  beforeEach(() => {
    setNow('2026-02-15T12:00:00-03:00')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('mostra a observação embaixo da descrição', async () => {
    fakeApi({ 'GET /api/expenses': filtered })
    renderPage(<Expenses />)

    expect(within(await row()).getByText('Chapa branca de 18 mm')).toBeInTheDocument()
  })

  it('o total do topo e o do pé são a soma do mês e da categoria mostrados', async () => {
    fakeApi({ 'GET /api/expenses': filtered })
    renderRoutes('/expenses')
    await row()

    expect(tableFoot()).toHaveTextContent(/R\$\s140,30/)
    expect(topBar()).toHaveTextContent(/R\$\s140,30 em fevereiro/)

    await userEvent.setup().selectOptions(screen.getByLabelText('Categoria'), 'Materials')

    await waitFor(() => expect(tableFoot()).toHaveTextContent(/R\$\s100,30/))
    expect(topBar()).toHaveTextContent(/R\$\s100,30 em fevereiro, só Materiais/)
    expect(screen.queryByText('Frete')).not.toBeInTheDocument()
  })

  it('as setas atravessam a virada de ano', async () => {
    fakeApi({ 'GET /api/expenses': filtered })
    renderPage(<Expenses />)
    const user = userEvent.setup()
    const field = screen.getByLabelText('Mês')

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(field).toHaveValue('2026-01')
    expect(await screen.findByText('Parafusos')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(field).toHaveValue('2025-12')

    await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
    expect(field).toHaveValue('2026-01')
  })

  it('apagar o campo do mês mantém o mês e a lista', async () => {
    const sent = fakeApi({ 'GET /api/expenses': filtered })
    renderPage(<Expenses />)
    await row()
    const requests = sent.length

    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '' } })

    expect(screen.getByLabelText('Mês')).toHaveValue('2026-02')
    expect(screen.getByText('Compra de MDF')).toBeInTheDocument()
    expect(sent).toHaveLength(requests)
  })

  it.each([
    ['carga', () => new Promise(() => {}), 'Carregando despesas...'],
    ['falha', refuse(500, 'Falhou.'), 'Não foi possível carregar as despesas.'],
  ])('em %s, nenhum total aparece como R$ 0,00', async (_name, route, shown) => {
    fakeApi({ 'GET /api/expenses': route })
    renderRoutes('/expenses')

    expect(await screen.findByText(shown)).toBeInTheDocument()
    expect(tableFoot()).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/R\$\s0,00/)
  })
})

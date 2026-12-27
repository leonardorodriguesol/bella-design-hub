import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Customers } from '../../src/pages/customers'
import { Expenses } from '../../src/pages/expenses'
import { Finance } from '../../src/pages/finance'
import { Orders } from '../../src/pages/orders'
import { Production } from '../../src/pages/production'
import { customer, expense, fakeApi, order, product, refuse, renderPage, schedule, setNow } from './fake-api'

const rowOf = async (text: string) => (await screen.findByText(text, { selector: 'td' })).closest('tr')!
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)))

describe('item 12: cliente sem e-mail', () => {
  it('é aceito no cadastro; e-mail inválido continua recusado', async () => {
    const sent = fakeApi({ 'POST /api/customers': customer })
    renderPage(<Customers />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Adicionar cliente' }))
    await user.type(screen.getByPlaceholderText('Cliente Exemplo'), 'Carlos')
    await user.type(screen.getByPlaceholderText('contato@cliente.com'), 'carlos@')
    await user.click(screen.getByRole('button', { name: 'Salvar cliente' }))
    await settle()
    expect(sent.some((r) => r.method === 'POST')).toBe(false)

    await user.clear(screen.getByPlaceholderText('contato@cliente.com'))
    await user.click(screen.getByRole('button', { name: 'Salvar cliente' }))

    await waitFor(() => expect(sent.find((r) => r.method === 'POST')?.body).toMatchObject({ name: 'Carlos' }))
    expect(sent.find((r) => r.method === 'POST')?.body?.email ?? null).toBeNull()
  })

  it('permite apagar o e-mail ao editar', async () => {
    const withEmail = { ...customer, email: 'amanda@exemplo.com' }
    const sent = fakeApi({ 'GET /api/customers': [withEmail], 'PUT /api/customers/c1': customer })
    renderPage(<Customers />)
    const user = userEvent.setup()

    await user.click(within(await rowOf('Amanda')).getByRole('button', { name: 'Editar' }))
    await user.clear(screen.getByPlaceholderText('contato@cliente.com'))
    await user.click(screen.getByRole('button', { name: 'Salvar cliente' }))

    await waitFor(() => expect(sent.some((r) => r.method === 'PUT')).toBe(true))
    expect(sent.find((r) => r.method === 'PUT')?.body?.email ?? null).toBeNull()
  })
})

describe('item 13: cliente do pedido na edição', () => {
  it('fica bloqueado, e o pedido ainda pode ser salvo', async () => {
    const sent = fakeApi({ 'GET /api/customers': [customer], 'GET /api/orders': [order()], 'PUT /api/orders/o1': order() })
    renderPage(<Orders />)
    const user = userEvent.setup()

    await user.click(within(await rowOf('PED-1')).getByRole('button', { name: 'Editar' }))
    expect(screen.getByLabelText('Cliente*')).toBeDisabled()
    expect(screen.getByLabelText('Cliente*')).toHaveValue('c1')
    await user.click(screen.getByRole('button', { name: 'Salvar pedido' }))

    await waitFor(() => expect(sent.some((r) => r.method === 'PUT')).toBe(true))
  })
})

describe('item 14: meses fora dos últimos 12', () => {
  beforeEach(() => {
    setNow('2026-02-15T12:00:00-03:00')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const months = [
    ['2 anos atrás', '2024-02', '2024-02-10', '2024-02-29'],
    ['mês que vem', '2026-03', '2026-03-10', '2026-03-31'],
  ]

  it.each(months)('despesas: abre e edita o mês de %s', async (_name, month, date, lastDay) => {
    const old = expense({ expenseDate: date })
    fakeApi({
      'GET /api/expenses': (config: { params?: { startDate?: string; endDate?: string } }) =>
        config.params?.startDate === `${month}-01` && config.params?.endDate === lastDay ? [old] : [],
    })
    renderPage(<Expenses />)
    const field = screen.getByLabelText('Mês')
    expect(field).toHaveAttribute('type', 'month')

    fireEvent.change(field, { target: { value: month } })
    await userEvent.setup().click(within(await rowOf('Compra de MDF')).getByRole('button', { name: 'Editar' }))

    expect(screen.getByLabelText('Data*')).toHaveValue(date)
  })

  it.each(months)('financeiro: mostra o mês de %s', async (_name, month, date) => {
    fakeApi({ 'GET /api/expenses': [expense({ expenseDate: date, amount: 77 })] })
    renderPage(<Finance />)
    const field = screen.getByLabelText('Período')
    expect(field).toHaveAttribute('type', 'month')

    fireEvent.change(field, { target: { value: month } })

    expect(await screen.findByText(/R\$\s77,00 em despesas/)).toBeInTheDocument()
  })
})

describe('item 15: quantidade fracionada', () => {
  const warning = /inteir/i

  it('pedido: avisa em português e não envia', async () => {
    const sent = fakeApi({ 'GET /api/customers': [customer], 'GET /api/orders': [order()] })
    renderPage(<Orders />)
    const user = userEvent.setup()

    await user.click(within(await rowOf('PED-1')).getByRole('button', { name: 'Editar' }))
    await user.clear(screen.getByLabelText('Quantidade'))
    await user.type(screen.getByLabelText('Quantidade'), '1.5')
    await user.click(screen.getByRole('button', { name: 'Salvar pedido' }))

    expect(await screen.findByText(warning)).toBeInTheDocument()
    expect(sent.some((r) => r.method === 'PUT')).toBe(false)
  })

  it('produto: avisa em português e não envia', async () => {
    const sent = fakeApi({ 'GET /api/products': [product()] })
    renderPage(<Production />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Ver catálogo' }))
    await user.click(await screen.findByRole('button', { name: 'Editar produto' }))
    // o outro campo "Quantidade" é o do planejamento
    const field = screen.getAllByLabelText('Quantidade')[1]
    await user.clear(field)
    await user.type(field, '1.5')
    await user.click(screen.getByRole('button', { name: 'Salvar produto' }))

    expect(await screen.findByText(warning)).toBeInTheDocument()
    expect(sent.some((r) => r.method === 'PUT')).toBe(false)
  })

  it('planejamento: avisa em português e não envia', async () => {
    const sent = fakeApi({ 'GET /api/products': [product()] })
    renderPage(<Production />)
    const user = userEvent.setup()

    await screen.findByRole('option', { name: 'Armário' })
    await user.selectOptions(screen.getByLabelText('Produto'), 'p1')
    fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: '1.5' } })
    await user.click(screen.getByRole('button', { name: 'Adicionar ao plano' }))

    expect(await screen.findByText(warning)).toBeInTheDocument()
    expect(sent.some((r) => r.method === 'POST')).toBe(false)
  })
})

describe('item 16: mensagem do servidor em clientes', () => {
  const message = 'Informe um e-mail com até 150 caracteres.'
  // a mensagem da página fica atrás do modal: a que vale é a de dentro dele
  const modal = (title: string) => within(screen.getByRole('heading', { name: title }).closest<HTMLElement>('div.rounded-3xl')!)

  it('ao criar', async () => {
    fakeApi({ 'POST /api/customers': refuse(400, message) })
    renderPage(<Customers />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Adicionar cliente' }))
    await user.type(screen.getByPlaceholderText('Cliente Exemplo'), 'Carlos')
    await user.type(screen.getByPlaceholderText('contato@cliente.com'), 'c@d.com')
    await user.click(screen.getByRole('button', { name: 'Salvar cliente' }))

    expect(await modal('Adicionar cliente').findByText(message)).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Cliente Exemplo')).toHaveValue('Carlos')

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await user.click(screen.getByRole('button', { name: 'Adicionar cliente' }))
    expect(modal('Adicionar cliente').queryByText(message)).not.toBeInTheDocument()
  })

  it('ao editar', async () => {
    fakeApi({
      'GET /api/customers': [{ ...customer, email: 'a@b.com' }],
      'PUT /api/customers/c1': refuse(400, message),
    })
    renderPage(<Customers />)
    const user = userEvent.setup()

    await user.click(within(await rowOf('Amanda')).getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('button', { name: 'Salvar cliente' }))

    expect(await modal('Amanda').findByText(message)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await user.click(within(await rowOf('Amanda')).getByRole('button', { name: 'Editar' }))
    expect(modal('Amanda').queryByText(message)).not.toBeInTheDocument()
  })
})

describe('item 18: peças com o mesmo nome', () => {
  it('não repetem a chave do React no catálogo, no plano e na impressão', async () => {
    const errors = vi.spyOn(console, 'error')
    const parts = [
      { id: 'a', name: 'Lateral', quantity: 1 },
      { id: 'b', name: 'Lateral', quantity: 3 },
    ]
    fakeApi({
      'GET /api/products': [product({ parts })],
      'GET /api/productionSchedules': [schedule({ parts })],
    })
    renderPage(<Production />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Ver peças' }))
    await user.click(screen.getByRole('button', { name: 'Ver catálogo' }))
    const catalog = screen.getByText('Produtos e peças').closest<HTMLElement>('div.relative')!
    await user.click(await within(catalog).findByRole('button', { name: 'Ver peças' }))

    expect(errors.mock.calls.filter(([text]) => String(text).includes('same key'))).toEqual([])
  })
})

describe('item 19: texto da impressão do plano', () => {
  it('diz "Produtos planejados"', async () => {
    fakeApi({ 'GET /api/productionSchedules': [schedule()] })
    renderPage(<Production />)

    expect(await screen.findByText('Produtos planejados')).toBeInTheDocument()
  })
})

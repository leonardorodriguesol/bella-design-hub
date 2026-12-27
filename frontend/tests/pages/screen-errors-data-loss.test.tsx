import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Customers } from '../../src/pages/customers'
import { Expenses } from '../../src/pages/expenses'
import { Orders } from '../../src/pages/orders'
import { Production } from '../../src/pages/production'
import { Products } from '../../src/pages/products'
import { ServiceOrders } from '../../src/pages/service-orders'
import { createQueryClient } from '../test-utils'
import { customer, expense, fakeApi, order, product, refuse, renderPage, schedule } from './fake-api'

type User = ReturnType<typeof userEvent.setup>

const message = 'O servidor recusou a gravação.'
const refused = () => screen.findAllByText(message)
const rowOf = async (text: string) => (await screen.findByText(text, { selector: 'td, td *' })).closest('tr')!

const type = async (user: User, field: HTMLElement, value: string) => {
  await user.clear(field)
  await user.type(field, value)
}

describe('item 1: erro ao salvar não limpa o que foi digitado', () => {
  it('novo pedido', async () => {
    fakeApi({ 'GET /api/customers': [customer], 'POST /api/orders': refuse(400, message) })
    renderPage(<Orders />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Novo pedido' }))
    await user.selectOptions(await screen.findByLabelText('Cliente*'), 'c1')
    await user.type(screen.getByLabelText('Descrição'), 'Estante sob medida')
    await type(user, screen.getByLabelText('Valor unitário'), '250')
    await user.click(screen.getByRole('button', { name: 'Salvar pedido' }))
    await refused()

    expect(screen.getByLabelText('Cliente*')).toHaveValue('c1')
    expect(screen.getByLabelText('Descrição')).toHaveValue('Estante sob medida')
    expect(screen.getByLabelText('Valor unitário')).toHaveValue(250)
  })

  it('nova despesa', async () => {
    fakeApi({ 'POST /api/expenses': refuse(400, message) })
    renderPage(<Expenses />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Nova despesa' }))
    await user.type(screen.getByLabelText('Descrição*'), 'Frete')
    await type(user, screen.getByLabelText('Valor*'), '50')
    await user.type(screen.getByLabelText('Data*'), '2026-02-10')
    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))
    await refused()

    expect(screen.getByLabelText('Descrição*')).toHaveValue('Frete')
    expect(screen.getByLabelText('Valor*')).toHaveValue(50)
    expect(screen.getByLabelText('Data*')).toHaveValue('2026-02-10')
  })

  it('novo produto', async () => {
    fakeApi({ 'POST /api/products': refuse(400, message) })
    renderPage(<Products />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Novo produto' }))
    await user.type(screen.getByLabelText('Nome*'), 'Bancada')
    await type(user, screen.getByLabelText('Preço padrão*'), '900')
    await user.type(screen.getByLabelText('Nome'), 'Tampo')
    await user.click(screen.getByRole('button', { name: 'Salvar produto' }))
    await refused()

    expect(screen.getByLabelText('Nome*')).toHaveValue('Bancada')
    expect(screen.getByLabelText('Preço padrão*')).toHaveValue(900)
    expect(screen.getByLabelText('Nome')).toHaveValue('Tampo')
  })

  it('nova ordem de serviço', async () => {
    fakeApi({
      'GET /api/customers': [customer],
      'GET /api/orders': [order()],
      'POST /api/serviceOrders': refuse(400, message),
    })
    renderPage(<ServiceOrders />)
    const user = userEvent.setup()

    const openButton = screen.getByRole('button', { name: 'Nova ordem de serviço' })
    await waitFor(() => expect(openButton).toBeEnabled())
    await user.click(openButton)
    await user.selectOptions(await screen.findByLabelText('Cliente*'), 'c1')
    await user.selectOptions(screen.getByLabelText('Pedido*'), 'o1')
    await user.type(screen.getByLabelText('Observações'), 'Entregar à tarde')
    await user.click(screen.getByRole('button', { name: 'Gerar OS' }))
    await refused()

    expect(screen.getByLabelText('Cliente*')).toHaveValue('c1')
    expect(screen.getByLabelText('Pedido*')).toHaveValue('o1')
    expect(screen.getByLabelText('Observações')).toHaveValue('Entregar à tarde')
  })

  it('planejamento de produção', async () => {
    fakeApi({ 'GET /api/products': [product()], 'POST /api/productionSchedules': refuse(400, message) })
    renderPage(<Production />)
    const user = userEvent.setup()

    await screen.findByRole('option', { name: 'Armário' })
    await user.selectOptions(screen.getByLabelText('Produto'), 'p1')
    // selecionar tudo e digitar: o campo não aceita ficar vazio
    await user.type(screen.getByLabelText('Quantidade'), '5', { initialSelectionStart: 0, initialSelectionEnd: 1 })
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    await refused()

    expect(screen.getByLabelText('Produto')).toHaveValue('p1')
    expect(screen.getByLabelText('Quantidade')).toHaveValue(5)
  })
})

interface EditCase {
  name: string
  page: ReactElement
  listRoute: string
  record: Record<string, unknown>
  another: Record<string, unknown>
  anotherText: string
  putRoute: string
  deleteRoute: string
  removed: string
  remove: (user: User) => Promise<void>
  edit: (user: User) => Promise<void>
  field: () => HTMLElement
  save: string
}

const inRow = (text: string, button: string) => async (user: User) => {
  await user.click(within(await rowOf(text)).getByRole('button', { name: button }))
}

const inMenu = (text: string, option: string) => async (user: User) => {
  await user.click(within((await screen.findByText(text)).closest('tr')!).getByRole('button', { name: 'Mais opções' }))
  await user.click(screen.getByRole('menuitem', { name: option }))
}

const editProduct = async (user: User) => {
  await user.click(await screen.findByRole('button', { name: 'Editar produto' }))
}

const editCases: EditCase[] = [
  {
    name: 'cliente',
    page: <Customers />,
    listRoute: 'GET /api/customers',
    // com e-mail, para não esbarrar no item 12
    record: { ...customer, email: 'a@b.com' },
    another: { ...customer, id: 'c2', name: 'Bruno' },
    anotherText: 'Bruno',
    putRoute: 'PUT /api/customers/c1',
    deleteRoute: 'DELETE /api/customers/c1',
    removed: 'Cliente removido com sucesso!',
    remove: inMenu('Amanda', 'Excluir'),
    edit: inRow('Amanda', 'Editar'),
    field: () => screen.getByPlaceholderText('Cliente Exemplo'),
    save: 'Salvar cliente',
  },
  {
    name: 'pedido',
    page: <Orders />,
    listRoute: 'GET /api/orders',
    record: order(),
    another: order({ id: 'o2', code: 'PED-2' }),
    anotherText: 'PED-2',
    putRoute: 'PUT /api/orders/o1',
    deleteRoute: 'DELETE /api/orders/o1',
    removed: 'Pedido removido com sucesso!',
    remove: inMenu('PED-1', 'Excluir'),
    edit: inRow('PED-1', 'Editar'),
    field: () => screen.getByLabelText('Descrição'),
    save: 'Salvar pedido',
  },
  {
    name: 'despesa',
    page: <Expenses />,
    listRoute: 'GET /api/expenses',
    record: expense(),
    another: expense({ id: 'e2', description: 'Cola' }),
    anotherText: 'Cola',
    putRoute: 'PUT /api/expenses/e1',
    deleteRoute: 'DELETE /api/expenses/e1',
    removed: 'Despesa removida com sucesso!',
    remove: inMenu('Compra de MDF', 'Excluir'),
    edit: inRow('Compra de MDF', 'Editar'),
    field: () => screen.getByLabelText('Descrição*'),
    save: 'Salvar despesa',
  },
  {
    name: 'produto',
    page: <Products />,
    listRoute: 'GET /api/products',
    record: product(),
    another: product({ id: 'p2', name: 'Mesa' }),
    anotherText: 'Mesa',
    putRoute: 'PUT /api/products/p1',
    deleteRoute: 'DELETE /api/products/p1',
    removed: 'Produto removido!',
    remove: inMenu('Armário', 'Remover produto'),
    edit: editProduct,
    field: () => screen.getByLabelText('Nome*'),
    save: 'Salvar produto',
  },
]

describe('item 2: a edição não volta sozinha aos valores antigos', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each(editCases)('$name: quando o servidor recusa a edição', async (c) => {
    fakeApi({ [c.listRoute]: [c.record], [c.putRoute]: refuse(400, message) })
    renderPage(c.page)
    const user = userEvent.setup()

    await c.edit(user)
    await type(user, c.field(), 'Texto novo')
    await user.click(screen.getByRole('button', { name: c.save }))
    // o cliente hoje troca a mensagem do servidor por uma genérica (item 16)
    await screen.findAllByText(/O servidor recusou|Erro ao atualizar/)

    expect(c.field()).toHaveValue('Texto novo')
  })

  it.each(editCases)('$name: quando uma mensagem some', async (c) => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fakeApi({ [c.listRoute]: [c.record], [c.deleteRoute]: {} })
    renderPage(c.page)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    await c.remove(user)
    await screen.findByText(c.removed)
    await c.edit(user)
    await type(user, c.field(), 'Texto novo')
    await act(() => vi.advanceTimersByTimeAsync(4500))
    expect(screen.queryByText(c.removed)).not.toBeInTheDocument()

    expect(c.field()).toHaveValue('Texto novo')
  })

  it.each(editCases)('$name: quando a lista é recarregada', async (c) => {
    const list = [c.record]
    fakeApi({ [c.listRoute]: () => [...list] })
    const queryClient = createQueryClient()
    render(<MemoryRouter><QueryClientProvider client={queryClient}>{c.page}</QueryClientProvider></MemoryRouter>)
    const user = userEvent.setup()

    await c.edit(user)
    await type(user, c.field(), 'Texto novo')
    list.push(c.another)
    await act(() => queryClient.invalidateQueries())
    // só confere depois que a lista nova chegou à tela
    await screen.findByText(c.anotherText)

    expect(c.field()).toHaveValue('Texto novo')
  })

  it('ordem de serviço: quando o servidor recusa a edição', async () => {
    const serviceOrder = {
      id: 'os1',
      orderId: 'o1',
      customerId: 'c1',
      scheduledDate: '2026-02-01',
      status: 0,
      createdAt: '2026-01-10T15:00:00.000Z',
      order: order(),
      customer,
      items: [],
    }
    fakeApi({
      'GET /api/customers': [customer],
      'GET /api/orders': [order()],
      'GET /api/serviceOrders': [serviceOrder],
      'PUT /api/serviceOrders/os1': refuse(400, message),
    })
    renderPage(<ServiceOrders />)
    const user = userEvent.setup()

    await user.click(within(await rowOf('PED-1')).getByRole('button', { name: 'Editar' }))
    await user.type(await screen.findByLabelText('Observações'), 'Texto novo')
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await refused()

    expect(screen.getByLabelText('Observações')).toHaveValue('Texto novo')
  })
})

describe('item 3: medidas das peças', () => {
  const measured = product({ parts: [{ id: 'pp1', productId: 'p1', name: 'Lateral', measurements: '50 cm', quantity: 2 }] })

  const openEdit = async () => {
    const sent = fakeApi({ 'GET /api/products': [measured], 'PUT /api/products/p1': measured })
    renderPage(<Products />)
    const user = userEvent.setup()
    await editProduct(user)
    return { sent, user }
  }

  const savedPart = async (sent: ReturnType<typeof fakeApi>) => {
    await waitFor(() => expect(sent.some((r) => r.method === 'PUT')).toBe(true))
    return (sent.find((r) => r.method === 'PUT')!.body!.parts as Record<string, unknown>[])[0]
  }

  it('continuam quando edito só o preço', async () => {
    const { sent, user } = await openEdit()

    await type(user, screen.getByLabelText('Preço padrão*'), '120')
    await user.click(screen.getByRole('button', { name: 'Salvar produto' }))

    expect(await savedPart(sent)).toMatchObject({ measurements: '50 cm' })
  })

  it('são gravadas quando altero', async () => {
    const { sent, user } = await openEdit()

    await type(user, screen.getByLabelText(/Medidas/), '70 x 30 cm')
    await user.click(screen.getByRole('button', { name: 'Salvar produto' }))

    expect(await savedPart(sent)).toMatchObject({ measurements: '70 x 30 cm' })
  })

  it('não passam de 200 caracteres', async () => {
    const { sent, user } = await openEdit()

    await user.clear(screen.getByLabelText(/Medidas/))
    await user.click(screen.getByLabelText(/Medidas/))
    await user.paste('x'.repeat(201))
    await user.click(screen.getByRole('button', { name: 'Salvar produto' }))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))

    for (const request of sent.filter((r) => r.method === 'PUT')) {
      const [part] = request.body!.parts as { measurements: string }[]
      expect(part.measurements.length).toBeLessThanOrEqual(200)
    }
  })

  it('aparecem no catálogo, no plano do dia e na impressão', async () => {
    const planned = schedule({ product: measured, parts: measured.parts })
    fakeApi({ 'GET /api/products': [measured], 'GET /api/productionSchedules': [planned] })
    const { unmount } = renderPage(<Production />)
    const user = userEvent.setup()
    const print = () => document.querySelector<HTMLElement>('.print-only')!

    await user.click(await screen.findByRole('button', { name: 'Ver peças' }))
    const plan = screen.getByRole('region', { name: 'Produtos do dia' })
    expect(plan).toHaveTextContent('50 cm')
    expect(print()).toHaveTextContent('50 cm')

    unmount()
    renderPage(<Products />)
    await user.click(await screen.findByRole('button', { name: 'Ver peças' }))
    expect(screen.getByText('Lateral').closest('tr')).toHaveTextContent('50 cm')
  })
})

describe('item 4: produto inativo em pedido antigo', () => {
  it('continua ligado ao item quando edito só a data', async () => {
    const old = order({
      items: [{ id: 'i1', orderId: 'o1', productId: 'p1', description: 'Armário', quantity: 1, unitPrice: 100, total: 100 }],
    })
    const sent = fakeApi({
      'GET /api/customers': [customer],
      'GET /api/orders': [old],
      'GET /api/products': [product({ isActive: false }), product({ id: 'p2', name: 'Mesa', isActive: false })],
      'PUT /api/orders/o1': old,
    })
    renderPage(<Orders />)
    const user = userEvent.setup()

    await inRow('PED-1', 'Editar')(user)
    expect(screen.getByRole('option', { name: 'Armário (inativo)' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Mesa/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Produto')).toHaveValue('p1')

    await user.type(screen.getByLabelText('Data de entrega'), '2026-03-10')
    await user.click(screen.getByRole('button', { name: 'Salvar pedido' }))

    await waitFor(() => expect(sent.some((r) => r.method === 'PUT')).toBe(true))
    expect(sent.find((r) => r.method === 'PUT')!.body!.items).toEqual([expect.objectContaining({ productId: 'p1' })])
  })
})

import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { queryClient } from '../../src/lib/queryClient'
import { Customers } from '../../src/pages/customers'
import { Expenses } from '../../src/pages/expenses'
import { Finance } from '../../src/pages/finance'
import { Orders } from '../../src/pages/orders'
import { Production } from '../../src/pages/production'
import { Products } from '../../src/pages/products'
import { ServiceOrders } from '../../src/pages/service-orders'
import { customer, expense, fakeApi, order, product, refuse, renderPage, renderRoutes, schedule, setNow } from './fake-api'

const rowOf = async (text: string) => (await screen.findByText(text, { selector: 'td, td *' })).closest('tr')!

afterEach(() => {
  vi.useRealTimers()
})

describe('item 5: pedido cancelado', () => {
  it('nos detalhes mostra só "Cancelado", sem atraso nem etapas concluídas', async () => {
    setNow('2026-02-10T12:00:00-03:00')
    fakeApi({ 'GET /api/customers': [customer], 'GET /api/orders': [order({ status: 4, deliveryDate: '2026-02-01' })] })
    renderPage(<Orders />)

    const user = userEvent.setup()
    await user.click(within(await rowOf('PED-1')).getByRole('button', { name: 'Mais opções' }))
    await user.click(screen.getByRole('menuitem', { name: 'Detalhes' }))
    const card = within(screen.getByRole('dialog'))

    expect(card.getAllByText('Cancelado').length).toBeGreaterThan(0)
    for (const step of ['Pendente', 'Produção', 'Enviado', 'Entregue', 'Atrasado']) {
      expect(card.queryByText(step)).not.toBeInTheDocument()
    }
  })
})

describe('item 6: total de peças do dia', () => {
  const totalRows = async (second: string) => {
    const part = (id: string, measurements: string) => ({ id, name: 'Lateral', measurements, quantity: 2 })
    fakeApi({
      'GET /api/productionSchedules': [
        schedule({ parts: [part('a', '50 cm')] }),
        schedule({ id: 's2', parts: [part('b', second)] }),
      ],
    })
    renderPage(<Production />)
    await screen.findByText('Lista total de peças')
    const section = screen.getByText('Lista total de peças').parentElement!
    // sem o cabeçalho
    return within(section).getAllByRole('row', { hidden: true }).slice(1)
  }

  it('separa medidas diferentes', async () => {
    const rows = await totalRows('70 cm')

    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent(/Lateral.*50 cm.*2$/)
    expect(rows[1]).toHaveTextContent(/Lateral.*70 cm.*2$/)
  })

  it('soma medidas iguais em uma linha que mostra a medida', async () => {
    const rows = await totalRows('50 cm')

    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent(/Lateral.*50 cm.*4$/)
  })
})

describe('item 7: financeiro com falha na busca', () => {
  beforeEach(() => {
    setNow('2026-02-15T12:00:00-03:00')
  })

  it.each([
    ['pedidos', { 'GET /api/orders': refuse(500, 'Falhou.'), 'GET /api/expenses': [expense()] }],
    [
      'despesas',
      { 'GET /api/orders': [order({ status: 3, deliveryDate: '2026-02-01' })], 'GET /api/expenses': refuse(500, 'Falhou.') },
    ],
  ])('falha em %s: mostra erro, e não zero', async (_name, routes) => {
    fakeApi(routes)
    renderPage(<Finance />)

    expect(await screen.findByText(/não foi possível|erro|falhou/i)).toBeInTheDocument()
    expect(screen.queryByText(/R\$\s0,00/)).not.toBeInTheDocument()
  })
})

describe('item 8: contador com o filtro Atrasado', () => {
  it('conta só os pedidos exibidos', async () => {
    setNow('2026-02-10T12:00:00-03:00')
    fakeApi({
      'GET /api/orders': [
        order({ code: 'ATRASADO', deliveryDate: '2026-02-09' }),
        order({ id: 'o2', code: 'HOJE', deliveryDate: '2026-02-10' }),
        order({ id: 'o3', code: 'FUTURO', deliveryDate: '2026-02-20' }),
      ],
    })
    renderRoutes('/orders')
    await rowOf('ATRASADO')

    const tabs = within(screen.getByRole('group', { name: 'Filtrar por status' }))
    await userEvent.setup().click(tabs.getByRole('button', { name: /^Atrasados\s*1$/ }))

    expect(screen.getByRole('heading', { level: 1 }).parentElement).toHaveTextContent(/1 pedido$/)
  })
})

describe('item 9: telas desatualizadas depois de editar', () => {
  afterEach(() => {
    queryClient.clear()
  })

  // usa o cliente de cache do programa, que considera os dados novos por 30 s
  const show = (page: ReactElement) => render(<MemoryRouter><QueryClientProvider client={queryClient}>{page}</QueryClientProvider></MemoryRouter>)

  it('as OS mostram os dados atuais depois de editar um pedido', async () => {
    let code = 'PED-1'
    fakeApi({
      'GET /api/customers': [customer],
      'GET /api/orders': () => [order({ code })],
      'GET /api/serviceOrders': () => [
        {
          id: 'os1',
          orderId: 'o1',
          customerId: 'c1',
          scheduledDate: '2026-02-01',
          status: 0,
          createdAt: '2026-01-10T15:00:00.000Z',
          order: order({ code }),
          customer,
          items: [],
        },
      ],
      'PUT /api/orders/o1': () => {
        code = 'PED-1-NOVO'
        return order({ code })
      },
    })
    const user = userEvent.setup()

    const first = show(<ServiceOrders />)
    await rowOf('PED-1')
    first.unmount()

    const orders = show(<Orders />)
    await user.click(within(await rowOf('PED-1')).getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('button', { name: 'Salvar pedido' }))
    await screen.findByText('Pedido atualizado com sucesso!')
    orders.unmount()

    show(<ServiceOrders />)
    expect(await screen.findByText('PED-1-NOVO', { selector: 'td, td *' })).toBeInTheDocument()
  })

  it('as OS mostram o nome atual depois de editar um cliente', async () => {
    let name = 'Amanda'
    const sent = fakeApi({
      'GET /api/customers': () => [{ ...customer, name }],
      'GET /api/serviceOrders': () => [
        {
          id: 'os1',
          orderId: 'o1',
          customerId: 'c1',
          scheduledDate: '2026-02-01',
          status: 0,
          createdAt: '2026-01-10T15:00:00.000Z',
          order: order(),
          customer: { ...customer, name },
          items: [],
        },
      ],
      'PUT /api/customers/c1': () => {
        name = 'Beatriz'
        return { ...customer, name }
      },
    })
    const user = userEvent.setup()

    const first = show(<ServiceOrders />)
    await screen.findByText('Amanda', { selector: 'td, td *' })
    first.unmount()

    const customers = show(<Customers />)
    await user.click(within(await rowOf('Amanda')).getByRole('button', { name: 'Editar' }))
    const field = screen.getByPlaceholderText('Cliente Exemplo')
    await user.clear(field)
    await user.type(field, 'Beatriz')
    // o e-mail vazio hoje barra o cadastro (item 12)
    await user.type(screen.getByPlaceholderText('contato@cliente.com'), 'a@b.com')
    await user.click(screen.getByRole('button', { name: 'Salvar cliente' }))
    await screen.findByText('Cliente atualizado com sucesso!')
    customers.unmount()

    show(<ServiceOrders />)
    expect(await screen.findByText('Beatriz', { selector: 'td, td *' })).toBeInTheDocument()
    // a coluna vem da lista de clientes; a impressão também usa o cliente que vem na OS
    await waitFor(() => expect(sent.filter((r) => r.method === 'GET' && r.url === '/api/serviceOrders')).toHaveLength(2))
  })

  it('o plano do dia mostra o nome atual depois de editar o produto', async () => {
    let name = 'Armário'
    fakeApi({
      'GET /api/products': () => [product({ name })],
      'GET /api/productionSchedules': () => [schedule({ product: product({ name }) })],
      'PUT /api/products/p1': () => {
        name = 'Armário alto'
        return product({ name })
      },
    })
    const user = userEvent.setup()
    const plan = show(<Production />)
    await screen.findByRole('button', { name: 'Ver peças' })
    plan.unmount()

    const catalog = show(<Products />)
    await user.click(await screen.findByRole('button', { name: 'Editar produto' }))
    await user.clear(screen.getByLabelText('Nome*'))
    await user.type(screen.getByLabelText('Nome*'), 'Armário alto')
    await user.click(screen.getByRole('button', { name: 'Salvar produto' }))
    await screen.findByText('Produto atualizado com sucesso!')

    catalog.unmount()

    show(<Production />)
    const dayProducts = screen.getByRole('region', { name: 'Produtos do dia' })
    await waitFor(() => expect(within(dayProducts).getByText('Armário alto')).toBeInTheDocument())
  })
})

describe('item 10: erro antigo no modal de pedidos', () => {
  const message = 'O servidor recusou a gravação.'

  it.each([
    ['criação', 'POST /api/orders', async () => screen.getByRole('button', { name: 'Novo pedido' })],
    ['edição', 'PUT /api/orders/o1', async () => within(await rowOf('PED-1')).getByRole('button', { name: 'Editar' })],
  ])('some ao fechar e abrir de novo (%s)', async (kind, route, opener) => {
    fakeApi({ 'GET /api/customers': [customer], 'GET /api/orders': [order()], [route]: refuse(400, message) })
    renderPage(<Orders />)
    const user = userEvent.setup()
    await rowOf('PED-1')

    await user.click(await opener())
    if (kind === 'criação') {
      await user.selectOptions(screen.getByLabelText('Cliente*'), 'c1')
      await user.type(screen.getByLabelText('Descrição'), 'Estante')
      await user.clear(screen.getByLabelText('Valor unitário'))
      await user.type(screen.getByLabelText('Valor unitário'), '10')
    }
    await user.click(screen.getByRole('button', { name: 'Salvar pedido' }))
    await waitFor(() => expect(screen.getAllByText(message)).toHaveLength(2))

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await user.click(await opener())

    // sobra só o aviso da página; o modal volta limpo
    expect(screen.getAllByText(message)).toHaveLength(1)
  })
})

describe('item 11: mensagem nova dura o tempo dela', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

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

  it.each([
    ['clientes', <Customers />, { 'GET /api/customers': [customer] }, 'Excluir', 'Cliente removido com sucesso!'],
    ['pedidos', <Orders />, { 'GET /api/orders': [order()] }, 'Mais opções', 'Pedido removido com sucesso!'],
    ['despesas', <Expenses />, { 'GET /api/expenses': [expense()] }, 'Excluir', 'Despesa removida com sucesso!'],
    ['produção', <Production />, { 'GET /api/productionSchedules': [schedule()] }, 'Remover do plano', 'Planejamento removido!'],
    [
      'ordens de serviço',
      <ServiceOrders />,
      { 'GET /api/serviceOrders': [serviceOrder] },
      'Mais opções',
      'Ordem de serviço excluída com sucesso!',
    ],
  ])('%s', async (_name, page, routes, button, message) => {
    fakeApi(routes)
    renderPage(page)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    // em pedidos e ordens de serviço, o Excluir fica no menu da linha
    const remove = async () => {
      await user.click(await screen.findByRole('button', { name: button }))
      if (button === 'Mais opções') await user.click(screen.getByRole('menuitem', { name: 'Excluir' }))
    }

    await remove()
    await screen.findByText(message)
    await act(() => vi.advanceTimersByTimeAsync(3000))
    await remove()
    await act(() => vi.advanceTimersByTimeAsync(1500))

    expect(screen.getByText(message)).toBeInTheDocument()
  })
})

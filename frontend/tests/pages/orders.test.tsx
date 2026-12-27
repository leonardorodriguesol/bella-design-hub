import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Orders } from '../../src/pages/orders'
import { customer, fakeApi, order, refuse, renderPage, renderRoutes, setNow } from './fake-api'

const row = async (code: string) => (await screen.findByText(code, { selector: 'td, td *' })).closest('tr')!

const open = (orders: unknown[], routes: Record<string, unknown> = {}, path = '/') => {
  const sent = fakeApi({ 'GET /api/customers': [customer], 'GET /api/orders': orders, ...routes })
  renderPage(<Orders />, path)
  return sent
}

type User = ReturnType<typeof userEvent.setup>

const chooseFromMenu = async (user: User, line: HTMLElement, name: string) => {
  await user.click(within(line).getByRole('button', { name: 'Mais opções' }))
  await user.click(screen.getByRole('menuitem', { name }))
}

const openPanel = async (user: User, code = 'PED-1') => {
  await chooseFromMenu(user, await row(code), 'Detalhes')
  return screen.getByRole('dialog', { name: 'Amanda' })
}

const detail = (panel: HTMLElement, label: string) => within(panel).getByText(label, { selector: 'p' }).parentElement!

const tab = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}\\s*\\d+$`) })

const lineCount = () => screen.queryAllByRole('button', { name: 'Editar' }).length

const serviceOrder = (status = 0) => ({
  id: 'os1',
  orderId: 'o1',
  customerId: 'c1',
  status,
  scheduledDate: '2026-02-01',
  createdAt: '2026-01-10T15:00:00.000Z',
  items: [],
})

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

    const panel = await openPanel(userEvent.setup())
    expect(detail(panel, 'Entrega prevista')).toHaveTextContent(shown)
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

  it('a aba Atrasados deixa de fora o de hoje e o cancelado', async () => {
    setNow('2026-02-10T12:00:00-03:00')
    open([
      order({ id: 'o1', code: 'ONTEM', deliveryDate: '2026-02-09' }),
      order({ id: 'o2', code: 'HOJE', deliveryDate: '2026-02-10' }),
      order({ id: 'o3', code: 'CANCELADO', deliveryDate: '2026-02-09', status: 4 }),
    ])
    await row('ONTEM')

    await userEvent.setup().click(tab('Atrasados'))

    await row('ONTEM')
    expect(screen.queryByText('HOJE', { selector: 'td, td *' })).not.toBeInTheDocument()
    expect(screen.queryByText('CANCELADO', { selector: 'td, td *' })).not.toBeInTheDocument()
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

    await chooseFromMenu(userEvent.setup(), await row('PED-1'), 'Excluir')

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('cada aba tem tantas linhas quanto a contagem, que não muda com a busca', async () => {
    setNow('2026-02-10T12:00:00-03:00')
    open([
      order({ id: 'o1', code: 'PED-1', deliveryDate: '2026-02-09' }),
      order({ id: 'o2', code: 'PED-2' }),
      order({ id: 'o3', code: 'PED-3', status: 1, deliveryDate: '2026-02-09' }),
      order({ id: 'o4', code: 'PED-4', status: 2 }),
      order({ id: 'o5', code: 'PED-5', status: 3 }),
      order({ id: 'o6', code: 'PED-6', status: 4 }),
    ])
    await row('PED-1')
    const user = userEvent.setup()
    const counts = [
      ['Todos', 6],
      ['Pendentes', 2],
      ['Em produção', 1],
      ['Enviados', 1],
      ['Entregues', 1],
      ['Cancelados', 1],
      ['Atrasados', 2],
    ] as const

    for (const [label, count] of counts) {
      await user.click(tab(label))
      expect(tab(label)).toHaveAttribute('aria-pressed', 'true')
      expect(tab(label)).toHaveTextContent(`${label} ${count}`)
      expect(lineCount()).toBe(count)
    }

    await user.type(screen.getByRole('searchbox'), 'nada disso')
    expect(lineCount()).toBe(0)
    for (const [label, count] of counts) expect(tab(label)).toHaveTextContent(`${label} ${count}`)
  })

  it('a busca por cliente ou código, sem acento, vale dentro da aba', async () => {
    fakeApi({
      'GET /api/customers': [customer, { ...customer, id: 'c2', name: 'João' }],
      'GET /api/orders': [
        order({ id: 'o1', code: 'PED-1' }),
        order({ id: 'o2', code: 'PED-2', customerId: 'c2' }),
        order({ id: 'o3', code: 'PED-3', customerId: 'c2', status: 3 }),
      ],
    })
    renderPage(<Orders />)
    await screen.findByRole('button', { name: 'Amanda' })
    const user = userEvent.setup()
    await user.click(tab('Pendentes'))
    const search = screen.getByRole('searchbox')

    await user.type(search, 'JOAO')
    expect(lineCount()).toBe(1)
    await row('PED-2')

    await user.clear(search)
    await user.type(search, 'ped-1')
    expect(lineCount()).toBe(1)
    await row('PED-1')

    await user.clear(search)
    await user.type(search, 'PED-3')
    expect(screen.getByText('Nenhum pedido encontrado para "PED-3".')).toBeInTheDocument()
  })

  it.each([
    ['Overdue', 'Atrasados', 1],
    ['Delivered', 'Entregues', 0],
    ['qualquer', 'Todos', 1],
  ])('o endereço com status=%s abre em %s', async (status, label, lines) => {
    setNow('2026-02-10T12:00:00-03:00')
    open([order({ deliveryDate: '2026-02-09' })], {}, `/orders?status=${status}`)

    await waitFor(() => expect(tab(label)).toHaveAttribute('aria-pressed', 'true'))
    expect(lineCount()).toBe(lines)
  })

  it('new=1 abre o formulário uma vez só', async () => {
    fakeApi({ 'GET /api/customers': [customer], 'GET /api/orders': [order()] })
    const router = renderRoutes('/orders?new=1')
    const user = userEvent.setup()

    const form = await screen.findByRole('dialog', { name: 'Novo pedido' })
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await user.click(within(form).getByRole('button', { name: 'Fechar' }))
    await router.navigate('/customers')
    await screen.findByText('Amanda', { selector: 'td, td *' })
    await router.navigate(-1)

    await row('PED-1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('o painel mostra o pedido inteiro', async () => {
    setNow('2026-02-10T12:00:00-03:00')
    fakeApi({
      'GET /api/customers': [{ ...customer, phone: '11 91234-5678' }],
      'GET /api/orders': [
        order({
          status: 1,
          deliveryDate: '2026-02-09',
          updatedAt: '2026-01-12T15:00:00.000Z',
          totalAmount: 100,
          items: [{ id: 'i1', orderId: 'o1', description: 'Mesa', quantity: 2, unitPrice: 50, total: 100 }],
        }),
      ],
    })
    renderPage(<Orders />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Amanda' }))
    const panel = screen.getByRole('dialog', { name: 'Amanda' })

    expect(panel).toHaveTextContent('PED-1, criado em 10/01/2026')
    expect(detail(panel, 'Status')).toHaveTextContent('Atrasado')
    expect(detail(panel, 'Entrega prevista')).toHaveTextContent('09/02/2026')
    expect(detail(panel, 'Atualizado em')).toHaveTextContent('12/01/2026')
    expect(detail(panel, 'Telefone')).toHaveTextContent('11 91234-5678')
    await waitFor(() => expect(detail(panel, 'Ordem de serviço')).toHaveTextContent('Ainda não gerada'))
    const steps = within(within(panel).getByRole('list', { name: 'Etapas' })).getAllByRole('listitem')
    expect(steps.map((step) => step.textContent)).toEqual(['Pendente', 'Produção', 'Enviado(ainda não)', 'Entregue(ainda não)'])
    const item = within(panel).getByText('Mesa').closest('tr')!
    expect(within(item).getAllByRole('cell').map((cell) => cell.textContent?.replace(/\s/g, ' '))).toEqual([
      'Mesa',
      '2',
      'R$ 50,00',
      'R$ 100,00',
    ])
    expect(within(panel).getByText('Total do pedido').closest('tr')).toHaveTextContent(/R\$\s100,00/)
  })

  it('gerar a ordem de serviço leva ao formulário com o pedido escolhido', async () => {
    fakeApi({ 'GET /api/customers': [customer], 'GET /api/orders': [order()] })
    const router = renderRoutes('/orders')
    const user = userEvent.setup()
    const panel = await openPanel(user)

    await user.click(await within(panel).findByRole('link', { name: 'Gerar ordem de serviço' }))

    const form = await screen.findByRole('dialog', { name: 'Nova ordem de serviço' })
    expect(router.state.location.pathname).toBe('/service-orders')
    await waitFor(() => expect(within(form).getByLabelText('Pedido*')).toHaveValue('o1'))
    expect(within(form).getByLabelText('Cliente*')).toHaveValue('c1')
  })

  it.each([
    ['agendada', 0, 'Ver ordens de serviço', 'Gerada'],
    ['cancelada', 3, 'Gerar ordem de serviço', 'Ainda não gerada'],
  ])('com ordem de serviço %s, o painel oferece o botão certo', async (_case, status, link, situation) => {
    open([order()], { 'GET /api/serviceOrders': [serviceOrder(status)] })
    const panel = await openPanel(userEvent.setup())

    expect(await within(panel).findByRole('link', { name: link })).toBeInTheDocument()
    expect(within(panel).getAllByRole('link')).toHaveLength(1)
    expect(detail(panel, 'Ordem de serviço')).toHaveTextContent(situation)
  })

  it('falha ao buscar as ordens não vira "Ainda não gerada"', async () => {
    open([order()], { 'GET /api/serviceOrders': refuse(500, 'falhou') })
    const panel = await openPanel(userEvent.setup())

    await waitFor(() => expect(detail(panel, 'Ordem de serviço')).toHaveTextContent('Não foi possível consultar'))
    expect(panel).not.toHaveTextContent('Ainda não gerada')
    expect(within(panel).queryByRole('link', { name: 'Gerar ordem de serviço' })).not.toBeInTheDocument()
  })

  it('o painel mostra os dados novos depois de editar', async () => {
    let saved = order()
    open([], {
      'GET /api/orders': () => [saved],
      'PUT /api/orders/o1': () => {
        saved = order({ status: 2 })
        return saved
      },
    })
    const user = userEvent.setup()
    const panel = await openPanel(user)

    await user.click(within(panel).getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('button', { name: 'Salvar pedido' }))

    await waitFor(() => expect(detail(panel, 'Status')).toHaveTextContent('Enviado'))
  })

  it('excluir pelo painel fecha o painel', async () => {
    let orders = [order()]
    open([], {
      'GET /api/orders': () => orders,
      'DELETE /api/orders/o1': () => {
        orders = []
        return {}
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    const panel = await openPanel(user)

    await user.click(within(panel).getByRole('button', { name: 'Excluir pedido' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('exclusão recusada mantém o painel aberto, com o motivo', async () => {
    const message = 'Não é possível excluir o pedido porque ele possui ordens de serviço.'
    open([order()], { 'DELETE /api/orders/o1': refuse(409, message) })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    const panel = await openPanel(user)

    await user.click(within(panel).getByRole('button', { name: 'Excluir pedido' }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent(message)
  })
})

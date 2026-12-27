import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ServiceOrderForm } from '../../src/components/serviceOrders/ServiceOrderForm'
import { ServiceOrders } from '../../src/pages/service-orders'
import { createQueryClient } from '../test-utils'
import { customer, fakeApi, order, refuse, renderPage, renderRoutes, setNow } from './fake-api'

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
  const line = (await screen.findByText('PED-1', { selector: 'td, td *' })).closest('tr')!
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

const bruno = { id: 'c2', name: 'João Antônio', createdAt: '2026-01-05T15:00:00.000Z' }
const secondOrder = order({ id: 'o2', code: 'PED-2', customerId: 'c2' })

const routes = (overrides: Record<string, unknown> = {}) => ({
  'GET /api/customers': [customer, bruno],
  'GET /api/orders': [editedOrder, secondOrder],
  'GET /api/serviceOrders': [serviceOrder],
  ...overrides,
})

/** Resposta que só chega quando o teste mandar. */
const later = <T,>(value: T) => {
  let release = () => {}
  const promise = new Promise<T>((resolve) => {
    release = () => resolve(value)
  })
  return { route: () => promise, release: () => act(async () => release()) }
}

const form = () => screen.queryByRole('dialog', { name: 'Nova ordem de serviço' })

describe('Ordens de serviço: busca', () => {
  const second = { ...serviceOrder, id: 'os2', orderId: 'o2', customerId: 'c2', order: secondOrder, customer: bruno }

  it('filtra por cliente, sem acento, e por código do pedido, e avisa quando nada é encontrado', async () => {
    fakeApi(routes({ 'GET /api/serviceOrders': [serviceOrder, second] }))
    renderPage(<ServiceOrders />)
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'João Antônio' })
    const search = screen.getByRole('searchbox', { name: 'Buscar cliente ou pedido' })

    await user.type(search, 'joao antonio')
    expect(screen.getByRole('button', { name: 'João Antônio' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Amanda' })).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'ped-1')
    expect(screen.getByRole('button', { name: 'Amanda' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'João Antônio' })).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'xyz')
    expect(screen.getByText('Nenhuma ordem de serviço encontrada para "xyz".')).toBeInTheDocument()
    expect(screen.queryByText('Nenhuma ordem de serviço cadastrada.')).not.toBeInTheDocument()
  })

  it('lista vazia tem o próprio aviso', async () => {
    fakeApi(routes({ 'GET /api/serviceOrders': [] }))
    renderPage(<ServiceOrders />)

    expect(await screen.findByText('Nenhuma ordem de serviço cadastrada.')).toBeInTheDocument()
    expect(screen.queryByText(/encontrada para/)).not.toBeInTheDocument()
  })
})

describe('Ordens de serviço: pedido vindo no endereço', () => {
  it('espera clientes e pedidos carregarem e abre o formulário preenchido, tirando o pedido do endereço', async () => {
    const customers = later([customer, bruno])
    const orders = later([editedOrder, secondOrder])
    fakeApi(routes({ 'GET /api/customers': customers.route, 'GET /api/orders': orders.route }))
    const router = renderRoutes('/service-orders?order=o2')

    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(form()).not.toBeInTheDocument()
    await orders.release()
    expect(form()).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await customers.release()

    expect(await screen.findByLabelText('Cliente*')).toHaveValue('c2')
    expect(screen.getByLabelText('Pedido*')).toHaveValue('o2')
  })

  it('avisa quando o pedido não existe e não abre o formulário', async () => {
    fakeApi(routes())
    renderPage(<ServiceOrders />, '/service-orders?order=nao-existe')

    expect(await screen.findByRole('alert')).toHaveTextContent('O pedido escolhido não foi encontrado.')
    expect(form()).not.toBeInTheDocument()
  })

  it('não reabre depois de fechar, mesmo com as listas recarregadas', async () => {
    fakeApi(routes())
    const queryClient = createQueryClient()
    render(
      <MemoryRouter initialEntries={['/service-orders?order=o2']}>
        <QueryClientProvider client={queryClient}>
          <ServiceOrders />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await screen.findByLabelText('Pedido*')

    await userEvent.setup().click(screen.getByRole('button', { name: 'Fechar' }))
    await act(() => queryClient.invalidateQueries())

    expect(form()).not.toBeInTheDocument()
  })

  it('não reabre depois de salvar', async () => {
    const sent = fakeApi(routes({ 'POST /api/serviceOrders': serviceOrder }))
    renderPage(<ServiceOrders />, '/service-orders?order=o2')
    await screen.findByLabelText('Pedido*')

    await userEvent.setup().click(screen.getByRole('button', { name: 'Gerar OS' }))
    await screen.findByText('Ordem de serviço criada com sucesso!')

    expect(sent.find((r) => r.method === 'POST')?.body).toMatchObject({ orderId: 'o2', customerId: 'c2' })
    expect(form()).not.toBeInTheDocument()
  })

  it('recarregar as listas não apaga o que foi digitado', async () => {
    let orders = [editedOrder, secondOrder]
    const sent = fakeApi(routes({ 'GET /api/orders': () => orders }))
    const queryClient = createQueryClient()
    render(
      <MemoryRouter initialEntries={['/service-orders?order=o2']}>
        <QueryClientProvider client={queryClient}>
          <ServiceOrders />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Observações'), 'Entregar à tarde')

    orders = [editedOrder, { ...secondOrder, code: 'PED-2-NOVO' }]
    await act(() => queryClient.invalidateQueries())
    await screen.findByRole('option', { name: 'PED-2-NOVO' })

    expect(sent.filter((r) => r.url === '/api/orders')).toHaveLength(2)
    expect(screen.getByLabelText('Observações')).toHaveValue('Entregar à tarde')
    expect(screen.getByLabelText('Pedido*')).toHaveValue('o2')
  })
})

describe('Ordens de serviço: detalhes e exclusão', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('o nome do cliente e o menu abrem os detalhes, que imprimem em 2 vias', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const { line } = await open()
    const user = userEvent.setup()

    await user.click(within(line).getByRole('button', { name: 'Amanda' }))
    const panel = within(screen.getByRole('dialog', { name: 'Amanda' }))
    expect(panel.getByText('01/02/2026')).toBeInTheDocument()
    expect(panel.getByText('Taxa de entrega')).toBeInTheDocument()

    await user.click(panel.getByRole('button', { name: 'Imprimir 2 vias' }))
    await waitFor(() => expect(print).toHaveBeenCalled())
    expect(document.querySelectorAll('.print-view .print-copy')).toHaveLength(2)

    await user.click(panel.getByRole('button', { name: 'Fechar painel' }))
    await user.click(within(line).getByRole('button', { name: 'Mais opções' }))
    await user.click(screen.getByRole('menuitem', { name: 'Detalhes' }))
    expect(screen.getByRole('dialog', { name: 'Amanda' })).toBeInTheDocument()
  })

  it('exclusão recusada mostra a mensagem do servidor também no painel', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    fakeApi(routes({ 'DELETE /api/serviceOrders/os1': refuse(409, 'A ordem não pode ser excluída.') }))
    renderPage(<ServiceOrders />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Amanda' }))
    const panel = within(screen.getByRole('dialog', { name: 'Amanda' }))
    await user.click(panel.getByRole('button', { name: 'Excluir ordem de serviço' }))

    expect(await panel.findByRole('alert')).toHaveTextContent('A ordem não pode ser excluída.')
    expect(screen.getByRole('status')).toHaveTextContent('A ordem não pode ser excluída.')
    expect(confirm).toHaveBeenCalledWith('Deseja excluir a ordem de serviço PED-1?')
  })
})

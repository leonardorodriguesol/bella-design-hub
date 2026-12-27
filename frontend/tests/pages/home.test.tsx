import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Home } from '../../src/pages/home'
import { customer, fakeApi, order, product, refuse, renderPage, renderRoutes, schedule, setNow } from './fake-api'

const customers = [customer, { ...customer, id: 'c2', name: 'Bruno' }]

const open = (id: string, status: number, deliveryDate?: string, extra: Record<string, unknown> = {}) =>
  order({ id, code: id.toUpperCase(), status, deliveryDate, ...extra })

const orders = [
  open('hoje', 2, '2026-12-27', { customerId: 'c2' }),
  open('atrasado', 0, '2026-12-20'),
  open('producao', 1, '2026-12-29'),
  open('pendente', 0, '2027-01-05'),
  open('sem-data', 0),
  open('entregue', 3, '2026-12-28'),
  open('cancelado', 4, '2026-12-28'),
]

const serviceOrder = (orderId: string, status: number) => ({
  id: `os-${orderId}-${status}`,
  orderId,
  customerId: 'c1',
  scheduledDate: '2026-12-30',
  status,
  createdAt: '2026-01-10T15:00:00.000Z',
  items: [],
})

const desk = product({ name: 'Penteadeira' })
const plan = [
  schedule({
    product: desk,
    quantity: 4,
    scheduledDate: '2026-12-27',
    parts: [
      { id: 'sp1', productionScheduleId: 's1', name: 'Porta', quantity: 8 },
      { id: 'sp2', productionScheduleId: 's1', name: 'Tampo', quantity: 4 },
    ],
  }),
]

const api = (routes: Record<string, unknown> = {}) =>
  fakeApi({
    'GET /api/orders': orders,
    'GET /api/customers': customers,
    'GET /api/serviceOrders': [serviceOrder('hoje', 0), serviceOrder('producao', 2), serviceOrder('pendente', 3)],
    'GET /api/productionSchedules': plan,
    ...routes,
  })

const never = () => new Promise(() => {})

const panel = (name: string) => within(screen.getByRole('heading', { name }).closest('section')!)
const deliveries = () => panel('Próximas entregas')
const workshop = () => panel('Hoje na oficina')
const row = (code: string) => deliveries().getByText(code).closest('tr')!
const count = (label: string) => screen.getByRole('link', { name: new RegExp(label) })
const countLabels = ['Pedidos pendentes', 'Em produção', 'Enviados', 'Atrasados']
const printShortcut = () => screen.queryByRole('link', { name: 'Imprimir plano de hoje' })
const firstUse = () => screen.queryByRole('heading', { name: 'Comece por aqui' })

describe('Início (America/Sao_Paulo)', () => {
  const print = vi.fn()

  beforeEach(() => {
    // em UTC já é dia 28
    setNow('2026-12-27T23:00:00-03:00')
    print.mockReset()
    vi.stubGlobal('print', print)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.stubEnv('TZ', 'America/Sao_Paulo')
  })

  it('mostra as contagens de pendentes, em produção, enviados e atrasados', async () => {
    api()
    renderPage(<Home />)

    await waitFor(() => expect(count('Pedidos pendentes')).toHaveTextContent('3'))
    expect(count('Em produção')).toHaveTextContent('1')
    expect(count('Enviados')).toHaveTextContent('1')
    expect(count('Atrasados')).toHaveTextContent('1')
  })

  it.each([
    ['Pedidos pendentes', 'Pending', 'Pendentes'],
    ['Em produção', 'InProduction', 'Em produção'],
    ['Enviados', 'Shipped', 'Enviados'],
    ['Atrasados', 'Overdue', 'Atrasados'],
  ])('clicar em %s abre Pedidos na aba, com o mesmo número', async (label, status, tab) => {
    api()
    const router = renderRoutes('/')
    await screen.findByRole('link', { name: new RegExp(`\\d\\s*${label}`) })
    const shown = count(label).textContent!.match(/\d+/)![0]

    await userEvent.click(count(label))

    expect(router.state.location.pathname).toBe('/orders')
    expect(router.state.location.search).toBe(`?status=${status}`)
    const button = await screen.findByRole('button', { name: new RegExp(`^${tab}\\s*\\d`) })
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(button).toHaveTextContent(`${tab} ${shown}`)
  })

  it('lista as entregas em aberto com data, da mais antiga para a mais nova', async () => {
    api()
    renderPage(<Home />)
    await screen.findByText('HOJE')
    await waitFor(() => expect(row('HOJE')).toHaveTextContent('Bruno'))

    const rows = deliveries().getAllByRole('row').slice(1)
    expect(rows.map((item) => item.textContent!.match(/ATRASADO|HOJE|PRODUCAO|PENDENTE/)![0])).toEqual([
      'ATRASADO',
      'HOJE',
      'PRODUCAO',
      'PENDENTE',
    ])
    expect(row('ATRASADO')).toHaveTextContent('20/12')
    expect(row('ATRASADO')).toHaveTextContent('Amanda')
    expect(within(row('ATRASADO')).getByText('Atrasado')).toBeInTheDocument()
    expect(within(row('HOJE')).getByText('Hoje')).toBeInTheDocument()
    expect(within(row('HOJE')).getByText('Enviado')).toBeInTheDocument()
    expect(row('PRODUCAO')).toHaveTextContent('29/12')
    expect(within(row('PRODUCAO')).getByText('Produção')).toBeInTheDocument()
    expect(within(row('PENDENTE')).getByText('Pendente')).toBeInTheDocument()
  })

  it('mostra só as 5 primeiras', async () => {
    api({ 'GET /api/orders': [7, 6, 5, 4, 3, 2, 1].map((day) => open(`p${day}`, 0, `2027-01-0${day}`)) })
    renderPage(<Home />)

    await screen.findByText('P1')
    expect(deliveries().getAllByRole('row')).toHaveLength(6)
    expect(deliveries().getByText('P5')).toBeInTheDocument()
    expect(deliveries().queryByText('P6')).not.toBeInTheDocument()
  })

  it('oferece "Gerar agora" sem OS ou só com OS cancelada; nos outros, "Pronta"', async () => {
    api()
    renderPage(<Home />)
    await screen.findByText('HOJE')
    await waitFor(() => expect(row('HOJE')).toHaveTextContent('Pronta'))

    expect(row('PRODUCAO')).toHaveTextContent('Pronta')
    for (const code of ['ATRASADO', 'PENDENTE']) {
      expect(within(row(code)).getByRole('link', { name: 'Gerar agora' })).toBeInTheDocument()
      expect(row(code)).not.toHaveTextContent('Pronta')
    }
  })

  it('"Gerar agora" abre a ordem de serviço com o pedido escolhido', async () => {
    api()
    const router = renderRoutes('/')
    await screen.findByText('PENDENTE')
    await waitFor(() => expect(within(row('PENDENTE')).getByRole('link', { name: 'Gerar agora' })).toBeInTheDocument())

    await userEvent.click(within(row('PENDENTE')).getByRole('link', { name: 'Gerar agora' }))

    expect(router.state.location.pathname).toBe('/service-orders')
    expect(await screen.findByRole('heading', { name: 'Nova ordem de serviço' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^Pedido\*/ })).toHaveValue('pendente'))
  })

  it('mostra o plano de hoje com o mesmo total de peças do Plano do dia', async () => {
    const asked: unknown[] = []
    api({
      'GET /api/productionSchedules': (config: InternalAxiosRequestConfig) => {
        asked.push(config.params?.scheduledDate)
        return plan
      },
    })
    const router = renderRoutes('/')

    await screen.findByText('4 × Penteadeira')
    expect(workshop().getByText('12 peças para separar')).toBeInTheDocument()

    await userEvent.click(workshop().getByRole('link', { name: 'Ver plano' }))
    expect(router.state.location.pathname).toBe('/production')
    const parts = await screen.findByRole('region', { name: 'Peças para separar' })
    expect(within(parts).getByText('Total').closest('tr')).toHaveTextContent('12')
    expect(new Set(asked)).toEqual(new Set(['2026-12-27']))
  })

  it('"Imprimir plano de hoje" imprime uma vez', async () => {
    api()
    const router = renderRoutes('/')

    await userEvent.click(await screen.findByRole('link', { name: 'Imprimir plano de hoje' }))

    await waitFor(() => expect(print).toHaveBeenCalledOnce())
    expect(router.state.location.pathname).toBe('/production')
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(print).toHaveBeenCalledOnce()
  })

  it.each([
    ['Novo pedido', '/orders?new=1'],
    ['Nova despesa', '/expenses?new=1'],
  ])('o atalho %s leva a %s', async (name, href) => {
    api()
    renderPage(<Home />)

    expect(await screen.findByRole('link', { name })).toHaveAttribute('href', href)
  })

  it('com os pedidos carregando, não mostra vazio nem zero', async () => {
    api({ 'GET /api/orders': never })
    renderPage(<Home />)
    await screen.findByText('4 × Penteadeira')

    expect(deliveries().getAllByText(/Carregando/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Nenhuma entrega marcada')).not.toBeInTheDocument()
    expect(firstUse()).not.toBeInTheDocument()
    for (const label of countLabels) {
      expect(screen.queryByRole('link', { name: new RegExp(`\\d\\s*${label}`) })).not.toBeInTheDocument()
    }
  })

  it('com o plano carregando, não diz que não há nada', async () => {
    api({ 'GET /api/productionSchedules': never })
    renderPage(<Home />)
    await screen.findByText('HOJE')

    expect(workshop().getByText(/Carregando/)).toBeInTheDocument()
    expect(screen.queryByText('Nada planejado para hoje')).not.toBeInTheDocument()
    expect(printShortcut()).not.toBeInTheDocument()
  })

  it.each(['GET /api/serviceOrders', 'GET /api/customers'])(
    'com %s carregando, as entregas não oferecem "Gerar agora"',
    async (route) => {
      api({ [route]: never })
      renderPage(<Home />)
      await screen.findByText('4 × Penteadeira')
      await waitFor(() => expect(count('Pedidos pendentes')).toHaveTextContent('3'))

      expect(deliveries().getAllByText(/Carregando/).length).toBeGreaterThan(0)
      expect(screen.queryByText('Gerar agora')).not.toBeInTheDocument()
      expect(screen.queryByText('Nenhuma entrega marcada')).not.toBeInTheDocument()
    },
  )

  it('falha nos pedidos: erro nas contagens e entregas; a oficina continua', async () => {
    api({ 'GET /api/orders': refuse(400, 'Falhou.') })
    renderPage(<Home />)
    await screen.findByText('4 × Penteadeira')

    await waitFor(() => expect(deliveries().getByText(/Não foi possível/)).toBeInTheDocument())
    expect(screen.queryByText('Nenhuma entrega marcada')).not.toBeInTheDocument()
    expect(firstUse()).not.toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
    // um erro no quadro das contagens e outro no das entregas
    expect(screen.getAllByText(/Não foi possível/)).toHaveLength(2)
  })

  it('falha no plano: erro só na oficina', async () => {
    api({ 'GET /api/productionSchedules': refuse(400, 'Falhou.') })
    renderPage(<Home />)
    await screen.findByText('HOJE')

    await waitFor(() => expect(workshop().getByText(/Não foi possível/)).toBeInTheDocument())
    expect(screen.queryByText('Nada planejado para hoje')).not.toBeInTheDocument()
    expect(printShortcut()).not.toBeInTheDocument()
    expect(deliveries().queryByText(/Não foi possível/)).not.toBeInTheDocument()
    expect(count('Pedidos pendentes')).toHaveTextContent('3')
  })

  it('falha nas ordens: a coluna OS mostra erro e não oferece "Gerar agora"', async () => {
    api({ 'GET /api/serviceOrders': refuse(400, 'Falhou.') })
    renderPage(<Home />)
    await screen.findByText('4 × Penteadeira')

    await waitFor(() => expect(deliveries().getByText(/Não foi possível/)).toBeInTheDocument())
    expect(screen.queryByText('Gerar agora')).not.toBeInTheDocument()
    expect(screen.queryByText('Pronta')).not.toBeInTheDocument()
    expect(workshop().queryByText(/Não foi possível/)).not.toBeInTheDocument()
    expect(count('Pedidos pendentes')).toHaveTextContent('3')
  })

  it('falha nos clientes: erro só nas entregas', async () => {
    api({ 'GET /api/customers': refuse(400, 'Falhou.') })
    renderPage(<Home />)
    await screen.findByText('4 × Penteadeira')

    await waitFor(() => expect(deliveries().getByText(/Não foi possível/)).toBeInTheDocument())
    expect(screen.queryByText('Nenhuma entrega marcada')).not.toBeInTheDocument()
    expect(workshop().queryByText(/Não foi possível/)).not.toBeInTheDocument()
    expect(count('Pedidos pendentes')).toHaveTextContent('3')
  })

  it('sem entrega marcada, mostra o aviso e o botão Ver pedidos', async () => {
    api({ 'GET /api/orders': [open('sem-data', 0), open('entregue', 3, '2026-12-28')] })
    renderPage(<Home />)

    expect(await screen.findByText('Nenhuma entrega marcada')).toBeInTheDocument()
    expect(deliveries().getByRole('link', { name: 'Ver pedidos' })).toHaveAttribute('href', '/orders')
    expect(count('Pedidos pendentes')).toHaveTextContent('1')
    expect(firstUse()).not.toBeInTheDocument()
  })

  it('sem nada no plano, oferece Montar o plano e tira o atalho de imprimir', async () => {
    api({ 'GET /api/productionSchedules': [] })
    renderPage(<Home />)

    expect(await screen.findByText('Nada planejado para hoje')).toBeInTheDocument()
    expect(workshop().getByRole('link', { name: 'Montar o plano' })).toHaveAttribute('href', '/production')
    expect(printShortcut()).not.toBeInTheDocument()
  })

  it('sem nenhum pedido, mostra os primeiros passos no lugar dos quadros', async () => {
    api({ 'GET /api/orders': [] })
    renderPage(<Home />)

    expect(await screen.findByRole('heading', { name: 'Comece por aqui' })).toBeInTheDocument()
    for (const [name, href] of [
      ['Novo cliente', '/customers?new=1'],
      ['Novo produto', '/products?new=1'],
      ['Novo pedido', '/orders?new=1'],
      ['Restaurar um backup', '/backup'],
    ]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
    }
    expect(screen.queryByRole('heading', { name: 'Próximas entregas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Hoje na oficina' })).not.toBeInTheDocument()
    expect(screen.queryByText('Pedidos pendentes')).not.toBeInTheDocument()
  })

  it('à noite usa o dia do computador, e recalcula ao voltar à tela', async () => {
    const asked: unknown[] = []
    api({
      'GET /api/productionSchedules': (config: InternalAxiosRequestConfig) => {
        asked.push(config.params?.scheduledDate)
        return []
      },
    })
    const router = renderRoutes('/')

    expect(await screen.findByText('Domingo, 27 de dezembro')).toBeInTheDocument()
    await screen.findByText('HOJE')
    expect(within(row('HOJE')).getByText('Hoje')).toBeInTheDocument()
    expect(asked).toEqual(['2026-12-27'])

    await act(() => router.navigate('/help'))
    vi.setSystemTime(new Date('2026-12-28T08:00:00-03:00'))
    await act(() => router.navigate('/'))

    expect(await screen.findByText('Segunda-feira, 28 de dezembro')).toBeInTheDocument()
    await waitFor(() => expect(asked).toContain('2026-12-28'))
    expect(within(row('HOJE')).getByText('Atrasado')).toBeInTheDocument()
  })
})

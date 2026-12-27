import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { router } from '../../src/routes'
import { customer, fakeApi, order, refuse, renderRoutes } from './fake-api'

const screens = router.routes[0].children!.map((route) => (route.index ? '/' : `/${route.path}`))
const menu = () => screen.getByRole('navigation', { name: 'Telas' })
const topBar = () => screen.getByRole('heading', { level: 1 }).parentElement!

describe('menu e topo', () => {
  beforeEach(() => {
    fakeApi({ 'GET /api/orders': [order()], 'GET /api/customers': [customer, { ...customer, id: 'c2', name: 'Bruno' }] })
  })

  it('tem os grupos e a ordem combinados', () => {
    renderRoutes('/')

    const names = (container: HTMLElement) => within(container).getAllByRole('link').map((link) => link.textContent)
    expect(names(menu())[0]).toBe('Início')
    const groups = within(menu()).getAllByRole('group').map((group) => group.getAttribute('aria-label'))
    expect(groups).toEqual(['Vendas', 'Oficina', 'Dinheiro'])
    expect(names(screen.getByRole('group', { name: 'Vendas' }))).toEqual(['Clientes', 'Pedidos', 'Ordens de serviço'])
    expect(names(screen.getByRole('group', { name: 'Oficina' }))).toEqual(['Plano do dia', 'Produtos'])
    expect(names(screen.getByRole('group', { name: 'Dinheiro' }))).toEqual(['Despesas', 'Financeiro'])

    const footer = screen.getByRole('navigation', { name: 'Backup, ajuda e menu' })
    expect(names(footer)).toEqual(['Backup', 'Ajuda'])
    expect(within(footer).getByRole('button', { name: 'Recolher menu' })).toBeInTheDocument()
  })

  it.each(screens)('%s: marca só o item atual, com um título só', async (path) => {
    renderRoutes(path)
    const current = () => screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const title = screen.getByRole('heading', { level: 1 }).textContent
    expect(current().map((link) => link.textContent)).toEqual([title])

    await userEvent.click(screen.getByRole('button', { name: 'Recolher menu' }))
    expect(current()).toHaveLength(1)
    expect(current()[0]).toHaveAccessibleName(title!)
    expect(current()[0]).toHaveAttribute('title', title)
    expect(current()[0].querySelector('svg')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Expandir menu' }))
    expect(screen.getByRole('button', { name: 'Recolher menu' })).toBeInTheDocument()
  })

  it('o resumo acompanha a tela', async () => {
    renderRoutes('/customers')
    await waitFor(() => expect(topBar()).toHaveTextContent('Clientes2 clientes'))

    await userEvent.click(within(menu()).getByRole('link', { name: 'Pedidos' }))
    await waitFor(() => expect(topBar()).toHaveTextContent(/^Pedidos1 pedido$/))

    await userEvent.click(screen.getByRole('link', { name: 'Ajuda' }))
    expect(topBar()).toHaveTextContent(/^Ajuda$/)
  })

  it.each(['/customers', '/orders', '/service-orders', '/expenses', '/production', '/products'])(
    '%s: em falha, o topo não mostra número',
    async (path) => {
      const failed = refuse(400, 'Falhou.')
      fakeApi({
        'GET /api/customers': failed,
        'GET /api/orders': failed,
        'GET /api/serviceOrders': failed,
        'GET /api/expenses': failed,
        'GET /api/productionSchedules': failed,
        'GET /api/products': failed,
      })
      renderRoutes(path)
      expect(topBar().textContent).not.toMatch(/\d/)

      await screen.findByText(/não foi possível|erro ao carregar/i)
      expect(topBar().textContent).not.toMatch(/\d/)
    },
  )
})

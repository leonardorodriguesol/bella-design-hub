import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Products } from '../../src/pages/products'
import { fakeApi, product, refuse, renderPage, renderRoutes } from './fake-api'

const catalog = [
  product({ name: 'Armário', description: 'Duas portas', defaultSalePrice: 1165 }),
  product({
    id: 'p2',
    name: 'Mesa',
    isActive: false,
    parts: [{ id: 'a', productId: 'p2', name: 'Tampo', measurements: '140 x 55 cm', quantity: 3 }],
  }),
]
const row = async (name: string) => (await screen.findByText(name)).closest('tr')!

describe('Produtos', () => {
  it('lista nome, descrição, peças, preço e quem está inativo', async () => {
    fakeApi({ 'GET /api/products': catalog })
    renderPage(<Products />)

    expect(await row('Armário')).toHaveTextContent(/ArmárioDuas portas1R\$\s1\.165,00/)
    expect(await row('Armário')).not.toHaveTextContent('Inativo')
    expect(await row('Mesa')).toHaveTextContent('Inativo')
  })

  it('busca pelo nome sem diferenciar maiúsculas e acentos, e avisa quando não acha', async () => {
    fakeApi({ 'GET /api/products': catalog })
    renderPage(<Products />)
    await row('Mesa')
    const search = screen.getByRole('searchbox', { name: 'Buscar produto' })

    await userEvent.type(search, 'ARMARIO')
    expect(screen.getByText('Armário')).toBeInTheDocument()
    expect(screen.queryByText('Mesa')).not.toBeInTheDocument()

    await userEvent.type(search, ' xyz')
    expect(screen.getByText('Nenhum produto encontrado para "ARMARIO xyz".')).toBeInTheDocument()
  })

  it('mostra as peças com medidas e quantidade', async () => {
    fakeApi({ 'GET /api/products': catalog })
    renderPage(<Products />)

    await userEvent.click(within(await row('Mesa')).getByRole('button', { name: 'Ver peças' }))

    expect((await row('Tampo'))).toHaveTextContent('Tampo140 x 55 cm3')
  })

  it('carga, falha e catálogo vazio têm avisos diferentes', async () => {
    fakeApi({ 'GET /api/products': refuse(400, 'Falhou.') })
    const { unmount } = renderPage(<Products />)
    expect(screen.getByText('Carregando produtos...')).toBeInTheDocument()
    expect(await screen.findByText('Não foi possível carregar os produtos.')).toBeInTheDocument()
    expect(screen.queryByText(/Nenhum produto/)).not.toBeInTheDocument()
    unmount()

    fakeApi({})
    renderPage(<Products />)
    expect(await screen.findByText('Nenhum produto cadastrado ainda.')).toBeInTheDocument()
  })

  it('/products?new=1 abre o formulário uma vez, e voltar não o reabre', async () => {
    fakeApi({ 'GET /api/products': catalog })
    const router = renderRoutes('/products?new=1')

    const form = screen.getByRole('dialog', { name: 'Novo produto' })
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await userEvent.click(within(form).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: 'Clientes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/customers'))
    await router.navigate(-1)
    await row('Armário')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

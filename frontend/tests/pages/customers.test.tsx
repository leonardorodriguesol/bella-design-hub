import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Customers } from '../../src/pages/customers'
import { customer, fakeApi, renderPage } from './fake-api'

const list = [
  { ...customer, name: 'Antônio José', email: 'antonio@exemplo.com', phone: '11 99999-0000', address: 'Rua A, 10' },
  { ...customer, id: 'c2', name: 'Bruno' },
]

const row = async (name: string) => (await screen.findByText(name, { selector: 'td, td *' })).closest('tr')!

const open = () => {
  fakeApi({ 'GET /api/customers': list })
  renderPage(<Customers />)
}

describe('Clientes', () => {
  it('mostra e-mail embaixo do nome, telefone e endereço', async () => {
    open()
    const line = within(await row('Antônio José'))

    expect(line.getByText('antonio@exemplo.com')).toBeInTheDocument()
    expect(line.getByText('11 99999-0000')).toBeInTheDocument()
    expect(line.getByText('Rua A, 10')).toBeInTheDocument()
    expect(within(await row('Bruno')).getByText('Sem e-mail')).toBeInTheDocument()
  })

  it('busca por nome sem diferenciar acentos', async () => {
    open()
    await row('Bruno')
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Buscar por nome'), 'antonio jose')

    expect(screen.getByText('Antônio José')).toBeInTheDocument()
    expect(screen.queryByText('Bruno')).not.toBeInTheDocument()
  })

  it.each([
    ['carga', () => new Promise(() => {}), 'Carregando clientes...'],
    ['lista vazia', [], 'Nenhum cliente cadastrado.'],
  ])('mostra o aviso de %s', async (_name, route, shown) => {
    fakeApi({ 'GET /api/customers': route })
    renderPage(<Customers />)

    expect(await screen.findByText(shown)).toBeInTheDocument()
  })
})

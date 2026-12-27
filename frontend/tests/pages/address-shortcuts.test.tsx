import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { customer, expense, fakeApi, renderRoutes } from './fake-api'

const screens = [
  {
    path: '/customers',
    heading: 'Adicionar cliente',
    openButton: /Adicionar cliente/,
    save: 'Salvar cliente',
    routes: { 'POST /api/customers': customer },
    fill: async (user: ReturnType<typeof userEvent.setup>) => {
      // os rótulos deste formulário não estão ligados aos campos
      await user.type(document.querySelector<HTMLInputElement>('input[name="name"]')!, 'Bruna')
    },
  },
  {
    path: '/expenses',
    heading: 'Registrar despesa',
    openButton: /Nova despesa/,
    save: 'Salvar despesa',
    routes: { 'POST /api/expenses': expense() },
    fill: async (user: ReturnType<typeof userEvent.setup>) => {
      await user.type(screen.getByLabelText('Descrição*'), 'Frete')
      await user.clear(screen.getByLabelText('Valor*'))
      await user.type(screen.getByLabelText('Valor*'), '50')
      await user.type(screen.getByLabelText('Data*'), '2026-02-28')
    },
  },
]

const form = (heading: string) => screen.queryByRole('heading', { name: heading })

describe.each(screens)('$path?new=1', ({ path, heading, openButton, save, routes, fill }) => {
  it('abre o formulário uma vez; fechar e voltar não o reabrem', async () => {
    fakeApi(routes)
    const user = userEvent.setup()
    const router = renderRoutes(`${path}?new=1`)

    expect(form(heading)).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe(''))

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(form(heading)).not.toBeInTheDocument()

    await act(() => router.navigate('/help'))
    await act(() => router.navigate(-1))
    expect(router.state.location.pathname).toBe(path)
    expect(form(heading)).not.toBeInTheDocument()
  })

  it('salvar fecha o formulário e voltar não o reabre', async () => {
    const sent = fakeApi(routes)
    const user = userEvent.setup()
    const router = renderRoutes(`${path}?new=1`)

    await fill(user)
    await user.click(screen.getByRole('button', { name: save }))

    await waitFor(() => expect(form(heading)).not.toBeInTheDocument())
    expect(sent.filter((request) => request.method === 'POST')).toHaveLength(1)

    await act(() => router.navigate('/help'))
    await act(() => router.navigate(-1))
    expect(form(heading)).not.toBeInTheDocument()
  })

  it('sem o parâmetro abre como sempre, com o formulário pelo botão', async () => {
    fakeApi(routes)
    const user = userEvent.setup()
    renderRoutes(path)

    expect(form(heading)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: openButton }))
    expect(form(heading)).toBeInTheDocument()
  })
})

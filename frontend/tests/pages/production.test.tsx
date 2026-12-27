import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Production } from '../../src/pages/production'
import { fakeApi, product, refuse, renderPage, renderRoutes, schedule, setNow } from './fake-api'

const part = (id: string, name: string, measurements: string, quantity: number) => ({ id, name, measurements, quantity })
const plan = [
  schedule({ quantity: 4, parts: [part('a', 'Tampo', '140 cm', 4), part('b', 'Lateral', '50 cm', 8)] }),
  schedule({ id: 's2', product: product({ id: 'p2', name: 'Mesa' }), parts: [part('c', 'Tampo', '140 cm', 1)] }),
]
const date = () => screen.getByLabelText('Data do plano')
const printButton = () => screen.getByRole('button', { name: 'Imprimir plano' })

/** Só devolve o plano no dia 31/12/2026. */
const planOf31 = (config: { params?: { scheduledDate?: string } }) => (config.params?.scheduledDate === '2026-12-31' ? plan : [])

describe('Plano do dia (America/Sao_Paulo)', () => {
  let print: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    setNow('2026-12-31T22:00:00-03:00')
    print = vi.spyOn(window, 'print').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('anterior, próximo, Hoje e calendário mudam a data e a lista, na virada do ano', async () => {
    fakeApi({ 'GET /api/productionSchedules': planOf31 })
    renderPage(<Production />)
    const user = userEvent.setup()
    expect(date()).toHaveValue('2026-12-31')
    expect(await screen.findAllByRole('button', { name: 'Remover do plano' })).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Próximo dia' }))
    expect(date()).toHaveValue('2027-01-01')
    expect(await screen.findByText('Nada planejado para 01/01/2027.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Dia anterior' }))
    expect(date()).toHaveValue('2026-12-31')

    fireEvent.change(date(), { target: { value: '2026-03-01' } })
    await user.click(screen.getByRole('button', { name: 'Dia anterior' }))
    expect(date()).toHaveValue('2026-02-28')

    await user.click(screen.getByRole('button', { name: 'Hoje' }))
    expect(date()).toHaveValue('2026-12-31')
  })

  it('"Peças para separar" tem as mesmas linhas da folha impressa, mais o total', async () => {
    fakeApi({ 'GET /api/productionSchedules': plan })
    renderPage(<Production />)

    const cells = (rows: HTMLElement[]) => rows.map((line) => [...line.querySelectorAll('td')].map((cell) => cell.textContent))
    const onScreen = cells(within(await screen.findByRole('region', { name: 'Peças para separar' })).getAllByRole('row').slice(1))
    const printed = cells(within(screen.getByText('Lista total de peças').parentElement!).getAllByRole('row', { hidden: true }).slice(1))

    expect(printed).toEqual([['Lateral', '50 cm', '8'], ['Tampo', '140 cm', '5']])
    expect(onScreen).toEqual([...printed, ['Total', '13']])
  })

  it('o topo mostra produtos e unidades', async () => {
    fakeApi({ 'GET /api/productionSchedules': plan })
    renderRoutes('/production')

    const top = screen.getByRole('heading', { level: 1 }).parentElement
    await waitFor(() => expect(top).toHaveTextContent('Plano do dia2 produtos, 5 unidades'))
  })

  it.each([
    ['', 'Informe uma quantidade inteira, a partir de 1'],
    ['0', 'Informe uma quantidade inteira, a partir de 1'],
    ['1.5', 'Informe uma quantidade inteira, a partir de 1'],
  ])('quantidade "%s": avisa e não envia', async (quantity, warning) => {
    const sent = fakeApi({ 'GET /api/products': [product()] })
    renderPage(<Production />)
    await screen.findByRole('option', { name: 'Armário' })
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Selecione um produto para produzir')

    await userEvent.selectOptions(screen.getByLabelText('Produto'), 'p1')
    fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: quantity } })
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))

    expect(screen.getByRole('alert')).toHaveTextContent(warning)
    expect(sent.some((request) => request.method === 'POST')).toBe(false)
  })

  it('na carga e em falha, não deixa imprimir', async () => {
    fakeApi({ 'GET /api/productionSchedules': refuse(400, 'Falhou.') })
    renderPage(<Production />)
    expect(printButton()).toBeDisabled()

    expect(await screen.findByText('Erro ao carregar o plano.')).toBeInTheDocument()
    expect(printButton()).toBeDisabled()
    expect(screen.queryByText(/Nada planejado/)).not.toBeInTheDocument()
  })

  it('?print=1 imprime uma vez, só com o plano carregado', async () => {
    let answer: (value: unknown) => void = () => {}
    fakeApi({ 'GET /api/productionSchedules': () => new Promise((resolve) => (answer = resolve)) })
    renderPage(<StrictMode><Production /></StrictMode>, '/production?print=1')
    await waitFor(() => expect(screen.getByText('Carregando o plano...')).toBeInTheDocument())
    expect(print).not.toHaveBeenCalled()

    answer(plan)
    await waitFor(() => expect(print).toHaveBeenCalledOnce())
    expect(screen.getByText('Lista total de peças')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Próximo dia' }))
    answer(plan)
    await screen.findAllByRole('button', { name: 'Remover do plano' })
    expect(print).toHaveBeenCalledOnce()
  })

  it.each([
    ['vazio', [], /Nada planejado/],
    ['com falha', refuse(400, 'Falhou.'), 'Erro ao carregar o plano.'],
  ])('?print=1 com o plano %s não imprime', async (_name, answer, text) => {
    fakeApi({ 'GET /api/productionSchedules': answer })
    renderPage(<Production />, '/production?print=1')

    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(print).not.toHaveBeenCalled()
  })
})

import { render } from '@testing-library/react'
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import type { ReactElement } from 'react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom'
import { vi } from 'vitest'

import { httpClient } from '../../src/lib/httpClient'
import { router } from '../../src/routes'
import { createQueryClientWrapper } from '../test-utils'

// o erro das datas só aparece a oeste de Greenwich
vi.stubEnv('TZ', 'America/Sao_Paulo')

type Handler = (config: InternalAxiosRequestConfig) => unknown

export interface SentRequest {
  method: string
  url: string
  body?: Record<string, unknown>
}

class Refusal {
  status: number
  message: string
  constructor(status: number, message: string) {
    this.status = status
    this.message = message
  }
}

/** Resposta de erro do servidor, no formato do contrato. */
export const refuse = (status: number, message: string) => () => new Refusal(status, message)

/** Troca só o transporte HTTP. As chaves são "MÉTODO /caminho"; o que não for listado devolve lista vazia. */
export function fakeApi(routes: Record<string, unknown>) {
  const sent: SentRequest[] = []

  httpClient.defaults.adapter = async (config) => {
    const method = (config.method ?? 'get').toUpperCase()
    const url = config.url ?? ''
    sent.push({ method, url, body: typeof config.data === 'string' ? JSON.parse(config.data) : undefined })

    const route = routes[`${method} ${url}`]
    const result = typeof route === 'function' ? await (route as Handler)(config) : route
    const response: AxiosResponse = { data: result ?? [], status: 200, statusText: '', headers: {}, config }

    if (result instanceof Refusal) {
      const failed = { ...response, status: result.status, data: { message: result.message } }
      throw new AxiosError(`status ${result.status}`, AxiosError.ERR_BAD_REQUEST, config, {}, failed)
    }
    return response
  }

  return sent
}

/** Fixa só o relógio; os temporizadores continuam reais. */
export function setNow(instant: string) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(instant))
}

/** Abre só a página, sem menu nem topo. */
export function renderPage(page: ReactElement, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>, { wrapper: createQueryClientWrapper().Wrapper })
}

/** Abre o programa inteiro no endereço, com menu, topo e as telas de verdade. */
export function renderRoutes(path: string) {
  const memoryRouter = createMemoryRouter(router.routes, { initialEntries: [path] })
  render(<RouterProvider router={memoryRouter} />, { wrapper: createQueryClientWrapper().Wrapper })
  return memoryRouter
}

export const customer = { id: 'c1', name: 'Amanda', createdAt: '2026-01-05T15:00:00.000Z' }

export const order = (overrides: Record<string, unknown> = {}) => ({
  id: 'o1',
  code: 'PED-1',
  customerId: 'c1',
  status: 0,
  totalAmount: 100,
  createdAt: '2026-01-10T15:00:00.000Z',
  items: [{ id: 'i1', orderId: 'o1', description: 'Mesa', quantity: 1, unitPrice: 100, total: 100 }],
  ...overrides,
})

export const expense = (overrides: Record<string, unknown> = {}) => ({
  id: 'e1',
  description: 'Compra de MDF',
  amount: 100,
  category: 0,
  expenseDate: '2026-02-01',
  createdAt: '2026-01-10T15:00:00.000Z',
  ...overrides,
})

export const product = (overrides: Record<string, unknown> = {}) => ({
  id: 'p1',
  name: 'Armário',
  defaultSalePrice: 100,
  isActive: true,
  createdAt: '2026-01-05T15:00:00.000Z',
  parts: [{ id: 'pp1', productId: 'p1', name: 'Porta', quantity: 2 }],
  ...overrides,
})

export const schedule = (overrides: Record<string, unknown> = {}) => ({
  id: 's1',
  productId: 'p1',
  product: product(),
  scheduledDate: '2026-02-10',
  quantity: 1,
  status: 0,
  createdAt: '2026-01-10T15:00:00.000Z',
  parts: [{ id: 'sp1', productionScheduleId: 's1', name: 'Porta', quantity: 2 }],
  ...overrides,
})

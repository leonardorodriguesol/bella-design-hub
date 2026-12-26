import { afterEach, describe, expect, it, vi } from 'vitest'

const loadClient = async () => {
  vi.resetModules()
  return (await import('../../src/lib/httpClient')).httpClient
}

describe('endereço da API', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('usa a mesma origem por padrão', async () => {
    vi.stubEnv('VITE_API_BASE_URL', undefined)

    expect((await loadClient()).defaults.baseURL).toBe('')
  })

  it('continua aceitando VITE_API_BASE_URL', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://servidor.teste')

    expect((await loadClient()).defaults.baseURL).toBe('http://servidor.teste')
  })
})

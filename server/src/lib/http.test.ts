import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { quantitySchema, requiredTextSchema } from '../../../shared/src/common.ts'
import { createApp } from '../app.ts'
import { openDatabase } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'
import { migrationsDir } from '../test/backup-fixtures.ts'
import { expectSecurityHeaders } from '../test/security-headers.ts'
import { BusinessError, ConflictError, NotFoundError } from './errors.ts'
import { parseBody, parseQuery } from './validation.ts'

const bodySchema = z.object({
  name: requiredTextSchema(150),
  items: z.array(z.object({ quantity: quantitySchema })),
})

describe('erros e validação da API', () => {
  let folder: string
  let connection: ReturnType<typeof openDatabase>
  let app: ReturnType<typeof createApp>

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
    connection = openDatabase(path.join(folder, 'test.db'))
    app = createApp({ db: connection.db })
    // rotas só do teste: ainda não há rotas de negócio
    app.post('/api/teste', async (c) => c.json(await parseBody(c, bodySchema), 201))
    app.get('/api/teste', (c) => c.json(parseQuery(c, z.object({ quantity: z.coerce.number().pipe(quantitySchema) }))))
    app.get('/api/nao-encontrado', () => {
      throw new NotFoundError('Cliente não encontrado.')
    })
    app.get('/api/regra', () => {
      throw new BusinessError('Produto não possui peças cadastradas.')
    })
    app.get('/api/conflito', () => {
      throw new ConflictError('Não é possível excluir.')
    })
    app.get('/api/inesperado', () => {
      throw new Error('SQLITE_ERROR: no such table segredo')
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    connection.sqlite.close()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  const get = (url: string) => app.request(`http://127.0.0.1:3001${url}`, { headers: { host: '127.0.0.1:3001' } })
  const post = (body: string) =>
    app.request('http://127.0.0.1:3001/api/teste', {
      method: 'POST',
      headers: { host: '127.0.0.1:3001', 'content-type': 'application/json' },
      body,
    })

  it.each([
    ['/api/nao-encontrado', 404, 'Cliente não encontrado.'],
    ['/api/regra', 400, 'Produto não possui peças cadastradas.'],
    ['/api/conflito', 409, 'Não é possível excluir.'],
    ['/api/inesperado', 500, 'Ocorreu um erro interno.'],
  ])('responde %s com %i e só a mensagem', async (url, status, message) => {
    const response = await get(url)

    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ message })
  })

  it('entrega o corpo válido', async () => {
    const body = { name: 'Ana', items: [{ quantity: 2 }] }

    const response = await post(JSON.stringify(body))

    expect(response.status).toBe(201)
    expect(await response.json()).toEqual(body)
  })

  it('responde 400 com os erros por campo, com ponto no campo aninhado', async () => {
    const response = await post(JSON.stringify({ name: '  ', items: [{ quantity: 0 }] }))

    expect(response.status).toBe(400)
    const body = await response.json()
    expect(body).toEqual({
      title: 'Dados inválidos.',
      status: 400,
      errors: { name: [expect.any(String)], 'items.0.quantity': [expect.any(String)] },
    })
  })

  it('valida os filtros da URL no mesmo formato', async () => {
    const response = await get('/api/teste?quantity=0')

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      title: 'Dados inválidos.',
      status: 400,
      errors: { quantity: [expect.any(String)] },
    })
  })

  it.each(['{', '', 'nome=Ana'])('responde 400 para o JSON malformado %j', async (body) => {
    const response = await post(body)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ message: 'Corpo da requisição inválido.' })
  })

  describe('limite de tamanho do corpo', () => {
    const LIMIT = 1024 * 1024
    /** JSON válido com exatamente `bytes` bytes: o espaço no fim não muda o conteúdo. */
    const bodyOf = (bytes: number) => JSON.stringify({ name: 'Ana', items: [] }).padEnd(bytes, ' ')
    const send = (body: string, headers: Record<string, string> = {}) =>
      app.request('http://127.0.0.1:3001/api/teste', {
        method: 'POST',
        headers: { host: '127.0.0.1:3001', 'content-type': 'application/json', ...headers },
        body,
      })

    it('aceita o corpo no limite', async () => {
      expect((await send(bodyOf(LIMIT))).status).toBe(201)
      expect((await send(bodyOf(LIMIT), { 'content-length': String(LIMIT) })).status).toBe(201)
    })

    it.each<[string, Record<string, string>]>([
      ['com Content-Length', { 'content-length': String(LIMIT + 1) }],
      ['sem Content-Length', {}],
    ])('recusa com 413 o corpo acima do limite, %s', async (_, headers) => {
      const response = await send(bodyOf(LIMIT + 1), headers)

      expect(response.status).toBe(413)
      expect(await response.json()).toEqual({ message: 'Os dados enviados são grandes demais.' })
    })

    it('não grava o cadastro recusado', async () => {
      runMigrations(connection.db, migrationsDir)
      const create = (body: string) =>
        app.request('http://127.0.0.1:3001/api/customers', {
          method: 'POST',
          headers: { host: '127.0.0.1:3001', 'content-type': 'application/json' },
          body,
        })
      const customer = JSON.stringify({ name: 'Ana' })

      expect((await create(customer.padEnd(LIMIT + 1, ' '))).status).toBe(413)
      expect(await (await get('/api/customers')).json()).toEqual([])
      expect((await create(customer)).status).toBe(201)
    })

    it('acesso de fora e envio sem JSON continuam recusados antes do tamanho', async () => {
      const body = bodyOf(LIMIT + 1)

      expect((await send(body, { host: 'site-malicioso.com' })).status).toBe(403)
      expect((await send(body, { origin: 'https://site-malicioso.com' })).status).toBe(403)
      expect((await send(body, { 'content-type': 'text/plain' })).status).toBe(415)
    })
  })

  describe('cabeçalhos de segurança', () => {
    const call = (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) =>
      app.request(`http://127.0.0.1:3001${url}`, { ...init, headers: { host: '127.0.0.1:3001', ...init.headers } })
    const json = { 'content-type': 'application/json' }

    it.each<[number, string, Parameters<typeof call>[1]?]>([
      [200, '/health'],
      [200, '/api/teste?quantity=1'],
      [400, '/api/regra'],
      [403, '/api/teste', { headers: { host: 'site-malicioso.com' } }],
      [404, '/api/inexistente'],
      [413, '/api/teste', { method: 'POST', headers: json, body: ' '.repeat(1024 * 1024 + 1) }],
      [415, '/api/teste', { method: 'POST', body: 'x' }],
      [500, '/api/inesperado'],
    ])('vêm na resposta %i de %s', async (status, url, init) => {
      const response = await call(url, init)

      expect(response.status).toBe(status)
      expectSecurityHeaders(response.headers)
      expect(response.headers.get('cache-control')).toBe(url.startsWith('/api/') ? 'no-store' : null)
    })
  })
})

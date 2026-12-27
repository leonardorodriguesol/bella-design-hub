import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { quantitySchema, requiredTextSchema } from '../../../shared/src/common.ts'
import { createApp } from '../app.ts'
import { openDatabase } from '../db/client.ts'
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
})

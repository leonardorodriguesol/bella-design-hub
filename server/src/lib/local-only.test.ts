import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app.ts'
import { openDatabase } from '../db/client.ts'

const own = 'http://127.0.0.1:3001'

describe('proteção de acesso local', () => {
  let folder: string
  let connection: ReturnType<typeof openDatabase>

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
    connection = openDatabase(path.join(folder, 'test.db'))
  })

  afterEach(() => {
    connection.sqlite.close()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  function call(method: string, headers: Record<string, string> = {}, allowedOrigins?: string[]) {
    const app = createApp({ db: connection.db, allowedOrigins })
    app.on(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], '/api/teste', (c) => c.text('ok'))
    return app.request(`${own}/api/teste`, { method, headers: { host: '127.0.0.1:3001', ...headers } })
  }

  it.each(['127.0.0.1:3001', 'localhost:3001', '127.0.0.1', 'localhost'])('aceita o Host %s', async (host) => {
    expect((await call('GET', { host })).status).toBe(200)
  })

  it.each([
    'site-malicioso.com',
    'site-malicioso.com:3001',
    'localhost.site-malicioso.com',
    '127.0.0.1.site-malicioso.com',
    '192.168.0.10:3001',
  ])('recusa o Host %s com 403', async (host) => {
    expect((await call('GET', { host })).status).toBe(403)
  })

  it('protege também o /health', async () => {
    const app = createApp({ db: connection.db })

    const response = await app.request(`${own}/health`, { headers: { host: 'site-malicioso.com' } })

    expect(response.status).toBe(403)
  })

  it('aceita a Origin igual ao próprio Host', async () => {
    expect((await call('GET', { origin: own })).status).toBe(200)
  })

  it.each(['https://site-malicioso.com', 'http://localhost:5173', 'http://127.0.0.1:9999', 'null'])(
    'recusa a Origin %s com 403 quando a lista está vazia',
    async (origin) => {
      expect((await call('GET', { origin })).status).toBe(403)
    },
  )

  it('aceita a Origin liberada em allowedOrigins, sem cabeçalhos de CORS', async () => {
    const response = await call('GET', { origin: 'http://localhost:5173' }, ['http://localhost:5173'])

    expect(response.status).toBe(200)
    expect([...response.headers.keys()].filter((name) => name.startsWith('access-control'))).toEqual([])
  })

  it.each(['POST', 'PUT', 'PATCH'])('responde 415 a %s sem Content-Type JSON', async (method) => {
    expect((await call(method)).status).toBe(415)
    expect((await call(method, { 'content-type': 'text/plain' })).status).toBe(415)
    expect((await call(method, { 'content-type': 'application/x-www-form-urlencoded' })).status).toBe(415)
  })

  it.each(['POST', 'PUT', 'PATCH'])('aceita %s em JSON', async (method) => {
    expect((await call(method, { 'content-type': 'application/json; charset=utf-8' })).status).toBe(200)
  })

  it('não exige Content-Type no DELETE', async () => {
    expect((await call('DELETE')).status).toBe(200)
  })
})

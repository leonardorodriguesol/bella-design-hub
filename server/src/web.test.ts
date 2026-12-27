import { serve, type ServerType } from '@hono/node-server'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app.ts'
import { openDatabase } from './db/client.ts'
import { runMigrations } from './db/migrate.ts'
import { expectSecurityHeaders } from './test/security-headers.ts'

const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url))
const INDEX = '<!doctype html><title>Bella</title><div id="root"></div>'
const SCRIPT = 'console.log("bella")'
const SECRET = 'conteudo-fora-do-webDir'

describe('webDir', () => {
  let folder: string
  let database: ReturnType<typeof openDatabase>
  let server: ServerType
  let port: number

  beforeAll(async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
    const webDir = path.join(folder, 'web')
    fs.mkdirSync(path.join(webDir, 'assets'), { recursive: true })
    fs.writeFileSync(path.join(webDir, 'index.html'), INDEX)
    fs.writeFileSync(path.join(webDir, 'assets', 'app.js'), SCRIPT)
    // um nível acima do webDir, e em uma pasta vizinha com o mesmo começo de nome
    fs.writeFileSync(path.join(folder, 'package.json'), SECRET)
    fs.mkdirSync(path.join(folder, 'web-fora'))
    fs.writeFileSync(path.join(folder, 'web-fora', 'segredo.txt'), SECRET)

    database = openDatabase(path.join(folder, 'test.db'))
    runMigrations(database.db, migrationsDir)
    const app = createApp({ db: database.db, webDir })
    await new Promise<void>((resolve) => {
      server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (info) => {
        port = info.port
        resolve()
      })
    })
  })

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
    database.sqlite.close()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  /** `http.request` manda o caminho como está; o `fetch` resolveria os `..` antes de enviar. */
  const get = (url: string) =>
    new Promise<{ status: number; type: string; body: string }>((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path: url }, (response) => {
          let body = ''
          response.setEncoding('utf8')
          response.on('data', (chunk) => (body += chunk))
          response.on('end', () =>
            resolve({ status: response.statusCode!, type: response.headers['content-type'] ?? '', body }),
          )
        })
        .on('error', reject)
    })

  it.each(['/', '/index.html', '/orders', '/service-orders', '/service-orders?x=1'])(
    'GET %s abre a página do React',
    async (url) => {
      const response = await get(url)

      expect(response).toMatchObject({ status: 200, body: INDEX })
      expect(response.type).toContain('text/html')
    },
  )

  it('entrega os arquivos do build com o tipo certo', async () => {
    const response = await get('/assets/app.js')

    expect(response).toMatchObject({ status: 200, body: SCRIPT })
    expect(response.type).toContain('javascript')
  })

  it.each(['/', '/orders', '/assets/app.js'])('GET %s vem com os cabeçalhos de segurança', async (url) => {
    const response = await fetch(`http://127.0.0.1:${port}${url}`)

    expect(response.status).toBe(200)
    expectSecurityHeaders(response.headers)
    expect(response.headers.get('cache-control')).not.toBe('no-store')
  })

  it('/health e a API continuam respondendo', async () => {
    expect(await get('/health')).toMatchObject({ status: 200, body: 'Healthy' })
    expect(await get('/api/customers')).toMatchObject({ status: 200, body: '[]' })
    expect((await get('/')).body).toBe(INDEX)
  })

  it.each(['/api', '/api/inexistente', '/api/inexistente/outra', '/api/assets/app.js'])(
    'GET %s dá 404 em JSON, e não a página',
    async (url) => {
      const response = await get(url)

      expect(response.status).toBe(404)
      expect(response.type).toContain('application/json')
      expect(JSON.parse(response.body)).toEqual({ message: expect.any(String) })
    },
  )

  it.each([
    '/../package.json',
    '/%2e%2e/package.json',
    '/%2E%2E%2Fpackage.json',
    '/..%2fpackage.json',
    '/..%5cpackage.json',
    '/..\\package.json',
    '/assets/..%2f..%2fpackage.json',
    '/assets/%2e%2e%5c%2e%2e%5cpackage.json',
    '/%252e%252e%252fpackage.json',
    '/..%2fweb-fora%2fsegredo.txt',
    '//../package.json',
  ])('GET %s não entrega arquivo de fora do webDir', async (url) => {
    // sem isto o teste passaria com o webDir ignorado
    expect((await get('/assets/app.js')).body).toBe(SCRIPT)

    expect((await get(url)).body).not.toContain(SECRET)
  })
})

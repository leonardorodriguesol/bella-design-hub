import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../app.ts'
import { openDatabase, type Db } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'

const migrationsDir = fileURLToPath(new URL('../../drizzle', import.meta.url))

/**
 * Cliente HTTP dos testes: um por arquivo (`close()` no `afterAll`). Usa o app em memória com um
 * banco temporário ou, com `CONTRACT_BASE_URL`, o servidor daquele endereço (sem acesso ao banco).
 * O banco de lá não começa vazio: cada teste cria os próprios dados.
 */
export function createTestClient() {
  const baseUrl = process.env.CONTRACT_BASE_URL
  if (baseUrl) {
    return client(undefined, async (url, init) => fetch(new URL(url, baseUrl), init), () => {})
  }

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
  const { sqlite, db } = openDatabase(path.join(folder, 'test.db'))
  runMigrations(db, migrationsDir)
  const app = createApp({ db })

  return client(
    db,
    async (url, init) => app.request(`http://127.0.0.1${url}`, { ...init, headers: { ...init.headers, host: '127.0.0.1' } }),
    () => {
      sqlite.close()
      fs.rmSync(folder, { recursive: true, force: true })
    },
  )
}

type Send = (url: string, init: RequestInit & { headers: Record<string, string> }) => Promise<Response>

function client(db: Db | undefined, send: Send, close: () => void) {
  /** Texto vai como está, para testar JSON malformado. */
  const request = (method: string, url: string, body?: unknown) =>
    send(url, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: typeof body === 'string' || body === undefined ? body : JSON.stringify(body),
    })

  return {
    /** Indefinido contra um servidor externo. */
    db,
    get: (url: string) => request('GET', url),
    post: (url: string, body: unknown) => request('POST', url, body),
    put: (url: string, body: unknown) => request('PUT', url, body),
    patch: (url: string, body: unknown) => request('PATCH', url, body),
    delete: (url: string) => request('DELETE', url),
    close,
  }
}

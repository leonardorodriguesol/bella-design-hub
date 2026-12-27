import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../app.ts'
import { openDatabase } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'

const migrationsDir = fileURLToPath(new URL('../../drizzle', import.meta.url))

/** Cliente HTTP dos testes: um por arquivo (`close()` no `afterAll`), com o app em memória e um banco temporário. */
export function createTestClient() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
  const { sqlite, db } = openDatabase(path.join(folder, 'test.db'))
  runMigrations(db, migrationsDir)
  const app = createApp({ db })

  /** Texto vai como está, para testar JSON malformado. */
  const request = async (method: string, url: string, body?: unknown) =>
    app.request(`http://127.0.0.1${url}`, {
      method,
      headers: { host: '127.0.0.1', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: typeof body === 'string' || body === undefined ? body : JSON.stringify(body),
    })

  return {
    db,
    get: (url: string) => request('GET', url),
    post: (url: string, body: unknown) => request('POST', url, body),
    put: (url: string, body: unknown) => request('PUT', url, body),
    patch: (url: string, body: unknown) => request('PATCH', url, body),
    delete: (url: string) => request('DELETE', url),
    close: () => {
      sqlite.close()
      fs.rmSync(folder, { recursive: true, force: true })
    },
  }
}

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, BrowserWindow } from 'electron'
import { openDatabase } from '../../server/src/db/client.ts'
import { customers } from '../../server/src/db/schema.ts'
import { startServer } from '../../server/src/server.ts'

const TIMEOUT = 60_000
const logFile = path.join(os.tmpdir(), 'bella-design-hub-smoke-test.log')

/** Devolve o código de saída: 0 se deu certo, 1 se falhou (erro no arquivo de log). */
export async function runSmokeTest(folder: string, migrationsDir: string) {
  fs.rmSync(logFile, { force: true })
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo esgotado.')), TIMEOUT)
  })
  try {
    await Promise.race([check(folder, migrationsDir), timeout])
    return 0
  } catch (error) {
    fs.writeFileSync(logFile, error instanceof Error ? `${error.stack}\n` : `${String(error)}\n`)
    return 1
  } finally {
    clearTimeout(timer)
  }
}

async function check(folder: string, migrationsDir: string) {
  await app.whenReady()
  const databaseFile = path.join(folder, 'smoke.db')
  const server = await startServer({ databaseFile, migrationsDir, port: 0 })
  try {
    checkCustomer(databaseFile)

    const response = await fetch(`${server.url}/health`)
    const body = await response.text()
    if (response.status !== 200 || body !== 'Healthy') throw new Error(`/health respondeu ${response.status}: ${body}`)

    const window = new BrowserWindow({ show: false })
    await window.loadURL(`${server.url}/health`)
    window.close()
  } finally {
    await server.close()
  }
}

function checkCustomer(databaseFile: string) {
  const { sqlite, db } = openDatabase(databaseFile)
  try {
    const id = crypto.randomUUID()
    db.insert(customers).values({ id, name: 'Cliente de teste', createdAt: new Date().toISOString() }).run()
    if (!db.select().from(customers).all().some((customer) => customer.id === id)) {
      throw new Error('O cliente gravado não foi encontrado.')
    }
  } finally {
    sqlite.close()
  }
}

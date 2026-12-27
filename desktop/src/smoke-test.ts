import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'
import { openDatabase } from '../../server/src/db/client.ts'
import { customers } from '../../server/src/db/schema.ts'
import { startServer } from '../../server/src/server.ts'
import { createWindow } from './window.ts'

const TIMEOUT = 60_000
const CUSTOMER = 'Cliente do smoke test'
const logFile = path.join(os.tmpdir(), 'bella-design-hub-smoke-test.log')

type Folders = { migrationsDir: string; webDir: string }

/** Devolve o código de saída: 0 se deu certo, 1 se falhou (erro no arquivo de log). */
export async function runSmokeTest(folder: string, folders: Folders) {
  fs.rmSync(logFile, { force: true })
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo esgotado.')), TIMEOUT)
  })
  try {
    await Promise.race([check(folder, folders), timeout])
    return 0
  } catch (error) {
    fs.writeFileSync(logFile, error instanceof Error ? `${error.stack}\n` : `${String(error)}\n`)
    return 1
  } finally {
    clearTimeout(timer)
  }
}

async function check(folder: string, folders: Folders) {
  await app.whenReady()
  const databaseFile = path.join(folder, 'smoke.db')
  const server = await startServer({ ...folders, databaseFile, port: 0 })
  try {
    checkCustomer(databaseFile)

    const response = await fetch(`${server.url}/health`)
    const body = await response.text()
    if (response.status !== 200 || body !== 'Healthy') throw new Error(`/health respondeu ${response.status}: ${body}`)

    await checkScreen(server.url)
  } finally {
    await server.close()
  }
}

/** A tela de clientes só mostra o nome se o React carregou e falou com a API. */
async function checkScreen(serverUrl: string) {
  const window = createWindow(serverUrl)
  await window.loadURL(`${serverUrl}/customers`)
  const run = (code: string) => window.webContents.executeJavaScript(code) as Promise<boolean>
  // o limite de tempo é o do teste inteiro
  while (!(await run(`document.getElementById('root').innerText.includes(${JSON.stringify(CUSTOMER)})`))) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  if (!(await run(`typeof require === 'undefined' && typeof process === 'undefined'`))) {
    throw new Error('A tela tem acesso ao Node.')
  }
  window.close()
}

function checkCustomer(databaseFile: string) {
  const { sqlite, db } = openDatabase(databaseFile)
  try {
    const id = crypto.randomUUID()
    db.insert(customers).values({ id, name: CUSTOMER, createdAt: new Date().toISOString() }).run()
    if (!db.select().from(customers).all().some((customer) => customer.id === id)) {
      throw new Error('O cliente gravado não foi encontrado.')
    }
  } finally {
    sqlite.close()
  }
}

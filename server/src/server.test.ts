import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from './db/client.ts'
import { customers } from './db/schema.ts'
import { startServer } from './server.ts'

const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url))

/** Os demais endereços desta máquina: o loopback IPv6 e os IPv4 de rede. */
const otherAddresses = [
  '::1',
  ...Object.values(os.networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address),
]

function accepts(host: string, port: number) {
  return new Promise<boolean>((resolve) => {
    const socket = net.connect({ host, port })
    const finish = (connected: boolean) => {
      socket.destroy()
      resolve(connected)
    }
    socket.setTimeout(1000, () => finish(false))
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
  })
}

describe('startServer', () => {
  let folder: string
  let databaseFile: string

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
    databaseFile = path.join(folder, 'data', 'test.db')
  })

  afterEach(() => {
    fs.rmSync(folder, { recursive: true, force: true })
  })

  const start = () => startServer({ databaseFile, migrationsDir, port: 0 })

  function countMigrations() {
    const { sqlite } = openDatabase(databaseFile)
    const total = sqlite.prepare('select count(*) from __drizzle_migrations').pluck().get()
    sqlite.close()
    return total
  }

  it('escuta só em 127.0.0.1, em uma porta livre, e responde /health', async () => {
    const server = await start()

    // fecha mesmo se falhar, para o banco não ficar preso na pasta temporária
    try {
      expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:[1-9]\d*$/)
      const response = await fetch(`${server.url}/health`)
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('Healthy')
      const port = Number(new URL(server.url).port)
      for (const host of otherAddresses) {
        expect(await accepts(host, port), `aceitou conexão em ${host}`).toBe(false)
      }
    } finally {
      await server.close()
    }
  })

  it('não refaz as migrações nem perde dados ao iniciar de novo', async () => {
    await (await start()).close()
    const migrated = countMigrations()
    const { sqlite, db } = openDatabase(databaseFile)
    db.insert(customers).values({ id: crypto.randomUUID(), name: 'Ana', createdAt: new Date().toISOString() }).run()
    sqlite.close()

    await (await start()).close()

    expect(countMigrations()).toBe(migrated)
    const reopened = openDatabase(databaseFile)
    expect(reopened.db.select().from(customers).all().map((customer) => customer.name)).toEqual(['Ana'])
    reopened.sqlite.close()
  })
})

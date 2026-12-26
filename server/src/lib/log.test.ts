import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app.ts'
import { openDatabase } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'
import { createFileLog, describeError } from './log.ts'

const migrationsDir = path.join(import.meta.dirname, '../../drizzle')
let folder: string

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-test-'))
})

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true })
})

describe('log de erros', () => {
  it('registra o erro de consulta sem os dados do cliente', async () => {
    const { sqlite, db } = openDatabase(path.join(folder, 'test.db'))
    runMigrations(db, migrationsDir)
    sqlite.exec("create trigger falha before insert on customers begin select raise(abort, 'gravacao recusada'); end")
    const logged: string[] = []
    const app = createApp({ db, log: (message) => logged.push(message) })
    const customer = {
      name: 'Joana Sigilosa\n    at Rua Secreta',
      email: 'joana@segredo.com',
      phone: '11 91234-5678',
      address: 'Travessa Oculta, 7',
    }

    const response = await app.request('http://127.0.0.1:3001/api/customers', {
      method: 'POST',
      headers: { host: '127.0.0.1:3001', 'content-type': 'application/json' },
      body: JSON.stringify(customer),
    })
    sqlite.close()

    expect(response.status).toBe(500)
    const log = logged.join('\n')
    expect(log).toContain('POST /api/customers')
    expect(log).toContain('SQLITE_CONSTRAINT_TRIGGER')
    expect(log).toContain('gravacao recusada')
    expect(log).toMatch(/\n\s+at /)
    for (const secret of ['Joana', 'Rua Secreta', 'segredo', '91234', 'Oculta']) expect(log).not.toContain(secret)
  })

  it('omite a mensagem de outros erros e o que não é erro', () => {
    const error = new SyntaxError('Unexpected token em "Maria"', { cause: 'Maria' })

    const text = describeError(error)

    expect(text).toContain('SyntaxError')
    expect(text).not.toContain('Maria')
    expect(describeError('Maria')).not.toContain('Maria')
  })

  it('mantém o caminho no erro de arquivo', () => {
    const missing = path.join(folder, 'nao-existe')
    let error: unknown
    try {
      fs.readFileSync(missing)
    } catch (caught) {
      error = caught
    }

    expect(describeError(error)).toContain('nao-existe')
  })

  it('limita o tamanho, guardando só o arquivo anterior', () => {
    const file = path.join(folder, 'logs', 'programa.log')
    const log = createFileLog(file, 200)

    for (let index = 0; index < 50; index++) log(`registro ${index} ${'x'.repeat(40)}`)
    log('y'.repeat(1000))

    expect(fs.readdirSync(path.dirname(file)).sort()).toEqual(['programa.log', 'programa.log.1'])
    expect(fs.statSync(file).size).toBeLessThanOrEqual(200)
    expect(fs.statSync(`${file}.1`).size).toBeLessThanOrEqual(200)
  })

  it('não falha quando não consegue gravar', () => {
    // a pasta do log é um arquivo
    fs.writeFileSync(path.join(folder, 'arquivo'), '')

    expect(() => createFileLog(path.join(folder, 'arquivo', 'programa.log'))('teste')).not.toThrow()
  })
})

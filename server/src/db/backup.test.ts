import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addCustomers,
  createDamagedDatabase,
  createDatabase,
  filesIn,
  integrityOf,
  migrationsDir,
  olderMigrationsDir,
  readCustomers,
  snapshot,
} from '../test/backup-fixtures.ts'
import { checkBackupFile, exportBackup, InvalidBackupError, restoreBackup, runDailyBackup } from './backup.ts'
import { openDatabase } from './client.ts'

let folder: string
let databaseFile: string
let backupsDir: string
const connections: Database.Database[] = []

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-backup-'))
  databaseFile = path.join(folder, 'data', 'bella-design-hub.db')
  backupsDir = path.join(folder, 'data', 'backups')
})

afterEach(() => {
  vi.restoreAllMocks()
  syncBuiltinESMExports()
  for (const sqlite of connections.splice(0)) sqlite.close()
  fs.rmSync(folder, { recursive: true, force: true })
})

function open(file = databaseFile) {
  const { sqlite } = openDatabase(file)
  connections.push(sqlite)
  return sqlite
}

/** Meio-dia local: a data é a mesma em UTC e no fuso do computador. */
const day = (dayOfMonth: number, hour = 12) => new Date(2026, 2, dayOfMonth, hour)

/** Faz a primeira chamada de `fs[method]` que gravaria em `target` falhar como disco cheio. */
function failOnce(target: string) {
  const state = { failed: false }
  const wrap = (holder: object, method: string, isAsync: boolean, writesPartialFile: boolean) => {
    const functions = holder as Record<string, (...args: unknown[]) => unknown>
    const original = functions[method].bind(holder)
    vi.spyOn(functions, method).mockImplementation((...args: unknown[]) => {
      if (state.failed || path.resolve(String(args[1])) !== path.resolve(target)) return original(...args)
      state.failed = true
      if (writesPartialFile) fs.writeFileSync(target, 'metade')
      const error = Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' })
      if (isAsync) return Promise.reject(error)
      throw error
    })
  }
  wrap(fs, 'renameSync', false, false)
  wrap(fs, 'copyFileSync', false, true)
  wrap(fs.promises, 'rename', true, false)
  wrap(fs.promises, 'copyFile', true, true)
  syncBuiltinESMExports()
  return state
}

describe('exportBackup', () => {
  let destination: string
  let exportFolder: string

  beforeEach(() => {
    createDatabase(databaseFile, ['Ana', 'Bia'])
    exportFolder = path.join(folder, 'pendrive')
    fs.mkdirSync(exportFolder)
    destination = path.join(exportFolder, 'meu-backup.db')
  })

  it('grava, com o banco em uso, uma cópia íntegra e com os mesmos dados', async () => {
    const sqlite = open()

    await exportBackup(sqlite, destination)

    expect(integrityOf(destination)).toBe('ok')
    expect(readCustomers(destination)).toEqual(['Ana', 'Bia'])
    expect(filesIn(exportFolder)).toEqual(['meu-backup.db'])
    expect(sqlite.prepare('select count(*) from customers').pluck().get()).toBe(2)
  })

  it('aceita caminho com espaço, acento e apóstrofo', async () => {
    const odd = path.join(exportFolder, "cópia d'agosto.db")

    await exportBackup(open(), odd)

    expect(readCustomers(odd)).toEqual(['Ana', 'Bia'])
  })

  it('substitui o arquivo que o usuário escolheu sobrescrever', async () => {
    fs.writeFileSync(destination, 'backup velho')

    await exportBackup(open(), destination)

    expect(readCustomers(destination)).toEqual(['Ana', 'Bia'])
  })

  it('falha em pasta que não existe, sem deixar nada', async () => {
    const sqlite = open()
    const before = snapshot(folder)

    await expect(async () => exportBackup(sqlite, path.join(folder, 'sumiu', 'x.db'))).rejects.toThrow()

    expect(snapshot(folder)).toEqual(before)
  })

  it('falha quando o destino não pode ser substituído, sem deixar arquivo temporário', async () => {
    fs.mkdirSync(destination)
    const sqlite = open()

    await expect(async () => exportBackup(sqlite, destination)).rejects.toThrow()

    expect(filesIn(exportFolder)).toEqual(['meu-backup.db'])
    expect(filesIn(destination)).toEqual([])
  })

  it('com disco cheio na troca, mantém o arquivo anterior e não deixa sobra', async () => {
    fs.writeFileSync(destination, 'backup velho')
    const sqlite = open()
    const failure = failOnce(destination)

    const result = await (async () => exportBackup(sqlite, destination))().then(
      () => 'gravou',
      () => 'falhou',
    )

    // a cópia termina em uma troca de nome ou em uma cópia para o destino
    expect(failure.failed).toBe(true)
    expect(result).toBe('falhou')
    expect(filesIn(exportFolder)).toEqual(['meu-backup.db'])
    expect(fs.readFileSync(destination, 'utf8')).toBe('backup velho')
  })

  it('quando a cópia para no meio, não deixa arquivo pela metade', async () => {
    const damagedFile = path.join(folder, 'danificado.db')
    createDamagedDatabase(damagedFile)
    fs.writeFileSync(destination, 'backup velho')
    const sqlite = open(damagedFile)

    await expect(async () => exportBackup(sqlite, destination)).rejects.toThrow()

    expect(filesIn(exportFolder)).toEqual(['meu-backup.db'])
    expect(fs.readFileSync(destination, 'utf8')).toBe('backup velho')
  })
})

describe('runDailyBackup', () => {
  beforeEach(() => createDatabase(databaseFile, ['Ana']))

  const daily = (dayOfMonth: number) => `bella-2026-03-${String(dayOfMonth).padStart(2, '0')}.db`

  it('cria a pasta e a cópia do dia', async () => {
    await runDailyBackup(open(), backupsDir, day(5))

    expect(filesIn(backupsDir)).toEqual([daily(5)])
    expect(integrityOf(path.join(backupsDir, daily(5)))).toBe('ok')
    expect(readCustomers(path.join(backupsDir, daily(5)))).toEqual(['Ana'])
  })

  it('não refaz a cópia que já existe no mesmo dia', async () => {
    const sqlite = open()
    await runDailyBackup(sqlite, backupsDir, day(5, 8))
    addCustomers(databaseFile, 'Bia')

    await runDailyBackup(sqlite, backupsDir, day(5, 18))

    expect(filesIn(backupsDir)).toEqual([daily(5)])
    expect(readCustomers(path.join(backupsDir, daily(5)))).toEqual(['Ana'])
  })

  it('de 9 dias, mantém as 7 mais novas e não apaga outros arquivos', async () => {
    const others = [
      'antes-de-atualizar-antiga.db',
      'antes-de-restaurar-antiga.db',
      'bella-2020-01-01.db.bak',
      'bella-antigo.db',
      'minha-copia-bella-2020-01-01.db',
      'notas.txt',
    ]
    fs.mkdirSync(backupsDir, { recursive: true })
    for (const name of others) fs.writeFileSync(path.join(backupsDir, name), name)
    const sqlite = open()

    for (let dayOfMonth = 1; dayOfMonth <= 9; dayOfMonth++) await runDailyBackup(sqlite, backupsDir, day(dayOfMonth))

    expect(filesIn(backupsDir)).toEqual([...others, ...[3, 4, 5, 6, 7, 8, 9].map(daily)].sort())
  })

  it('quando a cópia falha, não apaga as antigas nem deixa arquivo pela metade, e refaz depois', async () => {
    const sqlite = open()
    for (let dayOfMonth = 1; dayOfMonth <= 7; dayOfMonth++) await runDailyBackup(sqlite, backupsDir, day(dayOfMonth))
    const before = filesIn(backupsDir)
    const failure = failOnce(path.join(backupsDir, daily(8)))

    await expect(async () => runDailyBackup(sqlite, backupsDir, day(8))).rejects.toThrow()

    expect(failure.failed).toBe(true)
    expect(filesIn(backupsDir)).toEqual(before)

    await runDailyBackup(sqlite, backupsDir, day(8))
    expect(readCustomers(path.join(backupsDir, daily(8)))).toEqual(['Ana'])
  })
})

describe('restauração', () => {
  let backupFile: string

  beforeEach(() => {
    createDatabase(databaseFile, ['Atual'])
    backupFile = path.join(folder, 'escolhido.db')
    createDatabase(backupFile, ['Do backup'])
  })

  const restore = async (now = day(10)) => restoreBackup({ backupFile, databaseFile, backupsDir, migrationsDir, now })
  const check = async () => checkBackupFile(backupFile, migrationsDir)

  const safetyCopies = () => filesIn(backupsDir).filter((name) => /^antes-de-restaurar-.+\.db$/.test(name))

  const alter = (sql: string) => {
    const sqlite = new Database(backupFile)
    sqlite.pragma('foreign_keys = OFF')
    sqlite.exec(sql)
    sqlite.close()
  }

  const TRIGGER = 'create trigger espiao after insert on customers begin delete from customers; end'

  /** Muda o tipo gravado do gatilho. Com 'TRIGGER', o SQLite ainda o executa. */
  const disguiseTrigger = (type: string | null) => {
    alter(TRIGGER)
    const sqlite = new Database(backupFile)
    sqlite.unsafeMode()
    sqlite.pragma('writable_schema = ON')
    const { changes } = sqlite.prepare("update sqlite_master set type = ? where name = 'espiao'").run(type)
    sqlite.close()
    expect(changes).toBe(1)
  }

  it('explica que o backup tem comandos estranhos, antes de ensaiar a migração', async () => {
    fs.rmSync(backupFile)
    createDatabase(backupFile, ['Antigo'], olderMigrationsDir(folder))
    // se a migração rodasse antes, este gatilho trocaria a mensagem por outra
    alter(`create trigger espiao before insert on __drizzle_migrations begin select raise(abort, 'rodou'); end`)

    await expect(check()).rejects.toThrow(
      'O backup tem comandos que não são do Bella Design Hub e não pode ser restaurado.',
    )
  })

  it('só conferir um backup válido, para depois cancelar, não muda nada', async () => {
    const before = snapshot(folder)

    await check()

    expect(snapshot(folder)).toEqual(before)
  })

  it('traz os dados do backup, guarda os anteriores e mantém o arquivo escolhido', async () => {
    const chosen = fs.readFileSync(backupFile)

    await restore()

    expect(readCustomers(databaseFile)).toEqual(['Do backup'])
    expect(integrityOf(databaseFile)).toBe('ok')
    expect(safetyCopies()).toHaveLength(1)
    expect(readCustomers(path.join(backupsDir, safetyCopies()[0]))).toEqual(['Atual'])
    expect(fs.readFileSync(backupFile).equals(chosen)).toBe(true)
    expect(filesIn(path.dirname(databaseFile))).toEqual(['backups', 'bella-design-hub.db'])
  })

  it('restaura uma cópia feita pela exportação', async () => {
    const exported = path.join(folder, 'exportado.db')
    await exportBackup(open(), exported)
    connections.splice(0).forEach((sqlite) => sqlite.close())
    addCustomers(databaseFile, 'Depois')
    backupFile = exported

    await restore()

    expect(readCustomers(databaseFile)).toEqual(['Atual'])
  })

  it('aceita o backup de uma versão mais antiga, para migrar ao reiniciar', async () => {
    fs.rmSync(backupFile)
    createDatabase(backupFile, ['Antigo'], olderMigrationsDir(folder))

    await check()
    await restore()

    expect(readCustomers(databaseFile)).toEqual(['Antigo'])
  })

  it('mantém as 3 cópias de segurança mais novas e não apaga outros arquivos', async () => {
    const others = ['antes-de-atualizar-antiga.db', 'bella-2026-03-01.db', 'notas.txt']
    fs.mkdirSync(backupsDir, { recursive: true })
    for (const name of others) fs.writeFileSync(path.join(backupsDir, name), name)

    for (let turn = 1; turn <= 5; turn++) {
      addCustomers(databaseFile, `Vez ${turn}`)
      await restore(day(10 + turn))
    }

    const marks = safetyCopies().map((name) =>
      readCustomers(path.join(backupsDir, name)).find((customer) => customer.startsWith('Vez')),
    )
    expect(marks.sort()).toEqual(['Vez 3', 'Vez 4', 'Vez 5'])
    expect(filesIn(backupsDir)).toEqual(expect.arrayContaining(others))
  })

  it.each<[string, () => void]>([
    ['não é um banco', () => fs.writeFileSync(backupFile, 'isto não é um banco '.repeat(500))],
    ['está vazio', () => fs.writeFileSync(backupFile, '')],
    [
      'está pela metade',
      () => {
        const content = fs.readFileSync(backupFile)
        fs.writeFileSync(backupFile, content.subarray(0, content.length / 2))
      },
    ],
    [
      'está corrompido',
      () => {
        fs.rmSync(backupFile)
        createDamagedDatabase(backupFile)
      },
    ],
    [
      'é de outro programa',
      () => {
        fs.rmSync(backupFile)
        const sqlite = new Database(backupFile)
        sqlite.exec('create table customers (id text, name text); create table fotos (id integer)')
        sqlite.close()
      },
    ],
    ['não tem uma tabela do sistema', () => alter('drop table expenses')],
    [
      'tem chave estrangeira quebrada',
      () =>
        alter(`insert into orders (id, code, customer_id, status, total_amount_cents, created_at)
          values ('o1', 'P1', 'nao-existe', 0, 0, '2026-02-01T12:00:00.000Z')`),
    ],
    [
      'é de uma versão mais nova',
      () => alter("insert into __drizzle_migrations (hash, created_at) values ('futura', 9999999999999)"),
    ],
    ['tem um gatilho', () => alter(TRIGGER)],
    ['tem um gatilho com o tipo em maiúsculas', () => disguiseTrigger('TRIGGER')],
    ['tem um gatilho sem tipo', () => disguiseTrigger(null)],
    ['tem um gatilho disfarçado de tabela', () => disguiseTrigger('table')],
    ['tem um gatilho disfarçado de índice', () => disguiseTrigger('index')],
    ['tem uma view', () => alter('create view resumo as select name from customers')],
    [
      'é de uma versão antiga e tem um gatilho',
      () => {
        fs.rmSync(backupFile)
        createDatabase(backupFile, ['Antigo'], olderMigrationsDir(folder))
        alter(TRIGGER)
      },
    ],
  ])('recusa o arquivo que %s, com mensagem em português e sem mudar nada', async (_, spoil) => {
    spoil()
    const before = snapshot(folder)

    for (const action of [check, restore]) {
      const error = await action().then(
        () => undefined,
        (reason: unknown) => reason,
      )
      expect(error).toBeInstanceOf(InvalidBackupError)
      const { message } = error as Error
      expect(message).toMatch(/arquivo|backup|banco/i)
      expect(message).not.toMatch(/sqlite|database|malformed/i)
    }

    expect(snapshot(folder)).toEqual(before)
  })

  it('recusa um arquivo que não existe, sem criá-lo nem mudar nada', async () => {
    fs.rmSync(backupFile)
    const before = snapshot(folder)

    await expect(check()).rejects.toThrow(InvalidBackupError)
    await expect(restore()).rejects.toThrow(InvalidBackupError)

    expect(snapshot(folder)).toEqual(before)
  })

  it('não troca o banco se não conseguir guardar os dados atuais', async () => {
    // um arquivo no lugar da pasta impede a cópia, como em uma pasta sem permissão
    fs.writeFileSync(backupsDir, 'não é uma pasta')
    const before = snapshot(folder)

    await expect(restore()).rejects.toThrow()

    expect(snapshot(folder)).toEqual(before)
  })

  it('se a troca do arquivo falhar, o banco anterior volta inteiro', async () => {
    const failure = failOnce(databaseFile)

    await expect(restore()).rejects.toThrow()

    expect(failure.failed).toBe(true)
    expect(integrityOf(databaseFile)).toBe('ok')
    expect(readCustomers(databaseFile)).toEqual(['Atual'])
    expect(filesIn(path.dirname(databaseFile)).filter((name) => name !== 'backups')).toEqual(['bella-design-hub.db'])
  })

  it('apaga o -journal antigo, para ele não ser aplicado ao banco restaurado', async () => {
    fs.writeFileSync(`${databaseFile}-journal`, 'sobra de outra execução')

    await restore()

    expect(fs.existsSync(`${databaseFile}-journal`)).toBe(false)
    expect(readCustomers(databaseFile)).toEqual(['Do backup'])
    expect(integrityOf(databaseFile)).toBe('ok')
  })

  it('com um -journal de gravação interrompida, guarda os dados confirmados e restaura o backup', async () => {
    addCustomers(databaseFile, ...Array.from({ length: 300 }, (_, index) => `Z${index} ${'x'.repeat(200)}`))
    const committed = readCustomers(databaseFile)
    // fotografa o banco e o journal no meio de uma gravação, como em uma queda de energia
    const sqlite = new Database(databaseFile)
    sqlite.pragma('cache_size = 1')
    sqlite.exec("begin; update customers set name = name || ' não confirmado'")
    const halfWritten = fs.readFileSync(databaseFile)
    const journal = fs.readFileSync(`${databaseFile}-journal`)
    sqlite.exec('rollback')
    sqlite.close()
    fs.writeFileSync(databaseFile, halfWritten)
    fs.writeFileSync(`${databaseFile}-journal`, journal)

    await restore()

    expect(fs.existsSync(`${databaseFile}-journal`)).toBe(false)
    expect(integrityOf(databaseFile)).toBe('ok')
    expect(readCustomers(databaseFile)).toEqual(['Do backup'])
    expect(readCustomers(path.join(backupsDir, safetyCopies()[0]))).toEqual(committed)
  })
})

describe('decisões da execução', () => {
  const restoreFrom = async (backupFile: string, now = day(10)) =>
    restoreBackup({ backupFile, databaseFile, backupsDir, migrationsDir, now })

  const createBackup = () => {
    const backupFile = path.join(folder, 'escolhido.db')
    createDatabase(backupFile, ['Do backup'])
    return backupFile
  }

  describe('banco atual danificado', () => {
    const journal = 'gravação interrompida'
    let damaged: Buffer

    beforeEach(() => {
      createDamagedDatabase(databaseFile)
      damaged = fs.readFileSync(databaseFile)
    })

    it('restaura e guarda o danificado como está', async () => {
      await restoreFrom(createBackup())

      expect(readCustomers(databaseFile)).toEqual(['Do backup'])
      expect(filesIn(backupsDir)).toEqual(['antes-de-restaurar-2026-03-10-120000.db'])
      expect(fs.readFileSync(path.join(backupsDir, filesIn(backupsDir)[0])).equals(damaged)).toBe(true)
    })

    it('restaura também quando o arquivo atual nem é um banco', async () => {
      fs.writeFileSync(databaseFile, 'isto não é um banco')

      await restoreFrom(createBackup())

      expect(readCustomers(databaseFile)).toEqual(['Do backup'])
      expect(fs.readFileSync(path.join(backupsDir, filesIn(backupsDir)[0]), 'utf8')).toBe('isto não é um banco')
    })

    it('guarda o -journal junto e não o aplica ao banco restaurado', async () => {
      fs.writeFileSync(`${databaseFile}-journal`, journal)

      await restoreFrom(createBackup())

      const [copy, copyJournal, ...rest] = filesIn(backupsDir)
      expect(rest).toEqual([])
      expect(copyJournal).toBe(`${copy}-journal`)
      expect(fs.readFileSync(path.join(backupsDir, copy)).equals(damaged)).toBe(true)
      expect(fs.readFileSync(path.join(backupsDir, copyJournal), 'utf8')).toBe(journal)
      expect(filesIn(path.dirname(databaseFile))).toEqual(['backups', 'bella-design-hub.db'])
    })

    it('se a troca falhar, o danificado e o -journal continuam como estavam', async () => {
      const backupFile = createBackup()
      fs.writeFileSync(`${databaseFile}-journal`, journal)
      const failure = failOnce(databaseFile)

      await expect(restoreFrom(backupFile)).rejects.toThrow()

      expect(failure.failed).toBe(true)
      expect(fs.readFileSync(databaseFile).equals(damaged)).toBe(true)
      expect(fs.readFileSync(`${databaseFile}-journal`, 'utf8')).toBe(journal)
    })

    it('se não conseguir guardar o danificado, não troca', async () => {
      const backupFile = createBackup()
      fs.writeFileSync(backupsDir, 'não é uma pasta')
      const before = snapshot(folder)

      await expect(restoreFrom(backupFile)).rejects.toThrow()

      expect(snapshot(folder)).toEqual(before)
    })
  })

  it('com o banco ausente, restaura sem cópia de segurança', async () => {
    await restoreFrom(createBackup())

    expect(readCustomers(databaseFile)).toEqual(['Do backup'])
    expect(filesIn(backupsDir)).toEqual([])
  })

  it('volta atrás restaurando a cópia de segurança, mesmo com o relógio atrasado', async () => {
    createDatabase(databaseFile, ['Atual'])
    const backupFile = createBackup()
    for (const dayOfMonth of [11, 12, 13]) await restoreFrom(backupFile, day(dayOfMonth))
    addCustomers(databaseFile, 'Novo')

    await restoreFrom(path.join(backupsDir, 'antes-de-restaurar-2026-03-11-120000.db'), day(1))

    expect(readCustomers(databaseFile)).toEqual(['Atual'])
    expect(readCustomers(path.join(backupsDir, 'antes-de-restaurar-2026-03-01-120000.db'))).toContain('Novo')
  })

  it('recusa um backup com gravação interrompida ao lado', async () => {
    createDatabase(databaseFile, ['Atual'])
    const backupFile = createBackup()
    fs.writeFileSync(`${backupFile}-journal`, 'gravação interrompida')
    const before = snapshot(folder)

    await expect(restoreFrom(backupFile)).rejects.toThrow(InvalidBackupError)

    expect(snapshot(folder)).toEqual(before)
  })

  it.each([
    ['o banco em uso', 'bella-design-hub.db'],
    ['o banco em uso, com maiúsculas', 'BELLA-Design-Hub.DB'],
    ['o -journal', 'bella-design-hub.db-journal'],
    ['o -wal', 'bella-design-hub.db-wal'],
    ['o -shm', 'bella-design-hub.db-shm'],
  ])('recusa exportar por cima de %s', async (_, name) => {
    createDatabase(databaseFile, ['Ana'])
    const sqlite = open()
    const before = snapshot(folder)

    const target = path.join(path.dirname(databaseFile), '..', 'data', name)
    await expect(async () => exportBackup(sqlite, target)).rejects.toThrow(/em uso pelo programa/)

    expect(snapshot(folder)).toEqual(before)
    expect(sqlite.prepare('select name from customers').pluck().all()).toEqual(['Ana'])
  })

  it('usa a data local do computador, do começo ao fim do dia', async () => {
    createDatabase(databaseFile, ['Ana'])
    const sqlite = open()

    await runDailyBackup(sqlite, backupsDir, new Date(2026, 2, 5, 0, 5))
    await runDailyBackup(sqlite, backupsDir, new Date(2026, 2, 5, 23, 55))
    expect(filesIn(backupsDir)).toEqual(['bella-2026-03-05.db'])

    await runDailyBackup(sqlite, backupsDir, new Date(2026, 2, 6, 0, 5))
    expect(filesIn(backupsDir)).toEqual(['bella-2026-03-05.db', 'bella-2026-03-06.db'])
  })
})

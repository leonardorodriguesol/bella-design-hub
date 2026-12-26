import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../app.ts'
import { openDatabase, type Db } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'

const migrationsDir = fileURLToPath(new URL('../../drizzle', import.meta.url))

/** Os testes rodam contra a API de referência (.NET), e não contra o app em memória. */
export const external = Boolean(process.env.CONTRACT_BASE_URL)

/** Diferenças intencionais em relação ao .NET, as da lista do plano da migração. */
type Difference =
  | '409 em vez de 500'
  | 'formato das datas'
  | 'textos de validação em português'
  | 'corpo do 404 e do 400'
  | 'despesa zero ou negativa'
  | 'dinheiro com 3 casas'
  | 'enum fora da lista'
  | 'scheduledDate obrigatória'
  | 'peças de mesmo nome na soma'
  | 'ordenação alfabética'
  | 'PATCH da OS devolve o registro completo'
  | 'isExtra'
  | 'PUT de pedido sem status'
  | 'createdFrom e createdTo só com a data'
  | 'soma de produção acima de 2147483647'
  | 'product da produção com parts'
  | 'id que não é UUID'
  // erros antigos do .NET, corrigidos no servidor novo
  | 'campo ausente ou número em texto'
  | 'valor acima do limite'
  | 'soma na produção depois de mudar as peças'
  | 'quantidade de peça acima do limite'
  | 'código repetido no mesmo segundo'
  | 'despesas da mesma data sem ordem'
  | 'itens do pedido sem ordem'
  | 'POST e PUT da OS sem o registro completo'
  | 'filtro de data fora do formato'

/** Para `it.skipIf`: o teste cobre uma diferença intencional e é pulado só contra o .NET. */
export const differs = (reason: Difference | undefined) => external && reason !== undefined

/** Agrupa os casos de uma tabela pelo motivo de pulá-los contra o .NET; sem motivo, o caso é comparado. */
export function byDifference<T extends [string, ...unknown[]]>(cases: T[], reasons: Record<string, Difference>) {
  const groups = new Map<Difference | undefined, T[]>()
  for (const item of cases) groups.set(reasons[item[0]], [...(groups.get(reasons[item[0]]) ?? []), item])
  return [...groups]
}

/**
 * Cliente HTTP dos testes: um por arquivo (`close()` no `afterAll`). Usa o app em memória com um
 * banco temporário ou, com `CONTRACT_BASE_URL`, o servidor daquele endereço (sem acesso ao banco).
 * O banco de lá não começa vazio: cada teste cria os próprios dados.
 */
export function createTestClient() {
  const baseUrl = process.env.CONTRACT_BASE_URL
  if (baseUrl) {
    return client(undefined, referenceSend(baseUrl), () => {})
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

/**
 * Traduz só o formato das datas, que é diferença intencional, para o resto poder ser comparado:
 * o .NET não lê `YYYY-MM-DD` em despesas e pedidos, devolve essas datas com hora e os instantes
 * com mais de 3 casas. Os testes sobre o formato em si são pulados contra ele.
 */
function referenceSend(baseUrl: string): Send {
  // instante encurtado -> original, para o filtro por createdAt comparar com o valor gravado
  const instants = new Map<string, string>()
  const withTime = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value)

  return async (path, init) => {
    const url = new URL(path, baseUrl)
    const dateFilters = url.pathname === '/api/expenses' ? ['startDate', 'endDate'] : []
    for (const name of [...dateFilters, 'createdFrom', 'createdTo']) {
      const value = url.searchParams.get(name)
      if (value) url.searchParams.set(name, dateFilters.includes(name) ? withTime(value) : (instants.get(value) ?? value))
    }
    const body =
      typeof init.body === 'string'
        ? init.body.replace(
            /"(expenseDate|deliveryDate)":"(\d{4}-\d{2}-\d{2})"/g,
            (_match, name: string, value: string) => `"${name}":"${withTime(value)}"`,
          )
        : init.body

    const response = await fetch(url, { ...init, body })
    if (response.status === 204) return response
    const text = (await response.text())
      .replace(/"(expenseDate|deliveryDate)":"(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z"/g, '"$1":"$2"')
      .replace(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?Z/g, (original, seconds: string, fraction = '.') => {
        const short = `${seconds}${`${fraction}000`.slice(0, 4)}Z`
        instants.set(short, original)
        return short
      })
    return new Response(text, { status: response.status, headers: response.headers })
  }
}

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

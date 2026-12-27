// Converte os dados do sistema antigo em um backup do programa: npm run import:old -- dados.json importado.db
// Nunca importar em server/src nem em desktop/: serve só para a mudança de sistema.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { openDatabase, type Db } from '../src/db/client.ts'
import { runMigrations } from '../src/db/migrate.ts'
import {
  customers,
  expenses,
  orderItems,
  orders,
  productionScheduleParts,
  productionSchedules,
  productParts,
  products,
  serviceOrderItems,
  serviceOrders,
} from '../src/db/schema.ts'
import { toCents } from '../src/lib/money.ts'
import { ExpenseCategory, OrderStatus, ProductionStatus, ServiceOrderStatus } from '../../shared/src/enums.ts'

const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url))

const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString())
/** Eram instantes; o dia escolhido na tela é o dia em UTC. */
const day = instant.transform((value) => value.slice(0, 10))
const cents = z.number().transform(toCents)
const text = z.string().nullable()
const quantity = z.int()
const dates = { CreatedAt: instant, UpdatedAt: instant.nullable() }
const part = { Id: z.string(), Name: z.string(), Measurements: text, Quantity: quantity }
const item = { Id: z.string(), Description: z.string(), Quantity: quantity, UnitPrice: cents }

const oldDataSchema = z.object({
  customers: z.array(z.object({ Id: z.string(), Name: z.string(), Email: text, Phone: text, Address: text, ...dates })),
  products: z.array(
    z.object({ Id: z.string(), Name: z.string(), Description: text, DefaultSalePrice: cents, IsActive: z.boolean(), ...dates }),
  ),
  product_parts: z.array(z.object({ ...part, ProductId: z.string() })),
  expenses: z.array(
    z.object({
      Id: z.string(),
      Description: z.string(),
      Amount: cents,
      Category: z.literal(Object.values(ExpenseCategory)),
      ExpenseDate: day,
      Notes: text,
      ...dates,
    }),
  ),
  orders: z.array(
    z.object({
      Id: z.string(),
      Code: z.string(),
      CustomerId: z.string(),
      Status: z.literal(Object.values(OrderStatus)),
      TotalAmount: cents,
      DeliveryDate: day.nullable(),
      ...dates,
    }),
  ),
  order_items: z.array(z.object({ ...item, OrderId: z.string(), ProductId: text })),
  production_schedules: z.array(
    z.object({
      Id: z.string(),
      ProductId: z.string(),
      ScheduledDate: z.iso.date(),
      Quantity: quantity,
      Status: z.literal(Object.values(ProductionStatus)),
      ...dates,
    }),
  ),
  production_schedule_parts: z.array(z.object({ ...part, ProductionScheduleId: z.string() })),
  service_orders: z.array(
    z.object({
      Id: z.string(),
      OrderId: z.string(),
      CustomerId: z.string(),
      ScheduledDate: z.iso.date(),
      Status: z.literal(Object.values(ServiceOrderStatus)),
      Responsible: text,
      Notes: text,
      ...dates,
    }),
  ),
  service_order_items: z.array(z.object({ ...item, ServiceOrderId: z.string(), OrderItemId: text })),
})

type OldData = z.infer<typeof oldDataSchema>

/** O erro mostra onde está o problema, sem repetir o dado do cliente. */
export function parseOldData(json: string): OldData {
  let content: unknown
  try {
    content = JSON.parse(json.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('O arquivo não é um JSON válido. Exporte os dados de novo.')
  }
  const result = oldDataSchema.safeParse(content)
  if (result.success) return result.data
  const places = result.error.issues.slice(0, 10).map((issue) => `- ${issue.path.join('.')}: ${issue.message}`)
  throw new Error(`Os dados não têm o formato esperado:\n${places.join('\n')}`)
}

type OldServiceOrderItem = OldData['service_order_items'][number]

/**
 * O sistema antigo não marcava o avulso: só o deixava sem ligação com o pedido. Mas editar o pedido também
 * desligava os produtos da OS, e salvar a OS depois disso os repetia, ligados e soltos.
 * Na dúvida, o item fica como produto e vai para conferência: marcado como avulso, somaria de novo no Financeiro.
 */
export function classifyLooseItems(data: OldData) {
  const extras: OldServiceOrderItem[] = []
  const toReview: OldServiceOrderItem[] = []

  for (const { Id, OrderId } of data.service_orders) {
    const items = data.service_order_items.filter((row) => row.ServiceOrderId === Id)
    const lines = data.order_items.filter((row) => row.OrderId === OrderId)
    const hasLinked = items.some((row) => row.OrderItemId)

    for (const row of items.filter((item) => !item.OrderItemId)) {
      if (hasLinked) {
        const repeated = [...lines, ...items.filter((item) => item.OrderItemId)].some((line) => line.Description === row.Description)
        ;(repeated ? toReview : extras).push(row)
        continue
      }
      // cada linha do pedido explica um item só
      const line = lines.findIndex(
        (item) => item.Description === row.Description && item.Quantity === row.Quantity && item.UnitPrice === row.UnitPrice,
      )
      if (line === -1) toReview.push(row)
      else lines.splice(line, 1)
    }
  }
  return { extras, toReview }
}

/** Grava em um banco vazio e devolve os itens de OS que o usuário precisa conferir. */
export function importOldData(db: Db, data: OldData) {
  const { extras, toReview } = classifyLooseItems(data)
  const extraIds = new Set(extras.map((row) => row.Id))

  db.transaction((tx) => {
    for (const row of data.customers) {
      tx.insert(customers)
        .values({ id: row.Id, name: row.Name, email: row.Email, phone: row.Phone, address: row.Address, ...datesOf(row) })
        .run()
    }
    for (const row of data.products) {
      tx.insert(products)
        .values({
          id: row.Id,
          name: row.Name,
          description: row.Description,
          defaultSalePriceCents: row.DefaultSalePrice,
          isActive: row.IsActive,
          ...datesOf(row),
        })
        .run()
    }
    for (const row of data.product_parts) {
      tx.insert(productParts).values({ productId: row.ProductId, ...partOf(row) }).run()
    }
    for (const row of data.expenses) {
      tx.insert(expenses)
        .values({
          id: row.Id,
          description: row.Description,
          amountCents: row.Amount,
          category: row.Category,
          expenseDate: row.ExpenseDate,
          notes: row.Notes,
          ...datesOf(row),
        })
        .run()
    }
    for (const row of data.orders) {
      tx.insert(orders)
        .values({
          id: row.Id,
          code: row.Code,
          customerId: row.CustomerId,
          status: row.Status,
          totalAmountCents: row.TotalAmount,
          deliveryDate: row.DeliveryDate,
          ...datesOf(row),
        })
        .run()
    }
    for (const row of data.order_items) {
      tx.insert(orderItems).values({ orderId: row.OrderId, productId: row.ProductId, ...itemOf(row) }).run()
    }
    for (const row of data.production_schedules) {
      tx.insert(productionSchedules)
        .values({
          id: row.Id,
          productId: row.ProductId,
          scheduledDate: row.ScheduledDate,
          quantity: row.Quantity,
          status: row.Status,
          ...datesOf(row),
        })
        .run()
    }
    for (const row of data.production_schedule_parts) {
      tx.insert(productionScheduleParts).values({ productionScheduleId: row.ProductionScheduleId, ...partOf(row) }).run()
    }
    for (const row of data.service_orders) {
      tx.insert(serviceOrders)
        .values({
          id: row.Id,
          orderId: row.OrderId,
          customerId: row.CustomerId,
          scheduledDate: row.ScheduledDate,
          status: row.Status,
          responsible: row.Responsible,
          notes: row.Notes,
          ...datesOf(row),
        })
        .run()
    }
    for (const row of data.service_order_items) {
      tx.insert(serviceOrderItems)
        .values({ serviceOrderId: row.ServiceOrderId, orderItemId: row.OrderItemId, isExtra: extraIds.has(row.Id), ...itemOf(row) })
        .run()
    }
  })

  const orderOf = new Map(data.service_orders.map((row) => [row.Id, row.OrderId]))
  const codeOf = new Map(data.orders.map((row) => [row.Id, row.Code]))
  const describe = (row: OldServiceOrderItem) => ({
    orderCode: codeOf.get(orderOf.get(row.ServiceOrderId) ?? '') ?? '',
    description: row.Description,
    cents: row.Quantity * row.UnitPrice,
  })
  return { extras: extras.map(describe), toReview: toReview.map(describe) }
}

const datesOf = (row: { CreatedAt: string; UpdatedAt: string | null }) => ({ createdAt: row.CreatedAt, updatedAt: row.UpdatedAt })

const partOf = (row: { Id: string; Name: string; Measurements: string | null; Quantity: number }) => ({
  id: row.Id,
  name: row.Name,
  measurements: row.Measurements,
  quantity: row.Quantity,
})

const itemOf = (row: { Id: string; Description: string; Quantity: number; UnitPrice: number }) => ({
  id: row.Id,
  description: row.Description,
  quantity: row.Quantity,
  unitPriceCents: row.UnitPrice,
})

/** Cria o arquivo de backup. Nunca grava por cima de um arquivo que já existe. */
export function convertOldData(source: string, target: string) {
  const data = parseOldData(fs.readFileSync(source, 'utf8'))
  if (fs.existsSync(target)) throw new Error(`O arquivo ${target} já existe. Escolha outro nome.`)

  const { sqlite, db } = openDatabase(target)
  try {
    runMigrations(db, migrationsDir)
    return { data, ...importOldData(db, data) }
  } catch (error) {
    sqlite.close()
    fs.rmSync(target, { force: true })
    throw error
  } finally {
    sqlite.close()
  }
}

const currency = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const total = (values: number[]) => currency(values.reduce((sum, value) => sum + value, 0))

function printSummary({ data, extras, toReview }: ReturnType<typeof convertOldData>) {
  const printItems = (items: typeof extras) => {
    for (const { orderCode, description, cents } of items) console.log(`- Pedido ${orderCode}: ${description}, ${currency(cents)}`)
  }

  console.log(`Clientes: ${data.customers.length}`)
  console.log(`Produtos: ${data.products.length}`)
  console.log(`Pedidos: ${data.orders.length}, somando ${total(data.orders.map((row) => row.TotalAmount))}`)
  console.log(`Ordens de serviço: ${data.service_orders.length}`)
  console.log(`Planos de produção: ${data.production_schedules.length}`)
  console.log(`Despesas: ${data.expenses.length}, somando ${total(data.expenses.map((row) => row.Amount))}`)
  if (extras.length) {
    console.log(`\nServiços extras, que somam no Financeiro quando o pedido é entregue (${total(extras.map((row) => row.cents))}). Confira se nenhum é produto do pedido:`)
    printItems(extras)
  }
  if (toReview.length) {
    console.log('\nItens de OS em dúvida. Entraram como produto e não somam no Financeiro. Confira se algum é serviço extra:')
    printItems(toReview)
  }
}

const realPath = (file: string) => fs.realpathSync.native(file)

if (process.argv[1] && realPath(process.argv[1]) === realPath(fileURLToPath(import.meta.url))) {
  try {
    const [source, target, ...others] = process.argv.slice(2)
    if (!source || !target || others.length) throw new Error('Uso: npm run import:old --prefix server -- dados.json importado.db')
    // com --prefix, o npm muda de pasta; os caminhos valem a partir de onde o comando foi digitado
    const from = (file: string) => path.resolve(process.env.INIT_CWD ?? process.cwd(), file)
    printSummary(convertOldData(from(source), from(target)))
    console.log(`\nArquivo criado: ${from(target)}\nNo programa, use Backup > Restaurar backup.`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}

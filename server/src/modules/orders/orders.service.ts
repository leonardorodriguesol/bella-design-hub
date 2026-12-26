import { randomUUID } from 'node:crypto'
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm'
import type { OrderFilter, OrderInput, OrderResponse, OrderUpdate } from '../../../../shared/src/order.ts'
import { isForeignKeyError, type Db } from '../../db/client.ts'
import { orderItems, orders } from '../../db/schema.ts'
import { BusinessError, ConflictError, NotFoundError } from '../../lib/errors.ts'
import { groupBy } from '../../lib/group.ts'
import { withoutNulls } from '../../lib/json.ts'
import { fromCents, toCents } from '../../lib/money.ts'
import { customerExists } from '../customers/customers.service.ts'
import { findExistingProductIds } from '../products/products.service.ts'
import { itemTotalCents, orderTotalCents } from './orders.rules.ts'

const NOT_FOUND = 'Pedido não encontrado.'

/** Os itens são gravados na ordem de envio, e o `rowid` guarda essa ordem. */
const sentOrder = sql`rowid`

export function listOrders(db: Db, { customerId, status, createdFrom, createdTo }: OrderFilter) {
  const rows = db
    .select()
    .from(orders)
    .where(
      and(
        customerId === undefined ? undefined : eq(orders.customerId, customerId),
        status === undefined ? undefined : eq(orders.status, status),
        createdFrom === undefined ? undefined : gte(orders.createdAt, createdFrom),
        createdTo === undefined ? undefined : lte(orders.createdAt, createdTo),
      ),
    )
    .orderBy(desc(orders.createdAt))
    .all()
  const items = groupBy(db.select().from(orderItems).orderBy(sentOrder).all(), (item) => item.orderId)

  return rows.map((row) => toResponse(row, items.get(row.id) ?? []))
}

export function getOrder(db: Db, id: string) {
  const row = db.select().from(orders).where(eq(orders.id, id)).get()
  if (!row) throw new NotFoundError(NOT_FOUND)
  const items = db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(sentOrder).all()
  return toResponse(row, items)
}

export function createOrder(db: Db, input: OrderInput) {
  return db.transaction((tx) => {
    if (!customerExists(tx, input.customerId)) throw new BusinessError('Cliente não encontrado.')
    const items = toItems(tx, input.items)
    const id = randomUUID()
    const now = new Date()

    tx.insert(orders)
      .values({
        id,
        code: filled(input.code) ?? generateCode(tx, now),
        customerId: input.customerId,
        status: 0,
        totalAmountCents: orderTotalCents(items),
        deliveryDate: input.deliveryDate ?? null,
        createdAt: now.toISOString(),
      })
      .run()
    insertItems(tx, id, items)
    return getOrder(tx, id)
  })
}

/** Substitui todos os itens. Código vazio mantém o atual; data ausente limpa a data. */
export function updateOrder(db: Db, id: string, input: OrderUpdate) {
  return db.transaction((tx) => {
    const current = getOrder(tx, id)
    const items = toItems(tx, input.items)

    tx.update(orders)
      .set({
        code: filled(input.code) ?? current.code,
        status: input.status,
        totalAmountCents: orderTotalCents(items),
        deliveryDate: input.deliveryDate ?? null,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(orders.id, id))
      .run()
    tx.delete(orderItems).where(eq(orderItems.orderId, id)).run()
    insertItems(tx, id, items)
    return getOrder(tx, id)
  })
}

export function deleteOrder(db: Db, id: string) {
  try {
    const { changes } = db.delete(orders).where(eq(orders.id, id)).run()
    if (changes === 0) throw new NotFoundError(NOT_FOUND)
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new ConflictError('Não é possível excluir o pedido porque ele possui ordens de serviço.')
    }
    throw error
  }
}

/** Confere os produtos e converte os preços para centavos. */
function toItems(db: Db, items: OrderInput['items']) {
  const productIds = [...new Set(items.flatMap((item) => item.productId ?? []))]
  if (findExistingProductIds(db, productIds).size !== productIds.length) {
    throw new BusinessError('Um ou mais produtos informados não foram encontrados.')
  }
  return items.map(({ productId, description, quantity, unitPrice }) => ({
    productId: productId ?? null,
    description,
    quantity,
    unitPriceCents: toCents(unitPrice),
  }))
}

function insertItems(db: Db, orderId: string, items: ReturnType<typeof toItems>) {
  db.insert(orderItems)
    .values(items.map((item) => ({ id: randomUUID(), orderId, ...item })))
    .run()
}

function filled(code: string | null | undefined) {
  return code?.trim() ? code : undefined
}

/** `PED-yyyyMMddHHmmss` em UTC; se já existir, ganha `-2`, `-3` e assim por diante. */
function generateCode(db: Db, now: Date) {
  const base = `PED-${now.toISOString().replace(/\D/g, '').slice(0, 14)}`
  const taken = (code: string) => db.select({ id: orders.id }).from(orders).where(eq(orders.code, code)).get()

  let code = base
  for (let next = 2; taken(code); next++) code = `${base}-${next}`
  return code
}

function toResponse({ totalAmountCents, ...row }: typeof orders.$inferSelect, items: (typeof orderItems.$inferSelect)[]) {
  return withoutNulls({
    ...row,
    totalAmount: fromCents(totalAmountCents),
    items: items.map(({ unitPriceCents, ...item }) => ({
      ...item,
      unitPrice: fromCents(unitPriceCents),
      total: fromCents(itemTotalCents(item.quantity, unitPriceCents)),
    })),
  }) as OrderResponse
}

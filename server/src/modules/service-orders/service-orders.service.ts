import { randomUUID } from 'node:crypto'
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm'
import type { ServiceOrderStatus } from '../../../../shared/src/enums.ts'
import type { ServiceOrderFilter, ServiceOrderInput, ServiceOrderResponse } from '../../../../shared/src/service-order.ts'
import type { Db } from '../../db/client.ts'
import { serviceOrderItems, serviceOrders } from '../../db/schema.ts'
import { BusinessError, NotFoundError } from '../../lib/errors.ts'
import { withoutNulls } from '../../lib/json.ts'
import { fromCents, toCents } from '../../lib/money.ts'
import { customerExists, getCustomer } from '../customers/customers.service.ts'
import { getOrder } from '../orders/orders.service.ts'
import { buildServiceOrderItems, type ServiceOrderLine } from './service-orders.rules.ts'

const NOT_FOUND = 'Ordem de serviço não encontrada.'

/** Os itens são gravados na ordem da montagem, e o `rowid` guarda essa ordem. */
const savedOrder = sql`rowid`

export function listServiceOrders(db: Db, { customerId, orderId, status, scheduledFrom, scheduledTo }: ServiceOrderFilter) {
  return db
    .select()
    .from(serviceOrders)
    .where(
      and(
        customerId === undefined ? undefined : eq(serviceOrders.customerId, customerId),
        orderId === undefined ? undefined : eq(serviceOrders.orderId, orderId),
        status === undefined ? undefined : eq(serviceOrders.status, status),
        scheduledFrom === undefined ? undefined : gte(serviceOrders.scheduledDate, scheduledFrom),
        scheduledTo === undefined ? undefined : lte(serviceOrders.scheduledDate, scheduledTo),
      ),
    )
    .orderBy(asc(serviceOrders.scheduledDate), asc(serviceOrders.createdAt))
    .all()
    .map((row) => toResponse(db, row))
}

export function getServiceOrder(db: Db, id: string) {
  const row = db.select().from(serviceOrders).where(eq(serviceOrders.id, id)).get()
  if (!row) throw new NotFoundError(NOT_FOUND)
  return toResponse(db, row)
}

export function createServiceOrder(db: Db, input: ServiceOrderInput) {
  return db.transaction((tx) => {
    const items = toItems(tx, input)
    const id = randomUUID()

    tx.insert(serviceOrders)
      .values({ id, ...toColumns(input), status: 0, createdAt: new Date().toISOString() })
      .run()
    insertItems(tx, id, items)
    return getServiceOrder(tx, id)
  })
}

/** Refaz todos os itens. O status não muda. */
export function updateServiceOrder(db: Db, id: string, input: ServiceOrderInput) {
  return db.transaction((tx) => {
    requireServiceOrder(tx, id)
    const items = toItems(tx, input)

    tx.update(serviceOrders)
      .set({ ...toColumns(input), updatedAt: new Date().toISOString() })
      .where(eq(serviceOrders.id, id))
      .run()
    tx.delete(serviceOrderItems).where(eq(serviceOrderItems.serviceOrderId, id)).run()
    insertItems(tx, id, items)
    return getServiceOrder(tx, id)
  })
}

export function updateServiceOrderStatus(db: Db, id: string, status: ServiceOrderStatus) {
  const { changes } = db
    .update(serviceOrders)
    .set({ status, updatedAt: new Date().toISOString() })
    .where(eq(serviceOrders.id, id))
    .run()
  if (changes === 0) throw new NotFoundError(NOT_FOUND)
  return getServiceOrder(db, id)
}

export function deleteServiceOrder(db: Db, id: string) {
  const { changes } = db.delete(serviceOrders).where(eq(serviceOrders.id, id)).run()
  if (changes === 0) throw new NotFoundError(NOT_FOUND)
}

function requireServiceOrder(db: Db, id: string) {
  const row = db.select({ id: serviceOrders.id }).from(serviceOrders).where(eq(serviceOrders.id, id)).get()
  if (!row) throw new NotFoundError(NOT_FOUND)
}

/** Confere pedido, cliente e itens, nesta ordem, e monta os itens. */
function toItems(db: Db, { orderId, customerId, items }: ServiceOrderInput) {
  const order = findOrder(db, orderId)
  if (order.customerId !== customerId) throw new BusinessError('O cliente informado não corresponde ao pedido.')
  if (!customerExists(db, customerId)) throw new BusinessError('Cliente não encontrado.')

  return buildServiceOrderItems(
    order.items.map((item) => ({ ...item, unitPriceCents: toCents(item.unitPrice) })),
    (items ?? []).map((item) => ({ ...item, unitPriceCents: toCents(item.unitPrice) })),
  )
}

/** Aqui o pedido vem no corpo: se não existe, é erro de regra (400), e não 404. */
function findOrder(db: Db, id: string) {
  try {
    return getOrder(db, id)
  } catch (error) {
    if (error instanceof NotFoundError) throw new BusinessError(error.message)
    throw error
  }
}

function toColumns({ orderId, customerId, scheduledDate, responsible, notes }: ServiceOrderInput) {
  return { orderId, customerId, scheduledDate, responsible: responsible ?? null, notes: notes ?? null }
}

function insertItems(db: Db, serviceOrderId: string, items: ServiceOrderLine[]) {
  // um pedido sempre tem itens, então a lista nunca é vazia
  db.insert(serviceOrderItems)
    .values(items.map((item) => ({ id: randomUUID(), serviceOrderId, ...item })))
    .run()
}

function toResponse(db: Db, row: typeof serviceOrders.$inferSelect) {
  const items = db
    .select()
    .from(serviceOrderItems)
    .where(eq(serviceOrderItems.serviceOrderId, row.id))
    .orderBy(savedOrder)
    .all()

  return withoutNulls({
    ...row,
    order: getOrder(db, row.orderId),
    customer: getCustomer(db, row.customerId),
    items: items.map(({ unitPriceCents, ...item }) => ({ ...item, unitPrice: fromCents(unitPriceCents) })),
  }) as ServiceOrderResponse
}

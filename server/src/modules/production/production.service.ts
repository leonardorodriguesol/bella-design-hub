import { randomUUID } from 'node:crypto'
import { and, eq, gte, lte } from 'drizzle-orm'
import type { ProductResponse } from '../../../../shared/src/product.ts'
import type {
  ProductionScheduleFilter,
  ProductionScheduleInput,
  ProductionScheduleResponse,
} from '../../../../shared/src/production.ts'
import type { ProductionStatus } from '../../../../shared/src/enums.ts'
import type { Db } from '../../db/client.ts'
import { productionScheduleParts, productionSchedules } from '../../db/schema.ts'
import { BusinessError, NotFoundError } from '../../lib/errors.ts'
import { groupBy } from '../../lib/group.ts'
import { withoutNulls } from '../../lib/json.ts'
import { findExistingProductIds, getProduct, listProducts } from '../products/products.service.ts'
import { scheduleParts, sumQuantity } from './production.rules.ts'

const NOT_FOUND = 'Planejamento não encontrado.'

export function listSchedules(db: Db, { scheduledDate, startDate, endDate, status }: ProductionScheduleFilter) {
  const rows = db
    .select()
    .from(productionSchedules)
    .where(
      and(
        scheduledDate === undefined ? undefined : eq(productionSchedules.scheduledDate, scheduledDate),
        startDate === undefined ? undefined : gte(productionSchedules.scheduledDate, startDate),
        endDate === undefined ? undefined : lte(productionSchedules.scheduledDate, endDate),
        status === undefined ? undefined : eq(productionSchedules.status, status),
      ),
    )
    .all()
  const products = new Map(listProducts(db).map((product) => [product.id, product]))
  const parts = groupBy(db.select().from(productionScheduleParts).all(), (part) => part.productionScheduleId)

  return rows
    .map((row) => toResponse(row, products.get(row.productId)!, parts.get(row.id) ?? []))
    .sort(
      (a, b) =>
        a.scheduledDate.localeCompare(b.scheduledDate) || a.product.name.localeCompare(b.product.name, 'pt-BR'),
    )
}

export function getSchedule(db: Db, id: string) {
  const row = db.select().from(productionSchedules).where(eq(productionSchedules.id, id)).get()
  if (!row) throw new NotFoundError(NOT_FOUND)
  const parts = db
    .select()
    .from(productionScheduleParts)
    .where(eq(productionScheduleParts.productionScheduleId, id))
    .all()
  return toResponse(row, getProduct(db, row.productId), parts)
}

/** Mesmo produto e data: soma a quantidade e refaz as peças a partir do produto atual. */
export function planProduction(db: Db, { productId, scheduledDate, quantity }: ProductionScheduleInput) {
  return db.transaction((tx) => {
    if (!findExistingProductIds(tx, [productId]).has(productId)) throw new BusinessError('Produto não encontrado.')
    const product = getProduct(tx, productId)
    if (product.parts.length === 0) throw new BusinessError('Produto não possui peças cadastradas.')

    const existing = tx
      .select()
      .from(productionSchedules)
      .where(and(eq(productionSchedules.productId, productId), eq(productionSchedules.scheduledDate, scheduledDate)))
      .get()
    const id = existing?.id ?? randomUUID()
    const total = existing ? sumQuantity(existing.quantity, quantity) : quantity
    const parts = scheduleParts(product.parts, total)
    const now = new Date().toISOString()

    if (existing) {
      tx.update(productionSchedules)
        .set({ quantity: total, updatedAt: now })
        .where(eq(productionSchedules.id, id))
        .run()
      tx.delete(productionScheduleParts).where(eq(productionScheduleParts.productionScheduleId, id)).run()
    } else {
      tx.insert(productionSchedules)
        .values({ id, productId, scheduledDate, quantity: total, status: 0, createdAt: now })
        .run()
    }
    tx.insert(productionScheduleParts)
      .values(parts.map((part) => ({ id: randomUUID(), productionScheduleId: id, ...part })))
      .run()

    return { created: !existing, schedule: getSchedule(tx, id) }
  })
}

export function updateScheduleStatus(db: Db, id: string, status: ProductionStatus) {
  const { changes } = db
    .update(productionSchedules)
    .set({ status, updatedAt: new Date().toISOString() })
    .where(eq(productionSchedules.id, id))
    .run()
  if (changes === 0) throw new NotFoundError(NOT_FOUND)
  return getSchedule(db, id)
}

export function deleteSchedule(db: Db, id: string) {
  const { changes } = db.delete(productionSchedules).where(eq(productionSchedules.id, id)).run()
  if (changes === 0) throw new NotFoundError(NOT_FOUND)
}

function toResponse(
  row: typeof productionSchedules.$inferSelect,
  product: ProductResponse,
  parts: (typeof productionScheduleParts.$inferSelect)[],
) {
  return withoutNulls({ ...row, product, parts }) as ProductionScheduleResponse
}

import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import type { ProductInput, ProductResponse } from '../../../../shared/src/product.ts'
import { isForeignKeyError, type Db } from '../../db/client.ts'
import { productParts, products } from '../../db/schema.ts'
import { ConflictError, NotFoundError } from '../../lib/errors.ts'
import { groupBy } from '../../lib/group.ts'
import { withoutNulls } from '../../lib/json.ts'
import { fromCents, toCents } from '../../lib/money.ts'

const NOT_FOUND = 'Produto não encontrado.'

/** O SQLite põe acentos e minúsculas no fim, por isso a ordem é feita aqui. */
export function listProducts(db: Db) {
  const parts = groupBy(db.select().from(productParts).all(), (part) => part.productId)
  return db
    .select()
    .from(products)
    .all()
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map((row) => toResponse(row, parts.get(row.id) ?? []))
}

export function getProduct(db: Db, id: string) {
  const row = db.select().from(products).where(eq(products.id, id)).get()
  if (!row) throw new NotFoundError(NOT_FOUND)
  const parts = db.select().from(productParts).where(eq(productParts.productId, id)).all()
  return toResponse(row, parts)
}

export function findExistingProductIds(db: Db, ids: string[]) {
  const rows = db.select({ id: products.id }).from(products).where(inArray(products.id, ids)).all()
  return new Set(rows.map((row) => row.id))
}

export function createProduct(db: Db, input: ProductInput) {
  return db.transaction((tx) => {
    const id = randomUUID()
    tx.insert(products)
      .values({ id, ...toColumns(input), createdAt: new Date().toISOString() })
      .run()
    insertParts(tx, id, input.parts)
    return getProduct(tx, id)
  })
}

/** Substitui todas as peças. */
export function updateProduct(db: Db, id: string, input: ProductInput) {
  return db.transaction((tx) => {
    const { changes } = tx
      .update(products)
      .set({ ...toColumns(input), updatedAt: new Date().toISOString() })
      .where(eq(products.id, id))
      .run()
    if (changes === 0) throw new NotFoundError(NOT_FOUND)
    tx.delete(productParts).where(eq(productParts.productId, id)).run()
    insertParts(tx, id, input.parts)
    return getProduct(tx, id)
  })
}

export function deleteProduct(db: Db, id: string) {
  try {
    const { changes } = db.delete(products).where(eq(products.id, id)).run()
    if (changes === 0) throw new NotFoundError(NOT_FOUND)
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new ConflictError('Não é possível excluir o produto porque ele possui produção planejada.')
    }
    throw error
  }
}

function insertParts(db: Db, productId: string, parts: ProductInput['parts']) {
  db.insert(productParts)
    .values(
      parts.map(({ name, measurements, quantity }) => ({
        id: randomUUID(),
        productId,
        name,
        measurements: measurements ?? null,
        quantity,
      })),
    )
    .run()
}

/** Opcional ausente vira nulo, também no PUT. */
function toColumns({ name, description, defaultSalePrice, isActive }: ProductInput) {
  return { name, description: description ?? null, defaultSalePriceCents: toCents(defaultSalePrice), isActive }
}

function toResponse(
  { defaultSalePriceCents, ...row }: typeof products.$inferSelect,
  parts: (typeof productParts.$inferSelect)[],
) {
  return withoutNulls({ ...row, defaultSalePrice: fromCents(defaultSalePriceCents), parts }) as ProductResponse
}

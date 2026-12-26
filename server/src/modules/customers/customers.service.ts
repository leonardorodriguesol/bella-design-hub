import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { CustomerInput, CustomerResponse } from '../../../../shared/src/customer.ts'
import { isForeignKeyError, type Db } from '../../db/client.ts'
import { customers } from '../../db/schema.ts'
import { ConflictError, NotFoundError } from '../../lib/errors.ts'
import { withoutNulls } from '../../lib/json.ts'

const NOT_FOUND = 'Cliente não encontrado.'

/** O SQLite põe acentos e minúsculas no fim, por isso a ordem é feita aqui. */
export function listCustomers(db: Db) {
  return db
    .select()
    .from(customers)
    .all()
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map(toResponse)
}

export function getCustomer(db: Db, id: string) {
  const row = db.select().from(customers).where(eq(customers.id, id)).get()
  if (!row) throw new NotFoundError(NOT_FOUND)
  return toResponse(row)
}

export function customerExists(db: Db, id: string) {
  return db.select({ id: customers.id }).from(customers).where(eq(customers.id, id)).get() !== undefined
}

export function createCustomer(db: Db, input: CustomerInput) {
  const row = db
    .insert(customers)
    .values({ id: randomUUID(), ...toColumns(input), createdAt: new Date().toISOString() })
    .returning()
    .get()
  return toResponse(row)
}

export function updateCustomer(db: Db, id: string, input: CustomerInput) {
  const row = db
    .update(customers)
    .set({ ...toColumns(input), updatedAt: new Date().toISOString() })
    .where(eq(customers.id, id))
    .returning()
    .get()
  if (!row) throw new NotFoundError(NOT_FOUND)
  return toResponse(row)
}

export function deleteCustomer(db: Db, id: string) {
  try {
    const { changes } = db.delete(customers).where(eq(customers.id, id)).run()
    if (changes === 0) throw new NotFoundError(NOT_FOUND)
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new ConflictError('Não é possível excluir o cliente porque ele possui pedidos ou ordens de serviço.')
    }
    throw error
  }
}

/** Opcional ausente vira nulo, também no PUT. */
function toColumns({ name, email, phone, address }: CustomerInput) {
  return { name, email: email ?? null, phone: phone ?? null, address: address ?? null }
}

function toResponse(row: typeof customers.$inferSelect) {
  return withoutNulls(row) as CustomerResponse
}

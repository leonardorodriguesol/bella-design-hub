import { randomUUID } from 'node:crypto'
import { and, desc, eq, gte, lte } from 'drizzle-orm'
import type { ExpenseFilter, ExpenseInput, ExpenseResponse } from '../../../../shared/src/expense.ts'
import type { Db } from '../../db/client.ts'
import { expenses } from '../../db/schema.ts'
import { NotFoundError } from '../../lib/errors.ts'
import { withoutNulls } from '../../lib/json.ts'
import { fromCents, toCents } from '../../lib/money.ts'

const NOT_FOUND = 'Despesa não encontrada.'

export function listExpenses(db: Db, { startDate, endDate, category }: ExpenseFilter) {
  return db
    .select()
    .from(expenses)
    .where(
      and(
        startDate === undefined ? undefined : gte(expenses.expenseDate, startDate),
        endDate === undefined ? undefined : lte(expenses.expenseDate, endDate),
        category === undefined ? undefined : eq(expenses.category, category),
      ),
    )
    .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
    .all()
    .map(toResponse)
}

export function getExpense(db: Db, id: string) {
  const row = db.select().from(expenses).where(eq(expenses.id, id)).get()
  if (!row) throw new NotFoundError(NOT_FOUND)
  return toResponse(row)
}

export function createExpense(db: Db, input: ExpenseInput) {
  const row = db
    .insert(expenses)
    .values({ id: randomUUID(), ...toColumns(input), createdAt: new Date().toISOString() })
    .returning()
    .get()
  return toResponse(row)
}

export function updateExpense(db: Db, id: string, input: ExpenseInput) {
  const row = db
    .update(expenses)
    .set({ ...toColumns(input), updatedAt: new Date().toISOString() })
    .where(eq(expenses.id, id))
    .returning()
    .get()
  if (!row) throw new NotFoundError(NOT_FOUND)
  return toResponse(row)
}

export function deleteExpense(db: Db, id: string) {
  const { changes } = db.delete(expenses).where(eq(expenses.id, id)).run()
  if (changes === 0) throw new NotFoundError(NOT_FOUND)
}

/** Opcional ausente vira nulo, também no PUT. */
function toColumns({ description, amount, category, expenseDate, notes }: ExpenseInput) {
  return { description, amountCents: toCents(amount), category, expenseDate, notes: notes ?? null }
}

function toResponse({ amountCents, ...row }: typeof expenses.$inferSelect) {
  return withoutNulls({ ...row, amount: fromCents(amountCents) }) as ExpenseResponse
}

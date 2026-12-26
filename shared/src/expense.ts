import { z } from 'zod'
import { calendarDateSchema, enumFilterSchema, moneySchema, requiredTextSchema } from './common.ts'
import { ExpenseCategory } from './enums.ts'

const INVALID_CATEGORY = 'Categoria inválida.'

export const expenseInputSchema = z.object({
  description: requiredTextSchema(200, 'Informe a descrição.'),
  amount: moneySchema.refine((value) => value > 0, 'O valor deve ser maior que zero.'),
  category: z.literal(Object.values(ExpenseCategory), INVALID_CATEGORY),
  expenseDate: calendarDateSchema,
  notes: z.string('Observação inválida.').max(500, 'Use no máximo 500 caracteres.').nullish(),
})

export type ExpenseInput = z.infer<typeof expenseInputSchema>

export const expenseFilterSchema = z.object({
  startDate: calendarDateSchema.optional(),
  endDate: calendarDateSchema.optional(),
  category: enumFilterSchema(ExpenseCategory, INVALID_CATEGORY).optional(),
})

export type ExpenseFilter = z.infer<typeof expenseFilterSchema>

/** Campos nulos são omitidos no JSON, por isso são opcionais. */
export interface ExpenseResponse {
  id: string
  description: string
  amount: number
  category: ExpenseCategory
  expenseDate: string
  notes?: string
  createdAt: string
  updatedAt?: string
}

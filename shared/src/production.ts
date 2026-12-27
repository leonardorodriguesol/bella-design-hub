import { z } from 'zod'
import { calendarDateSchema, enumFilterSchema, quantitySchema } from './common.ts'
import { ProductionStatus } from './enums.ts'
import type { ProductResponse } from './product.ts'

const INVALID_STATUS = 'Status inválido.'

export const productionScheduleInputSchema = z.object({
  productId: z.string('Informe o produto.'),
  scheduledDate: calendarDateSchema,
  quantity: quantitySchema,
})

export type ProductionScheduleInput = z.infer<typeof productionScheduleInputSchema>

export const productionStatusInputSchema = z.object({
  status: z.literal(Object.values(ProductionStatus), INVALID_STATUS),
})

export const productionScheduleFilterSchema = z.object({
  scheduledDate: calendarDateSchema.optional(),
  startDate: calendarDateSchema.optional(),
  endDate: calendarDateSchema.optional(),
  status: enumFilterSchema(ProductionStatus, INVALID_STATUS).optional(),
})

export type ProductionScheduleFilter = z.infer<typeof productionScheduleFilterSchema>

/** Campos nulos são omitidos no JSON, por isso são opcionais. */
export interface ProductionSchedulePartResponse {
  id: string
  productionScheduleId: string
  name: string
  measurements?: string
  quantity: number
}

export interface ProductionScheduleResponse {
  id: string
  productId: string
  product: ProductResponse
  scheduledDate: string
  quantity: number
  status: ProductionStatus
  createdAt: string
  updatedAt?: string
  parts: ProductionSchedulePartResponse[]
}

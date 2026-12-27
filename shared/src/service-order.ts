import { z } from 'zod'
import type { CustomerResponse } from './customer.ts'
import { calendarDateSchema, enumFilterSchema, moneySchema, quantitySchema, requiredTextSchema } from './common.ts'
import { ServiceOrderStatus } from './enums.ts'
import type { OrderResponse } from './order.ts'

/** Limite do preço unitário, em reais. */
const MAX_PRICE = 9999999999
const INVALID_STATUS = 'Status inválido.'

const serviceOrderItemInputSchema = z.object(
  {
    orderItemId: z.string('Item do pedido inválido.').nullish(),
    description: requiredTextSchema(250, 'Informe a descrição.'),
    quantity: quantitySchema,
    unitPrice: moneySchema.max(MAX_PRICE, 'Valor acima do limite permitido.'),
  },
  'Item inválido.',
)

/** Vale para o POST e o PUT. O status só muda pelo PATCH. */
export const serviceOrderInputSchema = z.object({
  orderId: z.string('Informe o pedido.'),
  customerId: z.string('Informe o cliente.'),
  scheduledDate: calendarDateSchema,
  responsible: z.string('Responsável inválido.').max(150, 'Use no máximo 150 caracteres.').nullish(),
  notes: z.string('Observação inválida.').max(1000, 'Use no máximo 1000 caracteres.').nullish(),
  items: z.array(serviceOrderItemInputSchema, 'Itens inválidos.').nullish(),
})

export type ServiceOrderInput = z.infer<typeof serviceOrderInputSchema>

export const serviceOrderStatusInputSchema = z.object({
  status: z.literal(Object.values(ServiceOrderStatus), INVALID_STATUS),
})

export const serviceOrderFilterSchema = z.object({
  customerId: z.string().optional(),
  orderId: z.string().optional(),
  status: enumFilterSchema(ServiceOrderStatus, INVALID_STATUS).optional(),
  scheduledFrom: calendarDateSchema.optional(),
  scheduledTo: calendarDateSchema.optional(),
})

export type ServiceOrderFilter = z.infer<typeof serviceOrderFilterSchema>

/** Campos nulos são omitidos no JSON, por isso são opcionais. */
export interface ServiceOrderItemResponse {
  id: string
  serviceOrderId: string
  orderItemId?: string
  description: string
  quantity: number
  unitPrice: number
  /** Avulso, que não veio do pedido. Não muda se o vínculo se perder. */
  isExtra: boolean
}

export interface ServiceOrderResponse {
  id: string
  orderId: string
  customerId: string
  scheduledDate: string
  status: ServiceOrderStatus
  responsible?: string
  notes?: string
  createdAt: string
  updatedAt?: string
  order: OrderResponse
  customer: CustomerResponse
  items: ServiceOrderItemResponse[]
}

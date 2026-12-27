import { z } from 'zod'
import { calendarDateSchema, enumFilterSchema, moneySchema, quantitySchema, requiredTextSchema } from './common.ts'
import { OrderStatus } from './enums.ts'

/** Limite do preço unitário, em reais. */
const MAX_PRICE = 999999999
const NO_ITEMS = 'O pedido deve ter ao menos um item.'
const INVALID_STATUS = 'Status inválido.'

const orderItemInputSchema = z.object(
  {
    productId: z.string('Produto inválido.').nullish(),
    description: requiredTextSchema(250, 'Informe a descrição.'),
    quantity: quantitySchema,
    unitPrice: moneySchema.max(MAX_PRICE, 'Valor acima do limite permitido.'),
  },
  'Item inválido.',
)

/** Totais enviados pelo cliente são descartados: o servidor calcula. */
const orderFields = {
  code: z.string('Código inválido.').max(30, 'Use no máximo 30 caracteres.').nullish(),
  deliveryDate: calendarDateSchema.nullish(),
  items: z.array(orderItemInputSchema, NO_ITEMS).min(1, NO_ITEMS),
}

export const orderInputSchema = z.object({
  customerId: z.string('Informe o cliente.'),
  ...orderFields,
})

export type OrderInput = z.infer<typeof orderInputSchema>

/** O cliente do pedido não muda. O status é obrigatório, para não voltar a Pendente sem querer. */
export const orderUpdateSchema = z.object({
  ...orderFields,
  status: z.literal(Object.values(OrderStatus), INVALID_STATUS),
})

export type OrderUpdate = z.infer<typeof orderUpdateSchema>

/** Data e hora ISO, convertida para o formato gravado no banco, que é comparado como texto. */
const instantFilterSchema = z.iso
  .datetime({ offset: true, error: 'Data e hora inválidas.' })
  .transform((value) => new Date(value).toISOString())

export const orderFilterSchema = z.object({
  customerId: z.string().optional(),
  status: enumFilterSchema(OrderStatus, INVALID_STATUS).optional(),
  createdFrom: instantFilterSchema.optional(),
  createdTo: instantFilterSchema.optional(),
})

export type OrderFilter = z.infer<typeof orderFilterSchema>

/** Campos nulos são omitidos no JSON, por isso são opcionais. */
export interface OrderItemResponse {
  id: string
  orderId: string
  productId?: string
  description: string
  quantity: number
  unitPrice: number
  total: number
}

export interface OrderResponse {
  id: string
  code: string
  customerId: string
  status: OrderStatus
  totalAmount: number
  createdAt: string
  updatedAt?: string
  deliveryDate?: string
  items: OrderItemResponse[]
}

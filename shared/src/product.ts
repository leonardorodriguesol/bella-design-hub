import { z } from 'zod'
import { moneySchema, quantitySchema, requiredTextSchema } from './common.ts'

/** Limite do preço de venda, em reais. */
const MAX_PRICE = 999999999
const NO_PARTS = 'Produto deve ter ao menos uma peça'

const tooLong = (max: number) => `Use no máximo ${max} caracteres.`

const productPartInputSchema = z.object(
  {
    name: requiredTextSchema(200, 'Informe o nome da peça.'),
    measurements: z.string('Medidas inválidas.').max(200, tooLong(200)).nullish(),
    quantity: quantitySchema,
  },
  'Peça inválida.',
)

export const productInputSchema = z.object({
  name: requiredTextSchema(200, 'Informe o nome.'),
  description: z.string('Descrição inválida.').max(500, tooLong(500)).nullish(),
  defaultSalePrice: moneySchema.max(MAX_PRICE, 'Valor acima do limite permitido.'),
  isActive: z.boolean('Informe se o produto está ativo.').default(true),
  parts: z.array(productPartInputSchema, NO_PARTS).min(1, NO_PARTS),
})

export type ProductInput = z.infer<typeof productInputSchema>

/** Campos nulos são omitidos no JSON, por isso são opcionais. */
export interface ProductPartResponse {
  id: string
  productId: string
  name: string
  measurements?: string
  quantity: number
}

export interface ProductResponse {
  id: string
  name: string
  description?: string
  defaultSalePrice: number
  isActive: boolean
  createdAt: string
  updatedAt?: string
  parts: ProductPartResponse[]
}

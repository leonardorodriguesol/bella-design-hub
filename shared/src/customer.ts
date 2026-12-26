import { z } from 'zod'

const tooLong = (max: number) => `Use no máximo ${max} caracteres.`

export const customerInputSchema = z.object({
  name: z
    .string({ error: 'Informe o nome.' })
    .max(150, tooLong(150))
    .refine((value) => value.trim().length > 0, 'Informe o nome.'),
  email: z.email('E-mail inválido.').max(150, tooLong(150)).nullish(),
  phone: z.string('Telefone inválido.').max(40, tooLong(40)).nullish(),
  address: z.string('Endereço inválido.').max(300, tooLong(300)).nullish(),
})

export type CustomerInput = z.infer<typeof customerInputSchema>

/** Campos nulos são omitidos no JSON, por isso são opcionais. */
export interface CustomerResponse {
  id: string
  name: string
  email?: string
  phone?: string
  address?: string
  createdAt: string
  updatedAt?: string
}

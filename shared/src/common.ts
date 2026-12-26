import { z } from 'zod'

/** Limite do banco anterior, em reais. */
const MAX_MONEY = 999999999999.99
const MAX_QUANTITY = 2147483647

const INVALID_DATE = 'Data inválida.'

/** Aceita `YYYY-MM-DD` ou ISO terminado em `Z`; vale a data dos 10 primeiros caracteres. */
export const calendarDateSchema = z
  .string({ error: 'Informe a data.' })
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z)?$/, { error: INVALID_DATE, abort: true })
  .transform((value) => value.slice(0, 10))
  .refine(isExistingDate, INVALID_DATE)

/** `2026-02-30` viraria 02/03 se não fosse comparado de volta. */
function isExistingDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** Reais, de zero em diante, com até 2 casas. */
export const moneySchema = z
  .number({ error: 'Informe um valor.' })
  .min(0, 'O valor não pode ser negativo.')
  .max(MAX_MONEY, 'Valor acima do limite permitido.')
  .refine((value) => Number(value.toFixed(2)) === value, 'Use no máximo 2 casas decimais.')

export const quantitySchema = z
  .number({ error: 'Informe a quantidade.' })
  .int('A quantidade deve ser um número inteiro.')
  .min(1, 'A quantidade deve ser maior que zero.')
  .max(MAX_QUANTITY, 'Quantidade acima do limite permitido.')

/** Rejeita vazio ou só espaços. */
export function requiredTextSchema(max: number, requiredMessage = 'Campo obrigatório.') {
  return z
    .string({ error: requiredMessage })
    .max(max, `Use no máximo ${max} caracteres.`)
    .refine((value) => value.trim().length > 0, requiredMessage)
}

/** Filtro da URL: aceita o nome do enum, sem diferenciar maiúsculas, ou o número. */
export function enumFilterSchema<T extends number>(values: Record<string, T>, invalidMessage: string) {
  return z.string().transform((value, context) => {
    const entry = Object.entries(values).find(
      ([name, number]) => name.toLowerCase() === value.toLowerCase() || String(number) === value,
    )
    if (entry) return entry[1]
    context.addIssue({ code: 'custom', message: invalidMessage })
    return z.NEVER
  })
}

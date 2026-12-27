import type { Context } from 'hono'
import type { z } from 'zod'
import { BusinessError, ValidationError } from './errors.ts'

const INVALID_BODY = 'Corpo da requisição inválido.'

export async function parseBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    throw new BusinessError(INVALID_BODY)
  }
  // JSON válido que não é objeto (`null`, `[]`, `1`) não tem campo para apontar
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new BusinessError(INVALID_BODY)
  return validate(schema, body)
}

/** Filtros da URL. */
export function parseQuery<T extends z.ZodType>(c: Context, schema: T): z.output<T> {
  return validate(schema, c.req.query())
}

function validate<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value)
  if (result.success) return result.data

  const errors: Record<string, string[]> = {}
  for (const issue of result.error.issues) {
    const field = issue.path.join('.')
    errors[field] = [...(errors[field] ?? []), issue.message]
  }
  throw new ValidationError(errors)
}

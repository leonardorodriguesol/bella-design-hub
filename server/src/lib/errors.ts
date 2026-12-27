import type { Context } from 'hono'
import { describeError, type Log } from './log.ts'

/** Erro esperado: a mensagem vai para o usuário. */
export class AppError extends Error {
  readonly status: 400 | 404 | 409

  constructor(status: 400 | 404 | 409, message: string) {
    super(message)
    this.status = status
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(404, message)
  }
}

export class BusinessError extends AppError {
  constructor(message: string) {
    super(400, message)
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, message)
  }
}

/** Mensagens por campo; campo aninhado usa ponto (`items.0.quantity`). */
export class ValidationError extends Error {
  readonly errors: Record<string, string[]>

  constructor(errors: Record<string, string[]>) {
    super('Dados inválidos.')
    this.errors = errors
  }
}

export const errorHandler = (log: Log) => (error: Error, c: Context) => {
  if (error instanceof ValidationError) {
    return c.json({ title: error.message, status: 400, errors: error.errors }, 400)
  }
  if (error instanceof AppError) return c.json({ message: error.message }, error.status)
  log(`${c.req.method} ${c.req.path}\n${describeError(error)}`)
  return c.json({ message: 'Ocorreu um erro interno.' }, 500)
}

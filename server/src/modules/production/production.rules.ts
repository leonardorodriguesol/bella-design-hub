import { BusinessError } from '../../lib/errors.ts'

const MAX_SCHEDULE_QUANTITY = 2147483647
const OVER_LIMIT = 'Quantidade acima do limite permitido.'

export function sumQuantity(planned: number, added: number) {
  return limited(planned + added, MAX_SCHEDULE_QUANTITY)
}

/** Peças do planejamento: cada peça do produto vezes a quantidade planejada. */
export function scheduleParts<T extends { name: string; measurements?: string; quantity: number }>(
  productParts: T[],
  quantity: number,
) {
  return productParts.map((part) => ({
    name: part.name,
    measurements: part.measurements ?? null,
    quantity: limited(part.quantity * quantity, Number.MAX_SAFE_INTEGER),
  }))
}

function limited(value: number, max: number) {
  if (value > max) throw new BusinessError(OVER_LIMIT)
  return value
}

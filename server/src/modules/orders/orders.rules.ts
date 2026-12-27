import { BusinessError } from '../../lib/errors.ts'

/** Limite do contrato para qualquer total. */
const MAX_TOTAL_CENTS = 99999999999999

export function itemTotalCents(quantity: number, unitPriceCents: number) {
  return limited(quantity * unitPriceCents)
}

export function orderTotalCents(items: { quantity: number; unitPriceCents: number }[]) {
  return items.reduce((total, item) => limited(total + itemTotalCents(item.quantity, item.unitPriceCents)), 0)
}

/** O limite é bem menor que o maior inteiro seguro: o que passa dele é recusado mesmo com arredondamento. */
function limited(cents: number) {
  if (cents > MAX_TOTAL_CENTS) throw new BusinessError('Valor total do pedido acima do limite permitido.')
  return cents
}

import { BusinessError } from '../../lib/errors.ts'

interface ItemValues {
  description: string
  quantity: number
  unitPriceCents: number
}

export type OrderLine = ItemValues & { id: string }
export type RequestedItem = ItemValues & { orderItemId?: string | null }
export type ServiceOrderLine = ItemValues & { orderItemId: string | null; isExtra: boolean }

/**
 * Itens vinculados ao pedido: só os enviados com `orderItemId`, com os valores enviados;
 * sem nenhum, todos os do pedido, copiados. Os avulsos entram depois.
 */
export function buildServiceOrderItems(orderLines: OrderLine[], requested: RequestedItem[]): ServiceOrderLine[] {
  const orderItemIds = new Set(orderLines.map((line) => line.id))
  const linked: ServiceOrderLine[] = []
  const extras: ServiceOrderLine[] = []

  for (const { orderItemId, description, quantity, unitPriceCents } of requested) {
    const item = { description: description.trim(), quantity, unitPriceCents }
    if (orderItemId == null) {
      extras.push({ ...item, orderItemId: null, isExtra: true })
    } else if (orderItemIds.has(orderItemId)) {
      linked.push({ ...item, orderItemId, isExtra: false })
    } else {
      throw new BusinessError('Um ou mais itens informados não pertencem ao pedido.')
    }
  }

  const fromOrder = linked.length
    ? linked
    : orderLines.map(({ id, description, quantity, unitPriceCents }) => ({
        orderItemId: id,
        description,
        quantity,
        unitPriceCents,
        isExtra: false,
      }))

  return [...fromOrder, ...extras]
}

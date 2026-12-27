import type { OrderStatus } from '../types/order'

/** O status gravado, ou o atraso, que é calculado e não existe no servidor. */
export type OrderSituation = OrderStatus | 'Overdue'

export const orderStatusLabels: Record<OrderSituation, string> = {
  Pending: 'Pendente',
  InProduction: 'Produção',
  Shipped: 'Enviado',
  Delivered: 'Entregue',
  Cancelled: 'Cancelado',
  Overdue: 'Atrasado',
}

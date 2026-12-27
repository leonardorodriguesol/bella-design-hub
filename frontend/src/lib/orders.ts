import type { Order, OrderStatus } from '../types/order'
import type { ServiceOrder } from '../types/serviceOrder'
import { todayLocal } from './dates'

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

/** Abas da tela Pedidos. O endereço usa o mesmo valor: `/orders?status=Overdue`. */
export const orderTabs: { value: OrderSituation; label: string }[] = [
  { value: 'Pending', label: 'Pendentes' },
  { value: 'InProduction', label: 'Em produção' },
  { value: 'Shipped', label: 'Enviados' },
  { value: 'Delivered', label: 'Entregues' },
  { value: 'Cancelled', label: 'Cancelados' },
  { value: 'Overdue', label: 'Atrasados' },
]

export const isOpenOrder = (order: Pick<Order, 'status'>) => order.status !== 'Delivered' && order.status !== 'Cancelled'

/** Atrasado só a partir do dia seguinte à entrega. */
export const isOrderOverdue = (order: Pick<Order, 'status' | 'deliveryDate'>) =>
  Boolean(order.deliveryDate) && isOpenOrder(order) && order.deliveryDate!.slice(0, 10) < todayLocal()

/** O que a etiqueta mostra: o atraso vale mais que o status. */
export const getOrderSituation = (order: Pick<Order, 'status' | 'deliveryDate'>): OrderSituation =>
  isOrderOverdue(order) ? 'Overdue' : order.status

/** Um pedido atrasado está na aba do status dele e também em Atrasados. */
export const isInTab = (order: Pick<Order, 'status' | 'deliveryDate'>, tab: OrderSituation) =>
  tab === 'Overdue' ? isOrderOverdue(order) : order.status === tab

export const countInTab = (orders: Pick<Order, 'status' | 'deliveryDate'>[], tab: OrderSituation) =>
  orders.filter((order) => isInTab(order, tab)).length

/** Ordem de serviço cancelada não conta como gerada. */
export const hasServiceOrder = (serviceOrders: Pick<ServiceOrder, 'orderId' | 'status'>[], orderId: string) =>
  serviceOrders.some((serviceOrder) => serviceOrder.orderId === orderId && serviceOrder.status !== 'Cancelled')

const DELIVERIES_SHOWN = 5

/** Em aberto e com data, da mais antiga para a mais nova: as atrasadas ficam no topo. */
export const getUpcomingDeliveries = (orders: Order[]) =>
  orders
    .filter((order) => isOpenOrder(order) && order.deliveryDate)
    .sort((a, b) => a.deliveryDate!.slice(0, 10).localeCompare(b.deliveryDate!.slice(0, 10)) || a.code.localeCompare(b.code))
    .slice(0, DELIVERIES_SHOWN)

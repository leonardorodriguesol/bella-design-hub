import { orderStatusLabels, type OrderSituation } from '../../lib/orders'

const styles: Record<OrderSituation, string> = {
  Pending: 'border-brand-200 bg-white text-brand-800',
  InProduction: 'border-brand-100 bg-brand-100 text-brand-800',
  Shipped: 'border-brand-200 bg-brand-200 text-brand-900',
  Delivered: 'border-emerald-100 bg-emerald-100 text-emerald-800',
  Cancelled: 'border-stone-200 bg-stone-100 text-stone-700',
  Overdue: 'border-red-200 bg-red-50 text-red-700',
}

export const StatusBadge = ({ status }: { status: OrderSituation }) => (
  <span className={`inline-block whitespace-nowrap rounded-full border px-3 py-0.5 text-xs font-semibold ${styles[status]}`}>
    {orderStatusLabels[status]}
  </span>
)

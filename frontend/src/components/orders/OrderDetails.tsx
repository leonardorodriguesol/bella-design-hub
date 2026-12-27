import { useCustomers } from '../../hooks/useCustomers'
import { useServiceOrders } from '../../hooks/useServiceOrders'
import { formatCalendarDate } from '../../lib/dates'
import { formatCurrency } from '../../lib/money'
import { getOrderSituation, hasServiceOrder, isOrderOverdue, orderStatusLabels } from '../../lib/orders'
import type { Order, OrderStatus } from '../../types/order'
import { Button, ButtonLink } from '../ui/Button'
import { Detail } from '../ui/Detail'
import { EditIcon, TrashIcon, TruckIcon } from '../ui/icons'
import { SidePanel } from '../ui/SidePanel'
import { StatusBadge } from '../ui/StatusBadge'
import { Table } from '../ui/Table'

const steps: OrderStatus[] = ['Pending', 'InProduction', 'Shipped', 'Delivered']

type OrderDetailsProps = {
  order: Order
  /** Motivo de uma exclusão recusada: o aviso da página fica atrás do painel. */
  error: string | null
  isDeleting: boolean
  onEdit: () => void
  onDelete: () => void
  onClose: () => void
}

export const OrderDetails = ({ order, error, isDeleting, onEdit, onDelete, onClose }: OrderDetailsProps) => {
  const { data: customers } = useCustomers()
  const { data: serviceOrders, error: serviceOrdersError } = useServiceOrders()
  const customer = customers?.find((item) => item.id === order.customerId)
  // sem a lista das ordens não dá para dizer que falta gerar
  const known = serviceOrders && !serviceOrdersError
  const generated = known && hasServiceOrder(serviceOrders, order.id)

  return (
    <SidePanel
      title={customer?.name ?? order.code}
      subtitle={`${order.code}, criado em ${new Date(order.createdAt).toLocaleDateString('pt-BR')}`}
      onClose={onClose}
    >
      <div className="flex flex-wrap gap-2">
        {known && !generated && (
          <ButtonLink to={`/service-orders?order=${encodeURIComponent(order.id)}`}>
            <TruckIcon />
            Gerar ordem de serviço
          </ButtonLink>
        )}
        {(generated || serviceOrdersError) && (
          <ButtonLink variant="secondary" to="/service-orders">
            <TruckIcon />
            Ver ordens de serviço
          </ButtonLink>
        )}
        <Button variant="secondary" onClick={onEdit}>
          <EditIcon className="h-4 w-4" />
          Editar
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {isOrderOverdue(order) && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          Pedido atrasado — atualize o status para acompanhar.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4">
        <Detail label="Status">
          <StatusBadge status={getOrderSituation(order)} />
        </Detail>
        <Detail label="Entrega prevista">{formatCalendarDate(order.deliveryDate)}</Detail>
        <Detail label="Telefone">{customer?.phone || '—'}</Detail>
        <Detail label="Ordem de serviço">
          {serviceOrdersError ? 'Não foi possível consultar' : !known ? 'Consultando...' : generated ? 'Gerada' : 'Ainda não gerada'}
        </Detail>
        <Detail label="Atualizado em">
          {order.updatedAt ? new Date(order.updatedAt).toLocaleDateString('pt-BR') : '—'}
        </Detail>
      </div>

      {/* pedido cancelado não tem etapas concluídas: basta o "Cancelado" acima */}
      {order.status !== 'Cancelled' && (
        <ol aria-label="Etapas" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {steps.map((step, index) => {
            const reached = index <= steps.indexOf(order.status)
            return (
              <li key={step} className={`flex items-center gap-2 ${reached ? 'font-semibold text-brand-900' : 'text-brand-800/70'}`}>
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${reached ? 'bg-brand-600' : 'bg-brand-200'}`} />
                {orderStatusLabels[step]}
                {!reached && <span className="sr-only">(ainda não)</span>}
              </li>
            )
          })}
        </ol>
      )}

      <Table
        columns={[
          { label: 'Item' },
          { label: 'Qtd.', align: 'right' },
          { label: 'Valor unitário', align: 'right' },
          { label: 'Total', align: 'right' },
        ]}
        footer={
          <tr>
            <td className="px-5 py-3" colSpan={3}>
              Total do pedido
            </td>
            <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(order.totalAmount)}</td>
          </tr>
        }
      >
        {order.items.map((item, index) => (
          <tr key={item.id ?? index}>
            <td className="px-5 py-3 font-semibold">{item.description}</td>
            <td className="px-5 py-3 text-right">{item.quantity.toLocaleString('pt-BR')}</td>
            <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(item.unitPrice)}</td>
            <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(item.unitPrice * item.quantity)}</td>
          </tr>
        ))}
      </Table>

      <button
        type="button"
        className="mt-auto inline-flex items-center gap-2 self-start rounded-lg px-1 py-2 text-sm font-semibold text-red-700 hover:underline disabled:opacity-60"
        onClick={onDelete}
        disabled={isDeleting}
      >
        <TrashIcon />
        Excluir pedido
      </button>
    </SidePanel>
  )
}

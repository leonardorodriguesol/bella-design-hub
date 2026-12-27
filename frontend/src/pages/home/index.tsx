import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { ButtonLink } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { PlusIcon, PrintIcon } from '../../components/ui/icons'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { Table } from '../../components/ui/Table'
import { useCustomers } from '../../hooks/useCustomers'
import { useOrders } from '../../hooks/useOrders'
import { usePageSummary } from '../../hooks/usePageSummary'
import { useProductionSchedules } from '../../hooks/useProductionSchedules'
import { useServiceOrders } from '../../hooks/useServiceOrders'
import { formatCalendarDate, parseCalendarDate, todayLocal } from '../../lib/dates'
import { countInTab, getOrderSituation, getUpcomingDeliveries, hasServiceOrder, type OrderSituation } from '../../lib/orders'
import { countParts, sumParts } from '../../lib/production'
import { countLabel } from '../../lib/text'
import type { Order } from '../../types/order'

const counters: { tab: OrderSituation; label: string }[] = [
  { tab: 'Pending', label: 'Pedidos pendentes' },
  { tab: 'InProduction', label: 'Em produção' },
  { tab: 'Shipped', label: 'Enviados' },
  { tab: 'Overdue', label: 'Atrasados' },
]

const steps = [
  { title: 'Cadastre um cliente', text: 'Nome, telefone e endereço de quem está comprando.', button: 'Novo cliente', to: '/customers?new=1' },
  {
    title: 'Cadastre seus produtos (opcional)',
    text: 'Preenche o preço no pedido e calcula as peças do dia.',
    button: 'Novo produto',
    to: '/products?new=1',
  },
  {
    title: 'Registre o primeiro pedido',
    text: 'Depois disso, esta tela mostra as entregas e o plano do dia.',
    button: 'Novo pedido',
    to: '/orders?new=1',
  },
]

const linkClasses = 'font-semibold text-brand-700 underline hover:text-brand-900'
const failure = (text: string) => <p className="text-sm text-red-700">{text}</p>

const longDate = (value: string) => {
  const text = parseCalendarDate(value)?.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) ?? ''
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const Panel = ({ title, link, children }: { title: string; link?: ReactNode; children: ReactNode }) => (
  <section aria-label={title} className="rounded-2xl border border-brand-100 bg-white pb-2">
    <div className="flex items-baseline justify-between gap-4 px-5 pb-1 pt-5">
      <h2 className="font-semibold text-brand-900">{title}</h2>
      {link && <span className="text-sm">{link}</span>}
    </div>
    {children}
  </section>
)

const GettingStarted = () => (
  <>
    <section aria-label="Comece por aqui" className="rounded-2xl border border-brand-100 bg-white">
      <h2 className="px-5 pt-5 font-semibold text-brand-900">Comece por aqui</h2>
      <ol className="divide-y divide-brand-100">
        {steps.map((step, index) => (
          <li key={step.title} className="flex items-center gap-4 px-5 py-4">
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-900">
              {index + 1}
            </span>
            <div className="flex-1 text-sm">
              <p className="font-semibold text-brand-900">{step.title}</p>
              <p className="text-brand-800">{step.text}</p>
            </div>
            <ButtonLink to={step.to} variant={index === 0 ? 'primary' : 'secondary'}>
              <PlusIcon />
              {step.button}
            </ButtonLink>
          </li>
        ))}
      </ol>
    </section>
    <p className="text-sm text-brand-800">
      Já usava o programa em outro computador?{' '}
      <Link to="/backup" className={linkClasses}>
        Restaurar um backup
      </Link>
    </p>
  </>
)

const Counters = ({ orders, failed }: { orders?: Order[]; failed: boolean }) => (
  <section aria-label="Pedidos por situação" className="rounded-2xl border border-brand-100 bg-white">
    {failed ? (
      <div className="p-5">{failure('Não foi possível carregar os pedidos.')}</div>
    ) : !orders ? (
      <p className="p-5 text-sm text-brand-800">Carregando pedidos...</p>
    ) : (
      <div className="grid grid-cols-4 divide-x divide-brand-100">
        {counters.map(({ tab, label }) => (
          <Link
            key={tab}
            to={`/orders?status=${tab}`}
            className="px-5 py-4 transition first:rounded-l-2xl last:rounded-r-2xl hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400"
          >
            <span className="block text-2xl font-bold text-brand-900">{countInTab(orders, tab).toLocaleString('pt-BR')}</span>{' '}
            <span className="text-sm text-brand-800">{label}</span>
          </Link>
        ))}
      </div>
    )}
  </section>
)

const Deliveries = ({ orders, failed, today }: { orders?: Order[]; failed: boolean; today: string }) => {
  const { data: customers, error: customersError } = useCustomers()
  const { data: serviceOrders, error: serviceOrdersError } = useServiceOrders()
  const customerNames = useMemo(() => new Map(customers?.map((customer) => [customer.id, customer.name])), [customers])
  const deliveries = getUpcomingDeliveries(orders ?? [])
  const loading = !orders || (!customers && !customersError)

  if (failed || loading || deliveries.length === 0) {
    return (
      <Panel title="Próximas entregas">
        <div className="px-5 pb-4 pt-3">
          {failed ? (
            failure('Não foi possível carregar os pedidos.')
          ) : loading ? (
            <p className="text-sm text-brand-800">Carregando entregas...</p>
          ) : (
            <EmptyState
              title="Nenhuma entrega marcada"
              text="Os pedidos em aberto com data de entrega aparecem aqui."
              action={
                <ButtonLink variant="secondary" to="/orders">
                  Ver pedidos
                </ButtonLink>
              }
            />
          )}
        </div>
      </Panel>
    )
  }

  const serviceOrderCell = (order: Order) => {
    // sem a lista das ordens, "Gerar agora" poderia criar uma segunda OS
    if (serviceOrdersError) return '—'
    if (!serviceOrders) return 'Carregando...'
    if (hasServiceOrder(serviceOrders, order.id)) return 'Pronta'
    return (
      <Link to={`/service-orders?order=${encodeURIComponent(order.id)}`} className={linkClasses}>
        Gerar agora
      </Link>
    )
  }

  return (
    <Panel
      title="Próximas entregas"
      link={
        <Link to="/orders" className={linkClasses}>
          Ver pedidos
        </Link>
      }
    >
      <Table plain columns={[{ label: 'Entrega' }, { label: 'Pedido' }, { label: 'Status' }, { label: 'Ordem de serviço' }]}>
        {deliveries.map((order) => (
          <tr key={order.id}>
            <td className="px-5 py-3 font-semibold">
              {order.deliveryDate!.slice(0, 10) === today ? 'Hoje' : formatCalendarDate(order.deliveryDate).slice(0, 5)}
            </td>
            <td className="px-5 py-3">
              <p>{customerNames.get(order.customerId) ?? '—'}</p>
              <p className="text-brand-800">{order.code}</p>
            </td>
            <td className="px-5 py-3">
              <StatusBadge status={getOrderSituation(order)} />
            </td>
            <td className="px-5 py-3">{serviceOrderCell(order)}</td>
          </tr>
        ))}
      </Table>
      {(customersError || serviceOrdersError) && (
        <div className="space-y-1 px-5 py-3">
          {customersError && failure('Não foi possível carregar os nomes dos clientes.')}
          {serviceOrdersError && failure('Não foi possível consultar as ordens de serviço.')}
        </div>
      )}
    </Panel>
  )
}

export const Home = () => {
  const [today] = useState(todayLocal)
  const { data: orders, error: ordersError } = useOrders()
  const planFilters = useMemo(() => ({ scheduledDate: today }), [today])
  const { data: schedules, error: schedulesError } = useProductionSchedules(planFilters)
  const failed = Boolean(ordersError)
  const hasPlan = !schedulesError && Boolean(schedules?.length)

  usePageSummary(longDate(today))

  // só com a lista carregada: em falha, pareceria que os dados sumiram
  if (!failed && orders?.length === 0) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <GettingStarted />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap gap-3">
        <ButtonLink to="/orders?new=1">
          <PlusIcon />
          Novo pedido
        </ButtonLink>
        <ButtonLink variant="secondary" to="/expenses?new=1">
          <PlusIcon />
          Nova despesa
        </ButtonLink>
        {hasPlan && (
          <ButtonLink variant="secondary" to="/production?print=1">
            <PrintIcon />
            Imprimir plano de hoje
          </ButtonLink>
        )}
      </div>

      <Counters orders={orders} failed={failed} />

      <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <Deliveries orders={orders} failed={failed} today={today} />

        <Panel
          title="Hoje na oficina"
          link={
            hasPlan && (
              <Link to="/production" className={linkClasses}>
                Ver plano
              </Link>
            )
          }
        >
          <div className="px-5 pb-4 pt-3 text-sm">
            {schedulesError ? (
              failure('Não foi possível carregar o plano de hoje.')
            ) : !schedules ? (
              <p className="text-brand-800">Carregando o plano...</p>
            ) : schedules.length === 0 ? (
              <EmptyState
                title="Nada planejado para hoje"
                text="Escolha os produtos que serão fabricados."
                action={
                  <ButtonLink variant="secondary" to="/production">
                    Montar o plano
                  </ButtonLink>
                }
              />
            ) : (
              <>
                <ul className="space-y-1 font-semibold text-brand-900">
                  {schedules.map((schedule) => (
                    <li key={schedule.id}>
                      {schedule.quantity.toLocaleString('pt-BR')} × {schedule.product?.name ?? 'Produto'}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-brand-800">{countLabel(countParts(sumParts(schedules)), 'peça', 'peças')} para separar</p>
              </>
            )}
          </div>
        </Panel>
      </div>
    </div>
  )
}

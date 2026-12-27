import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { MonthPicker } from '../../components/ui/MonthPicker'
import { Table } from '../../components/ui/Table'
import { useCustomers } from '../../hooks/useCustomers'
import { useExpenses } from '../../hooks/useExpenses'
import { useOrders } from '../../hooks/useOrders'
import { usePageSummary } from '../../hooks/usePageSummary'
import { useServiceOrders } from '../../hooks/useServiceOrders'
import { getMonthRange, parseCalendarDate, todayLocal } from '../../lib/dates'
import { expenseCategories } from '../../lib/expenses'
import { formatCurrency } from '../../lib/money'
import { countLabel } from '../../lib/text'
import type { Order } from '../../types/order'

const linkClasses = 'text-sm font-semibold text-brand-700 underline hover:text-brand-900'

/** Em que dia o pedido conta: o da entrega ou, sem ela, o da criação. */
const getAccountingDate = (order: Order) => parseCalendarDate(order.deliveryDate) ?? new Date(order.createdAt)

export const Finance = () => {
  usePageSummary('Pedidos entregues menos despesas')
  const [selectedMonth, setSelectedMonth] = useState(() => todayLocal().slice(0, 7))

  const { data: orders, isLoading: ordersLoading, error: ordersError } = useOrders()
  const { data: expenses, isLoading: expensesLoading, error: expensesError } = useExpenses()
  const { data: serviceOrders, isLoading: serviceOrdersLoading, error: serviceOrdersError } = useServiceOrders()
  // só para os nomes: a falha dela não esconde os valores
  const { data: customers } = useCustomers()

  const period = useMemo(() => getMonthRange(selectedMonth), [selectedMonth])

  const deliveredOrders = useMemo(() => {
    if (!orders) return []
    return orders.filter((order) => {
      if (order.status !== 'Delivered') return false
      const accountingDate = getAccountingDate(order)
      if (Number.isNaN(accountingDate.getTime())) return false
      if (accountingDate < period.start) return false
      const endOfDay = new Date(period.end)
      endOfDay.setHours(23, 59, 59, 999)
      if (accountingDate > endOfDay) return false
      return true
    })
  }, [orders, period])

  const filteredExpenses = useMemo(() => {
    if (!expenses) return []
    return expenses.filter((expense) => {
      const expenseDate = parseCalendarDate(expense.expenseDate)
      if (!expenseDate) return false
      if (expenseDate < period.start) return false
      const endOfDay = new Date(period.end)
      endOfDay.setHours(23, 59, 59, 999)
      if (expenseDate > endOfDay) return false
      return true
    })
  }, [expenses, period])

  // os totais saem das mesmas linhas que a tela lista, para a soma sempre bater
  const orderRows = useMemo(() => {
    // os extras seguem o pedido: contam no mês dele, e não na data da OS
    const extrasByOrder = new Map<string, number>()
    for (const serviceOrder of serviceOrders ?? []) {
      if (serviceOrder.status === 'Cancelled') continue
      const extras = serviceOrder.items
        .filter((item) => item.isExtra)
        .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
      extrasByOrder.set(serviceOrder.orderId, (extrasByOrder.get(serviceOrder.orderId) ?? 0) + extras)
    }

    return deliveredOrders
      .map((order) => {
        const extras = extrasByOrder.get(order.id) ?? 0
        return { order, extras, total: order.totalAmount + extras, date: getAccountingDate(order) }
      })
      .sort((a, b) => b.date.getTime() - a.date.getTime())
  }, [deliveredOrders, serviceOrders])

  const categoryRows = useMemo(
    () =>
      expenseCategories
        .map((category) => ({ ...category, expenses: filteredExpenses.filter((expense) => expense.category === category.value) }))
        .filter((row) => row.expenses.length > 0)
        .map((row) => ({ label: row.label, total: row.expenses.reduce((sum, expense) => sum + expense.amount, 0) })),
    [filteredExpenses],
  )

  const customerNames = useMemo(() => new Map(customers?.map((customer) => [customer.id, customer.name])), [customers])

  const totalExtras = orderRows.reduce((sum, row) => sum + row.extras, 0)
  const totalRevenue = orderRows.reduce((sum, row) => sum + row.total, 0)
  const totalExpenses = filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0)
  // em centavos inteiros: a sobra da conta com decimais não pode virar "-R$ 0,00"
  const balance = Math.round((totalRevenue - totalExpenses) * 100) / 100 + 0

  const loading = ordersLoading || expensesLoading || serviceOrdersLoading
  // o resultado depende das três buscas: sem uma delas, nenhum valor é confiável
  const failed = Boolean(ordersError || expensesError || serviceOrdersError)

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <div className="flex">
        <MonthPicker label="Período" value={selectedMonth} onChange={setSelectedMonth} />
      </div>

      {failed ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          Não foi possível carregar os dados do financeiro.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 rounded-2xl border border-brand-100 bg-white">
            <article className="p-5">
              <p className="text-sm text-brand-800">Faturamento</p>
              <p className="text-2xl font-bold text-brand-900">{loading ? '—' : formatCurrency(totalRevenue)}</p>
              {!loading && (
                <p className="mt-1 text-xs text-brand-800">
                  {countLabel(orderRows.length, 'pedido entregue', 'pedidos entregues')}
                  {totalExtras > 0 && `. Inclui ${formatCurrency(totalExtras)} em serviços extras`}
                </p>
              )}
            </article>

            <article className="p-5">
              <p className="text-sm text-brand-800">Despesas</p>
              <p className="text-2xl font-bold text-brand-900">{loading ? '—' : formatCurrency(totalExpenses)}</p>
            </article>

            <article className="p-5">
              <p className="text-sm text-brand-800">Resultado</p>
              <p className={`text-2xl font-bold ${loading ? 'text-brand-900' : balance >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                {loading ? '—' : formatCurrency(balance)}
              </p>
            </article>
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
            <section aria-label="Pedidos que entraram no mês" className="rounded-2xl border border-brand-100 bg-white">
              <div className="flex items-baseline justify-between gap-4 px-5 pb-1 pt-5">
                <h2 className="font-semibold text-brand-900">Pedidos que entraram no mês</h2>
                <Link to="/orders?status=Delivered" className={linkClasses}>
                  Ver pedidos
                </Link>
              </div>
              <Table
                plain
                columns={[{ label: 'Cliente' }, { label: 'Entrega' }, { label: 'Total', align: 'right' }]}
                message={loading ? 'Carregando...' : orderRows.length === 0 ? 'Nenhum pedido entregue neste mês.' : null}
                footer={
                  <tr>
                    <td className="px-5 py-3" colSpan={2}>
                      Total
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(totalRevenue)}</td>
                  </tr>
                }
              >
                {orderRows.map(({ order, extras, total, date }) => (
                  <tr key={order.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold">{customerNames.get(order.customerId) ?? '—'}</p>
                      <p className="text-brand-800">{order.code}</p>
                    </td>
                    <td className="px-5 py-3">
                      <p>{date.toLocaleDateString('pt-BR')}</p>
                      {!parseCalendarDate(order.deliveryDate) && <p className="text-xs text-brand-800">Data de criação</p>}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <p>{formatCurrency(total)}</p>
                      {extras > 0 && <p className="text-xs text-brand-800">{formatCurrency(extras)} de serviços extras</p>}
                    </td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-label="Despesas por categoria" className="rounded-2xl border border-brand-100 bg-white">
              <div className="flex items-baseline justify-between gap-4 px-5 pb-1 pt-5">
                <h2 className="font-semibold text-brand-900">Despesas por categoria</h2>
                <Link to="/expenses" className={linkClasses}>
                  Ver despesas
                </Link>
              </div>
              <Table
                plain
                columns={[{ label: 'Categoria' }, { label: 'Valor', align: 'right' }]}
                message={loading ? 'Carregando...' : categoryRows.length === 0 ? 'Nenhuma despesa neste mês.' : null}
                footer={
                  <tr>
                    <td className="px-5 py-3">Total</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(totalExpenses)}</td>
                  </tr>
                }
              >
                {categoryRows.map((row) => (
                  <tr key={row.label}>
                    <td className="px-5 py-3 font-semibold">{row.label}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(row.total)}</td>
                  </tr>
                ))}
              </Table>
            </section>
          </div>
        </>
      )}
    </section>
  )
}

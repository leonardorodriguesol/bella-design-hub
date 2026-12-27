import { useMemo, useState } from 'react'

import { useOrders } from '../../hooks/useOrders'
import { useExpenses } from '../../hooks/useExpenses'
import { useServiceOrders } from '../../hooks/useServiceOrders'
import { usePageSummary } from '../../hooks/usePageSummary'
import { getMonthRange, parseCalendarDate, todayLocal } from '../../lib/dates'

export const Finance = () => {
  usePageSummary('Pedidos entregues menos despesas')
  const [selectedMonth, setSelectedMonth] = useState(() => todayLocal().slice(0, 7))

  const { data: orders, isLoading: ordersLoading, error: ordersError } = useOrders()
  const { data: expenses, isLoading: expensesLoading, error: expensesError } = useExpenses()
  const { data: serviceOrders, isLoading: serviceOrdersLoading, error: serviceOrdersError } = useServiceOrders()

  const period = useMemo(() => getMonthRange(selectedMonth), [selectedMonth])

  const deliveredOrders = useMemo(() => {
    if (!orders) return []
    return orders.filter((order) => {
      if (order.status !== 'Delivered') return false
      const accountingDate = parseCalendarDate(order.deliveryDate) ?? new Date(order.createdAt)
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

  const summary = useMemo(() => {
    const totalOrders = deliveredOrders.length
    const deliveredIds = new Set(deliveredOrders.map((order) => order.id))
    // os extras seguem o pedido: contam no mês dele, e não na data da OS
    const totalExtras = (serviceOrders ?? [])
      .filter((serviceOrder) => serviceOrder.status !== 'Cancelled' && deliveredIds.has(serviceOrder.orderId))
      .flatMap((serviceOrder) => serviceOrder.items)
      .filter((item) => item.isExtra)
      .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
    const totalRevenue = deliveredOrders.reduce((sum, order) => sum + order.totalAmount, totalExtras)
    const totalExpenses = filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0)

    return { totalOrders, totalExtras, totalRevenue, totalExpenses }
  }, [deliveredOrders, filteredExpenses, serviceOrders])

  const loading = ordersLoading || expensesLoading || serviceOrdersLoading
  const periodLabel = period.start.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const periodBalance = summary.totalRevenue - summary.totalExpenses
  // o resultado depende das três buscas: sem uma delas, nenhum valor é confiável
  const failed = Boolean(ordersError || expensesError || serviceOrdersError)
  const hasNoData = !loading && !failed && deliveredOrders.length === 0 && filteredExpenses.length === 0

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <label className="block w-full max-w-xs text-sm">
        <span className="mb-1 block font-medium text-brand-700">Período</span>
        <input
          type="month"
          className="w-full rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm text-brand-900 focus:border-brand-600 focus:outline-none"
          value={selectedMonth}
          onChange={(event) => {
            if (event.target.value) setSelectedMonth(event.target.value)
          }}
        />
      </label>

      {failed && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-600 shadow-sm">
          Não foi possível carregar os dados do financeiro.
        </div>
      )}

      {!failed && (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-brand-100 bg-white p-5 shadow-sm">
          <p className="text-xs uppercase tracking-[0.3em] text-brand-700">Período</p>
          <p className="mt-3 text-lg font-semibold text-brand-800">{periodLabel}</p>
        </article>

        <article className="rounded-2xl border border-brand-100 bg-white p-5 shadow-sm">
          <p className="text-xs uppercase tracking-[0.3em] text-brand-700">Pedidos entregues</p>
          <p className="mt-3 text-2xl font-semibold text-brand-800">
            {loading ? '—' : summary.totalOrders.toLocaleString('pt-BR')}
          </p>
        </article>

        <article className="rounded-2xl border border-brand-100 bg-white p-5 shadow-sm">
          <p className="text-xs uppercase tracking-[0.3em] text-brand-700">Faturamento</p>
          <p className="mt-3 text-2xl font-semibold text-brand-800">
            {loading ? '—' : summary.totalRevenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </p>
          <p className="mt-1 text-xs text-brand-800">
            {!loading && summary.totalExtras > 0
              ? `Inclui ${summary.totalExtras.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} em serviços extras`
              : 'Soma dos pedidos entregues'}
          </p>
        </article>

        <article className="rounded-2xl border border-brand-100 bg-white p-5 shadow-sm">
          <p className="text-xs uppercase tracking-[0.3em] text-brand-700">Resultado</p>
          <p className={`mt-3 text-2xl font-semibold ${periodBalance >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {loading ? '—' : periodBalance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </p>
          <p className="mt-1 text-xs text-brand-800">
            {loading
              ? '—'
              : `${summary.totalExpenses.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} em despesas`}
          </p>
        </article>
      </div>
      )}

      {hasNoData && (
        <div className="rounded-2xl border border-brand-100 bg-white px-5 py-4 text-sm text-brand-800 shadow-sm">
          Não há dados para o período selecionado.
        </div>
      )}
    </section>
  )
}

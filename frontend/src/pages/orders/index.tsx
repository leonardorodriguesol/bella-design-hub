import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { OrderDetails } from '../../components/orders/OrderDetails'
import { OrderForm, type OrderFormValues } from '../../components/orders/OrderForm'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Feedback } from '../../components/ui/Feedback'
import { IconActionButton } from '../../components/ui/IconActionButton'
import { EditIcon, EyeIcon, PlusIcon, TrashIcon } from '../../components/ui/icons'
import { Modal } from '../../components/ui/Modal'
import { RowMenu } from '../../components/ui/RowMenu'
import { SearchField } from '../../components/ui/SearchField'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { Table } from '../../components/ui/Table'
import { useAddressShortcut } from '../../hooks/useAddressShortcut'
import { useCustomers } from '../../hooks/useCustomers'
import { useFeedback } from '../../hooks/useFeedback'
import { useOrderMutations } from '../../hooks/useOrderMutations'
import { useOrders } from '../../hooks/useOrders'
import { usePageSummary } from '../../hooks/usePageSummary'
import { useProducts } from '../../hooks/useProducts'
import { formatCalendarDate } from '../../lib/dates'
import { getHttpErrorMessage } from '../../lib/httpClient'
import { formatCurrency } from '../../lib/money'
import { countInTab, getOrderSituation, isInTab, orderTabs, type OrderSituation } from '../../lib/orders'
import { countLabel, matchesSearch } from '../../lib/text'
import type { Order, OrderStatus, UpdateOrderInput } from '../../types/order'

const columns = [
  { label: 'Cliente' },
  { label: 'Status' },
  { label: 'Entrega' },
  { label: 'Total', align: 'right' as const },
  { label: 'Ações' },
]

export const Orders = () => {
  const openNew = useAddressShortcut('new') === '1'
  const [params, setParams] = useSearchParams()
  const { data: customers } = useCustomers()
  const { data: products } = useProducts()
  // a lista completa: as contagens das abas não dependem do filtro
  const { data: orders, isLoading, error } = useOrders()
  const { create, update, remove } = useOrderMutations()
  const { feedback, showMessage } = useFeedback()
  const [search, setSearch] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(openNew)
  const [editingOrder, setEditingOrder] = useState<Order | null>(null)
  // só o id: uma cópia do pedido ficaria velha depois de editar
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const [updateError, setUpdateError] = useState<string | null>(null)

  const activeTab = orderTabs.find((tab) => tab.value === params.get('status'))?.value ?? null
  const customerNames = useMemo(() => new Map(customers?.map((customer) => [customer.id, customer.name])), [customers])
  const selectedOrder = orders?.find((order) => order.id === selectedId)

  const displayedOrders = (orders ?? []).filter(
    (order) =>
      (!activeTab || isInTab(order, activeTab)) && matchesSearch(search, customerNames.get(order.customerId), order.code),
  )

  usePageSummary(orders && !error ? countLabel(displayedOrders.length, 'pedido', 'pedidos') : null)

  const selectTab = (tab: OrderSituation | null) => setParams(tab ? { status: tab } : {}, { replace: true })

  // ativos, mais os inativos que o pedido em edição já usa
  const formProducts = useMemo(() => {
    const usedIds = new Set(editingOrder?.items.map((item) => item.productId))
    return (products ?? [])
      .filter((product) => product.isActive || usedIds.has(product.id))
      .map((product) => ({
        id: product.id,
        name: product.name,
        defaultSalePrice: product.defaultSalePrice,
        isActive: product.isActive,
      }))
  }, [products, editingOrder])

  // memorizado: um objeto novo a cada renderização reiniciaria o formulário
  const editDefaultValues = useMemo<OrderFormValues | undefined>(() => {
    if (!editingOrder) return undefined

    return {
      customerId: editingOrder.customerId,
      deliveryDate: editingOrder.deliveryDate?.slice(0, 10) ?? '',
      status: editingOrder.status,
      items: editingOrder.items.map((item) => ({
        productId: item.productId ?? '',
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    }
  }, [editingOrder])

  const openDetails = (order: Order) => {
    setDetailsError(null)
    setSelectedId(order.id)
  }

  const closeCreateModal = () => {
    setCreateError(null)
    setIsCreateOpen(false)
  }

  const closeEditModal = () => {
    setUpdateError(null)
    setEditingOrder(null)
  }

  const handleCreate = async (values: OrderFormValues) => {
    setCreateError(null)
    try {
      await create.mutateAsync({
        customerId: values.customerId,
        deliveryDate: values.deliveryDate?.trim() || undefined,
        items: values.items.map((item) => ({
          productId: item.productId?.trim() ? item.productId : undefined,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
      })
      showMessage('Pedido criado com sucesso!')
      closeCreateModal()
      return true
    } catch (error) {
      const message = getHttpErrorMessage(error, 'Erro ao criar pedido.')
      setCreateError(message)
      showMessage(message, 'error')
      return false
    }
  }

  const handleUpdate = async (values: OrderFormValues) => {
    if (!editingOrder) return false
    setUpdateError(null)
    try {
      const payload: UpdateOrderInput = {
        customerId: values.customerId,
        deliveryDate: values.deliveryDate?.trim() || undefined,
        status: (values.status as OrderStatus) ?? 'Pending',
        items: values.items.map((item) => ({
          productId: item.productId?.trim() ? item.productId : undefined,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
      }

      await update.mutateAsync({ id: editingOrder.id, payload })
      showMessage('Pedido atualizado com sucesso!')
      closeEditModal()
      return true
    } catch (error) {
      const message = getHttpErrorMessage(error, 'Erro ao atualizar pedido.')
      setUpdateError(message)
      showMessage(message, 'error')
      return false
    }
  }

  const handleDelete = (order: Order) => {
    if (!window.confirm(`Deseja excluir o pedido ${order.code}?`)) return
    setDetailsError(null)
    remove.mutate(order.id, {
      onSuccess: () => {
        setSelectedId(null)
        showMessage('Pedido removido com sucesso!')
      },
      onError: (err) => {
        const message = getHttpErrorMessage(err, 'Erro ao remover pedido.')
        setDetailsError(message)
        showMessage(message, 'error')
      },
    })
  }

  const message = isLoading ? (
    'Carregando pedidos...'
  ) : error ? (
    <span className="text-red-700">Não foi possível carregar os pedidos.</span>
  ) : !orders?.length ? (
    <EmptyState title="Nenhum pedido cadastrado." text="Clique em Novo pedido para registrar a primeira venda." />
  ) : displayedOrders.length > 0 ? null : search.trim() ? (
    `Nenhum pedido encontrado para "${search.trim()}".`
  ) : (
    'Nenhum pedido nesta aba.'
  )

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <SearchField label="Buscar cliente ou código" value={search} onChange={setSearch} />
        <Button onClick={() => setIsCreateOpen(true)}>
          <PlusIcon />
          Novo pedido
        </Button>
      </div>

      <Feedback message={feedback} />

      <div role="group" aria-label="Filtrar por status" className="flex flex-wrap border-b border-brand-200">
        {[{ value: null, label: 'Todos' }, ...orderTabs].map((tab) => {
          const active = tab.value === activeTab
          return (
            <button
              key={tab.label}
              type="button"
              aria-pressed={active}
              className={`shrink-0 whitespace-nowrap border-b-[3px] px-3.5 py-2.5 text-sm text-brand-900 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 ${
                active ? 'border-brand-600 font-bold' : 'border-transparent font-medium hover:border-brand-200'
              }`}
              onClick={() => selectTab(tab.value)}
            >
              {tab.label}
              {orders && !error && (
                <span className="font-normal text-brand-700">
                  {' '}
                  {tab.value ? countInTab(orders, tab.value) : orders.length}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <Table columns={columns} message={message} minWidth="min-w-[600px]">
        {displayedOrders.map((order) => (
          <tr key={order.id}>
            <td className="px-5 py-3">
              <button
                type="button"
                className="text-left font-semibold hover:underline"
                onClick={() => openDetails(order)}
              >
                {customerNames.get(order.customerId) ?? '—'}
              </button>
              <p className="text-brand-800">{order.code}</p>
            </td>
            <td className="px-5 py-3">
              <StatusBadge status={getOrderSituation(order)} />
            </td>
            <td className="px-5 py-3">{formatCalendarDate(order.deliveryDate)}</td>
            <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(order.totalAmount)}</td>
            <td className="px-5 py-3">
              <div className="flex justify-end gap-1">
                <IconActionButton label="Editar" onClick={() => setEditingOrder(order)}>
                  <EditIcon />
                </IconActionButton>
                <RowMenu
                  items={[
                    { label: 'Detalhes', icon: <EyeIcon />, onSelect: () => openDetails(order) },
                    {
                      label: 'Excluir',
                      icon: <TrashIcon />,
                      danger: true,
                      disabled: remove.isPending,
                      onSelect: () => handleDelete(order),
                    },
                  ]}
                />
              </div>
            </td>
          </tr>
        ))}
      </Table>

      {selectedOrder && (
        <OrderDetails
          order={selectedOrder}
          error={detailsError}
          isDeleting={remove.isPending}
          onEdit={() => setEditingOrder(selectedOrder)}
          onDelete={() => handleDelete(selectedOrder)}
          onClose={() => setSelectedId(null)}
        />
      )}

      {isCreateOpen && customers && (
        <Modal title="Novo pedido" error={createError} onClose={closeCreateModal}>
          <OrderForm customers={customers} products={formProducts} onSubmit={handleCreate} isSubmitting={create.isPending} />
        </Modal>
      )}

      {editingOrder && customers && (
        <Modal title={`Editar ${editingOrder.code}`} error={updateError} onClose={closeEditModal}>
          <OrderForm
            customers={customers}
            defaultValues={editDefaultValues}
            products={formProducts}
            onSubmit={handleUpdate}
            isSubmitting={update.isPending}
            showStatusField
          />
        </Modal>
      )}
    </section>
  )
}

import { useMemo, useState } from 'react'

import { CustomerForm } from '../../components/customers/CustomerForm'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Feedback } from '../../components/ui/Feedback'
import { IconActionButton } from '../../components/ui/IconActionButton'
import { EditIcon, PlusIcon, TrashIcon } from '../../components/ui/icons'
import { Modal } from '../../components/ui/Modal'
import { RowMenu } from '../../components/ui/RowMenu'
import { SearchField } from '../../components/ui/SearchField'
import { Table } from '../../components/ui/Table'
import { useAddressShortcut } from '../../hooks/useAddressShortcut'
import { useCustomerMutations } from '../../hooks/useCustomerMutations'
import { useCustomers } from '../../hooks/useCustomers'
import { useFeedback } from '../../hooks/useFeedback'
import { usePageSummary } from '../../hooks/usePageSummary'
import { getHttpErrorMessage } from '../../lib/httpClient'
import { countLabel, matchesSearch } from '../../lib/text'
import type { CreateCustomerInput, Customer } from '../../types/customer'

const columns = [{ label: 'Cliente' }, { label: 'Telefone' }, { label: 'Endereço' }, { label: 'Ações' }]

export const Customers = () => {
  const openNew = useAddressShortcut('new') === '1'
  const { data: customers, isLoading, error } = useCustomers()
  const { create, update, remove } = useCustomerMutations()
  const { feedback, showMessage } = useFeedback()
  const [search, setSearch] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(openNew)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  usePageSummary(customers && !error ? countLabel(customers.length, 'cliente', 'clientes') : null)

  const displayedCustomers = (customers ?? []).filter((customer) => matchesSearch(search, customer.name))

  const closeCreateModal = () => {
    setFormError(null)
    setIsCreateOpen(false)
  }

  const closeEditModal = () => {
    setFormError(null)
    setEditingCustomer(null)
  }

  const handleCreate = async (values: CreateCustomerInput) => {
    setFormError(null)
    try {
      await create.mutateAsync(values)
      showMessage('Cliente criado com sucesso!')
      closeCreateModal()
      return true
    } catch (err) {
      const message = getHttpErrorMessage(err, 'Erro ao criar cliente.')
      setFormError(message)
      showMessage(message, 'error')
      return false
    }
  }

  const handleUpdate = async (values: CreateCustomerInput) => {
    if (!editingCustomer) return false
    setFormError(null)
    try {
      await update.mutateAsync({ id: editingCustomer.id, payload: values })
      showMessage('Cliente atualizado com sucesso!')
      closeEditModal()
      return true
    } catch (err) {
      const message = getHttpErrorMessage(err, 'Erro ao atualizar cliente.')
      setFormError(message)
      showMessage(message, 'error')
      return false
    }
  }

  // memorizado: um objeto novo a cada renderização reiniciaria o formulário
  const editDefaultValues = useMemo<CreateCustomerInput | undefined>(() => {
    if (!editingCustomer) return undefined

    return {
      name: editingCustomer.name,
      email: editingCustomer.email ?? undefined,
      phone: editingCustomer.phone ?? undefined,
      address: editingCustomer.address ?? undefined,
    }
  }, [editingCustomer])

  const handleDelete = (customer: Customer) => {
    if (!window.confirm(`Deseja excluir ${customer.name}?`)) {
      return
    }

    remove.mutate(customer.id, {
      onSuccess: () => showMessage('Cliente removido com sucesso!'),
      onError: (err) => showMessage(getHttpErrorMessage(err, 'Erro ao remover cliente.'), 'error'),
    })
  }

  const message = isLoading ? (
    'Carregando clientes...'
  ) : error ? (
    <span className="text-red-700">Não foi possível carregar os clientes.</span>
  ) : !customers?.length ? (
    <EmptyState title="Nenhum cliente cadastrado." text="Clique em Novo cliente para cadastrar quem está comprando." />
  ) : displayedCustomers.length === 0 ? (
    `Nenhum cliente encontrado para "${search.trim()}".`
  ) : null

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <SearchField label="Buscar por nome" value={search} onChange={setSearch} />
        <Button onClick={() => setIsCreateOpen(true)}>
          <PlusIcon />
          Novo cliente
        </Button>
      </div>

      <Feedback message={feedback} />

      <Table columns={columns} message={message} minWidth="min-w-[600px]">
        {displayedCustomers.map((customer) => (
          <tr key={customer.id}>
            <td className="px-5 py-3">
              <p className="font-semibold">{customer.name}</p>
              <p className="text-brand-800">{customer.email || 'Sem e-mail'}</p>
            </td>
            <td className="whitespace-nowrap px-5 py-3">{customer.phone || '—'}</td>
            <td className="px-5 py-3">{customer.address || '—'}</td>
            <td className="px-5 py-3">
              <div className="flex justify-end gap-1">
                <IconActionButton label="Editar" onClick={() => setEditingCustomer(customer)}>
                  <EditIcon />
                </IconActionButton>
                <RowMenu
                  items={[
                    {
                      label: 'Excluir',
                      icon: <TrashIcon />,
                      danger: true,
                      disabled: remove.isPending,
                      onSelect: () => handleDelete(customer),
                    },
                  ]}
                />
              </div>
            </td>
          </tr>
        ))}
      </Table>

      {isCreateOpen && (
        <Modal title="Novo cliente" size="md" error={formError} onClose={closeCreateModal}>
          <CustomerForm onSubmit={handleCreate} isSubmitting={create.isPending} />
        </Modal>
      )}

      {editingCustomer && (
        <Modal title={editingCustomer.name} size="md" error={formError} onClose={closeEditModal}>
          <CustomerForm defaultValues={editDefaultValues} onSubmit={handleUpdate} isSubmitting={update.isPending} />
        </Modal>
      )}
    </section>
  )
}

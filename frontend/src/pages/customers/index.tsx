import { useMemo, useRef, useState } from 'react'

import { CustomerForm } from '../../components/customers/CustomerForm'
import { IconActionButton } from '../../components/ui/IconActionButton'
import { useCustomerMutations } from '../../hooks/useCustomerMutations'
import { useCustomers } from '../../hooks/useCustomers'
import { getHttpErrorMessage } from '../../lib/httpClient'
import type { Customer } from '../../types/customer'
import type { CreateCustomerInput } from '../../types/customer'

export const Customers = () => {
  const { data, isLoading, error } = useCustomers()
  const { create, update, remove } = useCustomerMutations()
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [feedbackType, setFeedbackType] = useState<'success' | 'error'>('success')
  const [nameFilter, setNameFilter] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const totalCustomers = data?.length ?? 0

  const filteredCustomers = useMemo(() => {
    if (!data) return []
    if (!nameFilter) return data
    const term = nameFilter.trim().toLowerCase()
    return data.filter((customer) => customer.name.toLowerCase().includes(term))
  }, [data, nameFilter])

  const feedbackTimer = useRef<number>(undefined)

  const showMessage = (message: string, type: 'success' | 'error' = 'success') => {
    setFeedback(message)
    setFeedbackType(type)
    window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 4000)
  }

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

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-3xl border border-brand-100 bg-white/95 p-6 text-brand-700 shadow-sm">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <p className="text-sm uppercase tracking-[0.3em] text-brand-400">Clientes</p>
            <h2 className="text-3xl font-semibold text-brand-800">Base de clientes</h2>
            <p className="text-sm text-brand-500">
              Cadastro centralizado para pedidos e ordens de serviço.
            </p>
            <p className="text-xs text-brand-400">
              {isLoading
                ? 'Carregando registros...'
                : `${totalCustomers.toLocaleString('pt-BR')} cliente(s) cadastrados`}
            </p>
          </div>

          <div className="flex w-full max-w-md flex-col gap-3">
            <label className="flex flex-col text-sm text-brand-500">
              <span className="mb-1 font-medium text-brand-700">Filtrar por nome</span>
              <input
                type="text"
                className="rounded-xl border border-brand-100 bg-white px-4 py-2.5 text-brand-700 placeholder:text-brand-300 focus:border-brand-500 focus:outline-none"
                placeholder="Digite parte do nome"
                value={nameFilter}
                onChange={(event) => setNameFilter(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-400"
              onClick={() => setIsCreateOpen(true)}
            >
              <span aria-hidden>＋</span>
              Adicionar cliente
            </button>
          </div>
        </div>
      </header>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm ${
            feedbackType === 'success'
              ? 'border-brand-200 bg-brand-50 text-brand-700'
              : 'border-red-200 bg-red-50 text-red-600'
          }`}
        >
          {feedback}
        </div>
      )}

      <div className="rounded-2xl border border-brand-100 bg-white/95 shadow-sm">
        <table className="w-full min-w-[600px] border-collapse text-left text-sm text-brand-700">
          <thead>
            <tr className="border-b border-brand-100 text-xs uppercase tracking-wide text-brand-400">
              <th className="px-6 py-4">Nome</th>
              <th className="px-6 py-4">Email</th>
              <th className="px-6 py-4">Telefone</th>
              <th className="px-6 py-4">Endereço</th>
              <th className="px-6 py-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td className="px-6 py-6 text-brand-500" colSpan={4}>
                  Carregando clientes...
                </td>
              </tr>
            )}

            {error && (
              <tr>
                <td className="px-6 py-6 text-brand-600" colSpan={4}>
                  Não foi possível carregar os clientes. Verifique se a API está rodando.
                </td>
              </tr>
            )}

            {!isLoading && !error && data && data.length === 0 && (
              <tr>
                <td className="px-6 py-6 text-brand-500" colSpan={4}>
                  Nenhum cliente encontrado.
                </td>
              </tr>
            )}

            {!isLoading && !error && filteredCustomers.length === 0 && data && data.length > 0 && (
              <tr>
                <td className="px-6 py-6 text-brand-500" colSpan={4}>
                  Nenhum cliente encontrado para "{nameFilter}".
                </td>
              </tr>
            )}

            {!isLoading && !error &&
              filteredCustomers.map((customer) => (
                <tr key={customer.id} className="border-t border-brand-100">
                  <td className="px-6 py-4 text-sm font-medium text-brand-800 whitespace-nowrap">{customer.name}</td>
                  <td className="px-6 py-4 text-brand-600">{customer.email ?? '—'}</td>
                  <td className="px-6 py-4 text-brand-600 whitespace-nowrap">{customer.phone ?? '—'}</td>
                  <td className="px-6 py-4 text-brand-600">{customer.address ?? '—'}</td>
                  <td className="px-6 py-4 text-right text-sm">
                    <div className="flex justify-end gap-2">
                      <IconActionButton label="Editar" onClick={() => setEditingCustomer(customer)}>
                        <svg
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M3 21h4l11-11a2.121 2.121 0 0 0-3-3L4 18v3z" />
                          <path d="m14.5 5.5 3 3" />
                        </svg>
                      </IconActionButton>
                      <IconActionButton label="Excluir" variant="danger" onClick={() => handleDelete(customer)} disabled={remove.isPending}>
                        <svg
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M3 6h18" />
                          <path d="M8 6V4h8v2" />
                          <path d="M19 6l-1 14H6L5 6" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                        </svg>
                      </IconActionButton>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {editingCustomer && (
        <div className="overlay fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
          <div className="max-h-[calc(100%-2rem)] w-full max-w-xl overflow-y-auto rounded-3xl border border-brand-100 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.4em] text-brand-400">Editar</p>
                <h3 className="text-xl font-semibold text-brand-700">{editingCustomer.name}</h3>
              </div>
              <button
                type="button"
                className="text-sm font-semibold text-brand-500 hover:text-brand-700"
                onClick={closeEditModal}
              >
                Fechar
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600">
                {formError}
              </div>
            )}

            <CustomerForm
              defaultValues={editDefaultValues}
              onSubmit={handleUpdate}
              isSubmitting={update.isPending}
            />
          </div>
        </div>
      )}

      {isCreateOpen && (
        <div className="overlay fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
          <div className="max-h-[calc(100%-2rem)] w-full max-w-xl overflow-y-auto rounded-3xl border border-brand-100 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.4em] text-brand-400">Novo</p>
                <h3 className="text-xl font-semibold text-brand-700">Adicionar cliente</h3>
              </div>
              <button
                type="button"
                className="text-sm font-semibold text-brand-500 hover:text-brand-700"
                onClick={closeCreateModal}
              >
                Fechar
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600">
                {formError}
              </div>
            )}

            <CustomerForm onSubmit={handleCreate} isSubmitting={create.isPending} />
          </div>
        </div>
      )}
    </section>
  )
}

import { useMemo, useState } from 'react'

import { ExpenseForm, type ExpenseFormValues } from '../../components/expenses/ExpenseForm'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Feedback } from '../../components/ui/Feedback'
import { IconActionButton } from '../../components/ui/IconActionButton'
import { EditIcon, PlusIcon, TrashIcon } from '../../components/ui/icons'
import { Modal } from '../../components/ui/Modal'
import { MonthPicker } from '../../components/ui/MonthPicker'
import { RowMenu } from '../../components/ui/RowMenu'
import { Table } from '../../components/ui/Table'
import { useAddressShortcut } from '../../hooks/useAddressShortcut'
import { useExpenseMutations } from '../../hooks/useExpenseMutations'
import { useExpenses } from '../../hooks/useExpenses'
import { useFeedback } from '../../hooks/useFeedback'
import { usePageSummary } from '../../hooks/usePageSummary'
import { formatCalendarDate, getMonthRange, todayLocal } from '../../lib/dates'
import { expenseCategories } from '../../lib/expenses'
import { getHttpErrorMessage } from '../../lib/httpClient'
import { formatCurrency } from '../../lib/money'
import type { Expense, ExpenseCategory } from '../../types/expense'

const columns = [
  { label: 'Descrição' },
  { label: 'Categoria' },
  { label: 'Data' },
  { label: 'Valor', align: 'right' as const },
  { label: 'Ações' },
]

const categoryLabel = (value: string) => expenseCategories.find((category) => category.value === value)?.label ?? value

export const Expenses = () => {
  const openNew = useAddressShortcut('new') === '1'
  const [selectedMonth, setSelectedMonth] = useState(() => todayLocal().slice(0, 7))
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | ''>('')
  const filters = useMemo(() => {
    const { end } = getMonthRange(selectedMonth)

    return {
      startDate: `${selectedMonth}-01`,
      endDate: `${selectedMonth}-${end.getDate()}`,
      category: selectedCategory || undefined,
    }
  }, [selectedCategory, selectedMonth])
  const { data: expenses, isLoading, error } = useExpenses(filters)
  const { create, update, remove } = useExpenseMutations()
  const { feedback, showMessage } = useFeedback()
  const [isCreateOpen, setIsCreateOpen] = useState(openNew)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const total = (expenses ?? []).reduce((sum, expense) => sum + expense.amount, 0)
  const monthName = getMonthRange(selectedMonth).start.toLocaleDateString('pt-BR', { month: 'long' })

  usePageSummary(
    expenses && !error
      ? `${formatCurrency(total)} em ${monthName}${selectedCategory ? `, só ${categoryLabel(selectedCategory)}` : ''}`
      : null,
  )

  const closeForm = () => {
    setFormError(null)
    setIsCreateOpen(false)
    setEditingExpense(null)
  }

  const handleCreate = async (values: ExpenseFormValues) => {
    setFormError(null)
    try {
      await create.mutateAsync({
        description: values.description,
        amount: values.amount,
        category: values.category as ExpenseCategory,
        expenseDate: values.expenseDate,
        notes: values.notes?.trim() ? values.notes.trim() : undefined,
      })
      showMessage('Despesa criada com sucesso!')
      setIsCreateOpen(false)
      return true
    } catch (err) {
      const message = getHttpErrorMessage(err, 'Erro ao criar despesa.')
      setFormError(message)
      showMessage(message, 'error')
      return false
    }
  }

  const handleUpdate = async (values: ExpenseFormValues) => {
    if (!editingExpense) return false
    setFormError(null)
    try {
      await update.mutateAsync({
        id: editingExpense.id,
        payload: {
          description: values.description,
          amount: values.amount,
          category: values.category as ExpenseCategory,
          expenseDate: values.expenseDate,
          notes: values.notes?.trim() ? values.notes.trim() : undefined,
        },
      })
      showMessage('Despesa atualizada com sucesso!')
      setEditingExpense(null)
      return true
    } catch (err) {
      const message = getHttpErrorMessage(err, 'Erro ao atualizar despesa.')
      setFormError(message)
      showMessage(message, 'error')
      return false
    }
  }

  // memorizado: um objeto novo a cada renderização reiniciaria o formulário
  const editDefaultValues = useMemo<ExpenseFormValues | undefined>(() => {
    if (!editingExpense) return undefined

    return {
      description: editingExpense.description,
      amount: editingExpense.amount,
      category: editingExpense.category,
      expenseDate: editingExpense.expenseDate.slice(0, 10),
      notes: editingExpense.notes ?? '',
    }
  }, [editingExpense])

  const handleDelete = (expense: Expense) => {
    if (!window.confirm(`Deseja remover a despesa "${expense.description}"?`)) return
    remove.mutate(expense.id, {
      onSuccess: () => showMessage('Despesa removida com sucesso!'),
      onError: (err) => showMessage(getHttpErrorMessage(err, 'Erro ao remover despesa.'), 'error'),
    })
  }

  const message = isLoading ? (
    'Carregando despesas...'
  ) : error ? (
    <span className="text-red-700">Não foi possível carregar as despesas.</span>
  ) : !expenses?.length ? (
    <EmptyState title="Nenhuma despesa neste mês." text={selectedCategory ? 'O filtro de categoria está ligado.' : undefined} />
  ) : null

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <MonthPicker label="Mês" value={selectedMonth} onChange={setSelectedMonth} />
        <select
          aria-label="Categoria"
          className="min-h-11 rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 focus:border-brand-600 focus:outline-none"
          value={selectedCategory}
          onChange={(event) => setSelectedCategory(event.target.value as ExpenseCategory | '')}
        >
          <option value="">Todas as categorias</option>
          {expenseCategories.map((category) => (
            <option key={category.value} value={category.value}>
              {category.label}
            </option>
          ))}
        </select>
        <Button className="ml-auto" onClick={() => setIsCreateOpen(true)}>
          <PlusIcon />
          Nova despesa
        </Button>
      </div>

      <Feedback message={feedback} />

      <Table
        columns={columns}
        message={message}
        minWidth="min-w-[600px]"
        footer={
          <tr>
            <td className="px-5 py-3" colSpan={3}>
              Total
            </td>
            <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(total)}</td>
            <td />
          </tr>
        }
      >
        {expenses?.map((expense) => (
          <tr key={expense.id}>
            <td className="px-5 py-3">
              <p className="font-semibold">{expense.description}</p>
              {expense.notes && <p className="text-brand-800">{expense.notes}</p>}
            </td>
            <td className="px-5 py-3">{categoryLabel(expense.category)}</td>
            <td className="px-5 py-3">{formatCalendarDate(expense.expenseDate)}</td>
            <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(expense.amount)}</td>
            <td className="px-5 py-3">
              <div className="flex justify-end gap-1">
                <IconActionButton label="Editar" onClick={() => setEditingExpense(expense)}>
                  <EditIcon />
                </IconActionButton>
                <RowMenu
                  items={[
                    {
                      label: 'Excluir',
                      icon: <TrashIcon />,
                      danger: true,
                      disabled: remove.isPending,
                      onSelect: () => handleDelete(expense),
                    },
                  ]}
                />
              </div>
            </td>
          </tr>
        ))}
      </Table>

      {isCreateOpen && (
        <Modal title="Nova despesa" size="md" error={formError} onClose={closeForm}>
          <ExpenseForm categories={expenseCategories} onSubmit={handleCreate} isSubmitting={create.isPending} />
        </Modal>
      )}

      {editingExpense && (
        <Modal title={editingExpense.description} size="md" error={formError} onClose={closeForm}>
          <ExpenseForm
            categories={expenseCategories}
            defaultValues={editDefaultValues}
            onSubmit={handleUpdate}
            isSubmitting={update.isPending}
          />
        </Modal>
      )}
    </section>
  )
}

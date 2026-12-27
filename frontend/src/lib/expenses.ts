import type { ExpenseCategory } from '../types/expense'

export const expenseCategories: { label: string; value: ExpenseCategory }[] = [
  { label: 'Materiais', value: 'Materials' },
  { label: 'Mão de obra', value: 'Labor' },
  { label: 'Logística', value: 'Logistics' },
  { label: 'Utilidades', value: 'Utilities' },
  { label: 'Outros', value: 'Other' },
]

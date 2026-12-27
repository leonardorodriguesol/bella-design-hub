import type { ReactNode } from 'react'

type EmptyStateProps = { title: string; text?: string; action?: ReactNode }

export const EmptyState = ({ title, text, action }: EmptyStateProps) => (
  <div className="text-sm">
    <p className="font-semibold text-brand-900">{title}</p>
    {text && <p className="mt-1 text-brand-800">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
)

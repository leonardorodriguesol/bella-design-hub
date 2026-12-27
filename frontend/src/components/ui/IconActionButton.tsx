import { type ReactNode } from 'react'

type IconActionButtonProps = {
  label: string
  onClick?: () => void
  disabled?: boolean
  variant?: 'neutral' | 'danger'
  children: ReactNode
}

const variants = {
  neutral: 'text-brand-800 hover:bg-brand-100 focus-visible:ring-brand-400',
  danger: 'text-red-700 hover:bg-red-50 focus-visible:ring-red-400',
}

export const IconActionButton = ({ label, onClick, disabled, variant = 'neutral', children }: IconActionButtonProps) => (
  <button
    type="button"
    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]}`}
    aria-label={label}
    title={label}
    onClick={onClick}
    disabled={disabled}
  >
    {children}
  </button>
)

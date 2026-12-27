export type ButtonVariant = 'primary' | 'secondary' | 'danger'

const variants: Record<ButtonVariant, string> = {
  primary: 'border-brand-600 bg-brand-600 text-white hover:border-brand-700 hover:bg-brand-700',
  secondary: 'border-brand-200 bg-white text-brand-700 hover:bg-brand-50',
  danger: 'border-red-200 bg-white text-red-700 hover:bg-red-50',
}

/** A mesma aparência no botão e no link que parece botão. */
export const buttonClasses = (variant: ButtonVariant) =>
  `inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]}`

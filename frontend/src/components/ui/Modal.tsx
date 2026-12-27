import type { ReactNode } from 'react'

type ModalProps = {
  title: string
  error?: string | null
  onClose: () => void
  size?: 'md' | 'lg'
  children: ReactNode
}

export const Modal = ({ title, error, onClose, size = 'lg', children }: ModalProps) => (
  <div className="overlay fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`max-h-[calc(100%-2rem)] w-full overflow-y-auto rounded-3xl border border-brand-100 bg-white p-6 shadow-2xl ${
        size === 'md' ? 'max-w-xl' : 'max-w-2xl'
      }`}
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-brand-900">{title}</h2>
        <button type="button" className="text-sm font-semibold text-brand-700 hover:text-brand-900" onClick={onClose}>
          Fechar
        </button>
      </div>

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      {children}
    </div>
  </div>
)

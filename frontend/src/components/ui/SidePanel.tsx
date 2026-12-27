import type { ReactNode } from 'react'

import { IconActionButton } from './IconActionButton'
import { CloseIcon } from './icons'

type SidePanelProps = {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
}

/** Detalhes à direita, por cima da tela. Fecha no X ou com um clique fora. */
export const SidePanel = ({ title, subtitle, onClose, children }: SidePanelProps) => (
  <div className="screen-only overlay fixed inset-0 z-40 flex items-stretch bg-black/20">
    <button className="flex-1 cursor-default" type="button" tabIndex={-1} onClick={onClose} aria-label="Fechar detalhes" />
    <div
      role="dialog"
      aria-label={title}
      className="flex w-full max-w-lg flex-col gap-5 overflow-y-auto [&>*]:shrink-0 border-l border-brand-200 bg-white p-6 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-brand-900">{title}</h2>
          {subtitle && <p className="text-sm text-brand-800">{subtitle}</p>}
        </div>
        <IconActionButton label="Fechar painel" onClick={onClose}>
          <CloseIcon />
        </IconActionButton>
      </div>
      {children}
    </div>
  </div>
)

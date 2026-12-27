import type { ReactNode } from 'react'

/** Rótulo em cima, valor embaixo. */
export const Detail = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="text-sm">
    <p className="text-xs font-semibold text-brand-700">{label}</p>
    <div className="mt-0.5 text-brand-900">{children}</div>
  </div>
)

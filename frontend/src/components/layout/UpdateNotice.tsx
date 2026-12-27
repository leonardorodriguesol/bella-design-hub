import { useEffect, useState } from 'react'

import type { UpdateState } from '../../../../shared/src/desktop'
import { getDesktop } from '../../lib/desktop'

const buttonClasses =
  'w-full rounded-xl bg-white px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50'

/** Só aparece quando há versão nova, e fica até a pessoa atualizar. */
export const UpdateNotice = ({ collapsed }: { collapsed: boolean }) => {
  const [update, setUpdate] = useState<UpdateState | null>(null)

  useEffect(() => getDesktop()?.onUpdate(setUpdate), [])

  if (!update) return null

  const downloading = update.status === 'downloading'
  const ready = update.status === 'ready'
  const action = ready ? 'Reiniciar e atualizar' : update.failed ? 'Tentar de novo' : 'Atualizar'
  const run = () => (ready ? getDesktop()?.installUpdate() : getDesktop()?.downloadUpdate())

  if (collapsed) {
    const label = downloading ? `Baixando a atualização: ${update.percent}%` : `${action}: versão ${update.version}`
    return (
      <button
        type="button"
        title={label}
        aria-label={label}
        className="shrink-0 rounded-xl bg-brand-600 px-1 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
        onClick={run}
        disabled={downloading}
      >
        {downloading ? `${update.percent}%` : '↑'}
      </button>
    )
  }

  return (
    <section aria-label="Atualização" className="shrink-0 space-y-3 rounded-2xl bg-brand-600 p-4 text-white shadow-sm">
      <div role="status">
        <p className="text-sm font-semibold">{ready ? 'Atualização pronta' : 'Nova versão disponível'}</p>
        <p className="mt-0.5 text-xs text-white/90">
          {ready
            ? 'O programa fecha, atualiza e abre de novo.'
            : update.failed
              ? 'Não foi possível baixar. Confira a internet.'
              : `Versão ${update.version}`}
        </p>
      </div>
      {downloading ? (
        <div>
          <progress aria-label="Baixando a atualização" className="h-2 w-full appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-white/30 [&::-webkit-progress-value]:bg-white" max={100} value={update.percent} />
          <p className="text-xs">Baixando: {update.percent}%</p>
        </div>
      ) : (
        <button type="button" className={buttonClasses} onClick={run}>
          {action}
        </button>
      )}
    </section>
  )
}

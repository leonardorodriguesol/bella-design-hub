import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { getDesktop } from '../../lib/desktop'

export const Backup = () => {
  const desktop = getDesktop()

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-brand-900">Cópia de segurança</h2>
        <p className="mt-1 text-sm text-brand-800">
          O programa faz uma cópia por dia, mas ela fica neste computador. Exporte uma toda semana para um pendrive ou para a nuvem.
        </p>
      </div>

      {!desktop && (
        <p className="rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-700">
          O backup só funciona no programa instalado.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <article className="flex flex-col gap-4 rounded-2xl border border-brand-100 bg-white p-6 shadow-sm">
          <div className="flex-1 space-y-2">
            <h3 className="text-lg font-semibold text-brand-800">Exportar</h3>
            <p className="text-sm text-brand-800">Grava uma cópia de tudo onde você escolher.</p>
            <p className="text-sm text-brand-800">O arquivo tem dados dos clientes e não tem senha. Guarde em um lugar seguro.</p>
          </div>
          <Button
            className="self-start"
            onClick={() => desktop?.exportBackup()}
            disabled={!desktop}
          >
            Exportar backup
          </Button>
        </article>

        <article className="flex flex-col gap-4 rounded-2xl border border-brand-100 bg-white p-6 shadow-sm">
          <div className="flex-1 space-y-2">
            <h3 className="text-lg font-semibold text-brand-800">Restaurar</h3>
            <p className="text-sm text-brand-800">Troca tudo o que está no programa pelo que havia na cópia escolhida.</p>
            <p className="text-sm text-brand-800">Antes da troca, os dados atuais são guardados e o programa pede confirmação.</p>
          </div>
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => desktop?.restoreBackup()}
            disabled={!desktop}
          >
            Restaurar backup
          </Button>
        </article>
      </div>

      <p className="text-sm text-brand-800">
        Veja o passo a passo em{' '}
        <Link to="/help#cópia-de-segurança" className="font-semibold text-brand-600 underline">
          Ajuda
        </Link>
        .
      </p>
    </section>
  )
}

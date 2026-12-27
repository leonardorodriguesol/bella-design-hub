import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'

import { PageSummaryContext } from '../../hooks/usePageSummary'
import { Header } from './Header'
import { Sidebar } from './Sidebar'

export const RootLayout = () => {
  const [collapsed, setCollapsed] = useState(false)
  const [summary, setSummary] = useState<string | null>(null)
  const { pathname } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const openHelp = (event: KeyboardEvent) => {
      if (event.key !== 'F1') return
      event.preventDefault()
      navigate('/help')
    }
    window.addEventListener('keydown', openHelp)
    return () => window.removeEventListener('keydown', openHelp)
  }, [navigate])

  const gridTemplate = collapsed ? 'grid-cols-[72px_1fr]' : 'grid-cols-[232px_1fr]'

  // sem relative, transform ou filter: a folha impressa e as janelas se posicionam pela página inteira
  return (
    <div className={`grid h-screen print:h-auto ${gridTemplate} bg-brand-50 text-brand-900`}>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((state) => !state)} />
      <div className="flex h-screen min-w-0 flex-col print:h-auto">
        <Header summary={summary} />
        {/* a chave volta ao início ao trocar de tela; na impressão, nada pode ser cortado */}
        <main key={pathname} className="flex-1 overflow-y-auto print:overflow-visible px-7 pb-8 pt-3">
          <PageSummaryContext.Provider value={setSummary}>
            <Outlet />
          </PageSummaryContext.Provider>
        </main>
      </div>
    </div>
  )
}

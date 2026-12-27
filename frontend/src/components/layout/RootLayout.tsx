import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'

import { Header } from './Header'
import { Sidebar } from './Sidebar'

export const RootLayout = () => {
  const [collapsed, setCollapsed] = useState(false)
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

  const gridTemplate = collapsed ? 'grid-cols-[84px_1fr]' : 'grid-cols-[260px_1fr]'

  return (
    <div className={`grid h-screen print:h-auto ${gridTemplate} bg-brand-50 text-brand-900 transition-[grid-template-columns]`}>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((state) => !state)} />
      <div className="flex h-screen min-w-0 flex-col bg-brand-50/70 print:h-auto">
        <Header />
        {/* a chave volta ao início ao trocar de tela; na impressão, nada pode ser cortado */}
        <main key={pathname} className="flex-1 overflow-y-auto print:overflow-visible px-6 py-8 sm:px-8 sm:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

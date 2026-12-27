import { Link, NavLink } from 'react-router-dom'

import { UpdateNotice } from './UpdateNotice'

const navItems = [
  { label: 'Financeiro', to: '/finance' },
  { label: 'Clientes', to: '/customers' },
  { label: 'Pedidos', to: '/orders' },
  { label: 'Ordens de serviço', to: '/service-orders' },
  { label: 'Despesas', to: '/expenses' },
  { label: 'Produção', to: '/production' },
]

const bottomItems = [
  { label: 'Backup', to: '/backup' },
  { label: 'Ajuda', to: '/help' },
]

type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
}

const SidebarLink = ({ label, to, collapsed }: { label: string; to: string; collapsed: boolean }) => (
  <NavLink
    to={to}
    title={label}
    className={({ isActive }) =>
      [
        'flex items-center rounded-xl text-sm font-medium transition text-left',
        collapsed ? 'px-2 py-2 text-xs' : 'px-4 py-3',
        isActive
          ? 'bg-brand-100 text-brand-700 shadow-sm'
          : 'text-brand-500 hover:bg-brand-50 hover:text-brand-800',
      ].join(' ')
    }
  >
    {collapsed ? (
      <>
        <span aria-hidden>{label.slice(0, 1)}</span>
        <span className="sr-only">{label}</span>
      </>
    ) : (
      label
    )}
  </NavLink>
)

export const Sidebar = ({ collapsed, onToggle }: SidebarProps) => {
  return (
    <aside
      className={[
        'flex h-screen flex-col overflow-y-auto border-r border-brand-100 bg-white/90 shadow-sm transition-all',
        collapsed ? 'gap-3 px-2 py-4' : 'gap-5 px-4 py-6',
      ].join(' ')}
    >
      <div className={`window-bar flex w-full items-center ${collapsed ? 'flex-col gap-2' : 'justify-between gap-3'}`}>
        <Link to="/" className="group text-left" title="Ir para Home">
          {collapsed ? (
            <p className="text-lg font-semibold text-brand-800 transition group-hover:text-brand-600">BD</p>
          ) : (
            <>
              <p className="text-[10px] uppercase tracking-[0.6em] text-brand-400 transition group-hover:text-brand-500">Hub</p>
              <p className="text-lg font-semibold text-brand-800 transition group-hover:text-brand-600">Bella Design</p>
            </>
          )}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          className="rounded-lg border border-brand-100 px-2 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-brand-500 transition hover:bg-brand-50"
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
        >
          {collapsed ? '⟩' : '⟨'}
        </button>
      </div>

      <nav className="flex flex-1 flex-col gap-1.5">
        {navItems.map((item) => (
          <SidebarLink key={item.to} {...item} collapsed={collapsed} />
        ))}
      </nav>

      <UpdateNotice collapsed={collapsed} />

      <nav aria-label="Backup e ajuda" className="flex flex-col gap-1.5 border-t border-brand-100 pt-3">
        {bottomItems.map((item) => (
          <SidebarLink key={item.to} {...item} collapsed={collapsed} />
        ))}
      </nav>
    </aside>
  )
}

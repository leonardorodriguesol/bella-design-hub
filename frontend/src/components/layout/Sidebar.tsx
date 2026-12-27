import { Link, NavLink } from 'react-router-dom'

import house from '../../assets/logo-casinha.png'
import logo from '../../assets/logo-bella-design.png'
import { MenuIcon } from '../ui/icons'
import { footerItems, menuGroups, type NavItem } from './navigation'
import { UpdateNotice } from './UpdateNotice'

type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
}

const itemClasses = (collapsed: boolean) =>
  `flex min-h-10 w-full items-center gap-3.5 rounded-xl text-left text-sm font-medium text-brand-900 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 ${
    collapsed ? 'justify-center' : 'px-3'
  }`

const SidebarLink = ({ item: { label, to, icon: Icon }, collapsed }: { item: NavItem; collapsed: boolean }) => (
  <NavLink
    to={to}
    end
    title={collapsed ? label : undefined}
    className={({ isActive }) =>
      `${itemClasses(collapsed)} ${isActive ? 'bg-brand-100 font-semibold [&_svg]:text-brand-600' : 'hover:bg-brand-50 [&_svg]:text-brand-800'}`
    }
  >
    <Icon />
    <span className={collapsed ? 'sr-only' : ''}>{label}</span>
  </NavLink>
)

export const Sidebar = ({ collapsed, onToggle }: SidebarProps) => {
  const toggleLabel = collapsed ? 'Expandir menu' : 'Recolher menu'

  return (
    // branco sólido: é o fundo do logo
    <aside className={`flex h-screen flex-col gap-4 overflow-y-auto [scrollbar-width:thin] border-r border-brand-100 bg-white pb-4 ${collapsed ? 'px-3' : 'px-3.5'}`}>
      <div className={`window-bar flex shrink-0 pt-4 ${collapsed ? 'justify-center' : 'px-2.5'}`}>
        <Link to="/" title="Ir para o Início">
          <img src={collapsed ? house : logo} alt="Bella Design" className={collapsed ? 'w-10' : 'w-[135px]'} />
        </Link>
      </div>

      <nav aria-label="Telas" className="flex flex-1 flex-col gap-4">
        {menuGroups.map((group, index) => (
          <div
            key={group.label ?? 'inicio'}
            role={group.label ? 'group' : undefined}
            aria-label={group.label}
            className={`flex flex-col gap-1 ${collapsed && index > 0 ? 'border-t border-brand-100 pt-4' : ''}`}
          >
            {group.label && !collapsed && (
              <p aria-hidden className="px-3 pb-1 text-xs font-semibold text-brand-700">
                {group.label}
              </p>
            )}
            {group.items.map((item) => (
              <SidebarLink key={item.to} item={item} collapsed={collapsed} />
            ))}
          </div>
        ))}
      </nav>

      <UpdateNotice collapsed={collapsed} />

      <nav aria-label="Backup, ajuda e menu" className="flex shrink-0 flex-col gap-1 border-t border-brand-100 pt-3">
        {footerItems.map((item) => (
          <SidebarLink key={item.to} item={item} collapsed={collapsed} />
        ))}
        <button
          type="button"
          title={collapsed ? toggleLabel : undefined}
          aria-expanded={!collapsed}
          className={`${itemClasses(collapsed)} hover:bg-brand-50 [&_svg]:text-brand-800`}
          onClick={onToggle}
        >
          <MenuIcon />
          <span className={collapsed ? 'sr-only' : ''}>{toggleLabel}</span>
        </button>
      </nav>
    </aside>
  )
}

import {
  BackupIcon,
  CustomersIcon,
  ExpensesIcon,
  FinanceIcon,
  HelpIcon,
  HomeIcon,
  OrdersIcon,
  PlanIcon,
  ProductsIcon,
  TruckIcon,
} from '../ui/icons'

export type NavItem = { label: string; to: string; icon: typeof HomeIcon }

export const menuGroups: { label?: string; items: NavItem[] }[] = [
  { items: [{ label: 'Início', to: '/', icon: HomeIcon }] },
  {
    label: 'Vendas',
    items: [
      { label: 'Clientes', to: '/customers', icon: CustomersIcon },
      { label: 'Pedidos', to: '/orders', icon: OrdersIcon },
      { label: 'Ordens de serviço', to: '/service-orders', icon: TruckIcon },
    ],
  },
  {
    label: 'Oficina',
    items: [
      { label: 'Plano do dia', to: '/production', icon: PlanIcon },
      { label: 'Produtos', to: '/products', icon: ProductsIcon },
    ],
  },
  {
    label: 'Dinheiro',
    items: [
      { label: 'Despesas', to: '/expenses', icon: ExpensesIcon },
      { label: 'Financeiro', to: '/finance', icon: FinanceIcon },
    ],
  },
]

export const footerItems: NavItem[] = [
  { label: 'Backup', to: '/backup', icon: BackupIcon },
  { label: 'Ajuda', to: '/help', icon: HelpIcon },
]

/** O título da tela é o nome dela no menu. */
export const getPageTitle = (pathname: string) => {
  const path = pathname.replace(/\/$/, '') || '/'
  return [...menuGroups.flatMap((group) => group.items), ...footerItems].find((item) => item.to === path)?.label ?? 'Bella Design'
}

import { useLocation } from 'react-router-dom'

import { getPageTitle } from './navigation'

/** Topo da janela: só textos, com espaço à direita para os botões do Windows. */
export const Header = ({ summary }: { summary: string | null }) => {
  const { pathname } = useLocation()

  return (
    <header className="window-bar flex min-h-[72px] shrink-0 items-baseline gap-4 pb-2 pl-7 pr-40 pt-6">
      <h1 className="whitespace-nowrap text-2xl font-bold text-brand-900">{getPageTitle(pathname)}</h1>
      {summary && <p className="min-w-0 truncate text-sm text-brand-800">{summary}</p>}
    </header>
  )
}

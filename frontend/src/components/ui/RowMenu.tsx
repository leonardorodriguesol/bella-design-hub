import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { MoreIcon } from './icons'

export type RowMenuItem = {
  label: string
  icon?: ReactNode
  danger?: boolean
  disabled?: boolean
  onSelect: () => void
}

const GAP = 4

/** Menu "…" de uma linha. A posição é fixa na janela, para a rolagem da tabela não cortar as opções. */
export const RowMenu = ({ label = 'Mais opções', items }: { label?: string; items: RowMenuItem[] }) => {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open || !button.current || !menu.current) return
    const anchor = button.current.getBoundingClientRect()
    const height = menu.current.offsetHeight
    const fitsBelow = anchor.bottom + GAP + height <= window.innerHeight
    menu.current.style.top = `${fitsBelow ? anchor.bottom + GAP : Math.max(GAP, anchor.top - GAP - height)}px`
    menu.current.style.right = `${document.documentElement.clientWidth - anchor.right}px`
    menu.current.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const closeOutside = (event: MouseEvent) => {
      if (container.current?.contains(event.target as Node)) return
      close()
      // quem clicou em um campo ou em outro botão fica com o foco nele
      if (document.activeElement === document.body) button.current?.focus()
    }
    // no documento: um clique na borda do menu tira o foco das opções
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      close()
      button.current?.focus()
    }
    document.addEventListener('click', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', close)
    // o menu fixo não acompanha a linha
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('click', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [open])

  const closeAndFocus = () => {
    setOpen(false)
    button.current?.focus()
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!open) return
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const options = [...menu.current!.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')]
    if (!options.length) return
    const step = event.key === 'ArrowDown' ? 1 : -1
    const current = options.indexOf(document.activeElement as HTMLElement)
    options[(current + step + options.length) % options.length].focus()
  }

  return (
    <div ref={container} className="inline-block" onKeyDown={handleKeyDown}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-brand-800 transition hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        onClick={() => setOpen((state) => !state)}
      >
        <MoreIcon />
      </button>
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label={label}
          className="fixed z-30 min-w-44 rounded-xl border border-brand-200 bg-white p-1 text-left shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={item.disabled}
              className={`flex w-full items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium focus:outline-none disabled:opacity-60 ${
                item.danger ? 'text-red-700 hover:bg-red-50 focus:bg-red-50' : 'text-brand-900 hover:bg-brand-50 focus:bg-brand-50'
              }`}
              onClick={() => {
                closeAndFocus()
                item.onSelect()
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { RootLayout } from '../../src/components/layout/RootLayout'
import { Backup } from '../../src/pages/backup'
import { Help } from '../../src/pages/help'
import { fakeDesktop } from './fake-desktop'

describe('Ajuda', () => {
  it('leva cada link do manual a uma seção que existe', () => {
    render(<MemoryRouter><Help /></MemoryRouter>)

    const links = screen.getAllByRole('link')
    expect(links.length).toBeGreaterThan(5)
    for (const link of links) {
      const href = link.getAttribute('href') ?? ''
      expect(href).toMatch(/^#/)
      expect(document.getElementById(href.slice(1)), href).toBeInTheDocument()
    }
  })

  it('não mostra marcação que o leitor do manual não entende', () => {
    const { container } = render(<MemoryRouter><Help /></MemoryRouter>)

    for (const element of container.querySelectorAll('p, li, td, th, h2, h3, h4, blockquote')) {
      expect(element.textContent).not.toMatch(/\*\*|`|\]\(|^\s*(#|>|\||[-*] |\d+\. )|\s- \*\*/)
    }
  })
})

describe('menu lateral', () => {
  const openApp = () => {
    const children = [{ index: true, element: <p>Início</p> }, { path: 'backup', element: <Backup /> }, { path: 'help', element: <Help /> }]
    render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <RootLayout />, children }])} />)
  }

  it('abre a ajuda e o backup pelo rodapé', async () => {
    openApp()
    const footer = within(screen.getByRole('navigation', { name: 'Backup, ajuda e menu' }))

    await userEvent.click(footer.getByRole('link', { name: 'Ajuda' }))
    expect(screen.getByRole('heading', { name: 'Manual do Bella Design Hub' })).toBeInTheDocument()

    await userEvent.click(footer.getByRole('link', { name: 'Backup' }))
    expect(screen.getByRole('heading', { name: 'Cópia de segurança' })).toBeInTheDocument()
  })

  it('abre a ajuda com F1', async () => {
    openApp()

    await userEvent.keyboard('{F1}')

    expect(screen.getByRole('heading', { name: 'Manual do Bella Design Hub' })).toBeInTheDocument()
  })
})

describe('Backup', () => {
  afterEach(() => {
    delete window.desktop
  })

  it('pede ao programa para exportar e restaurar', async () => {
    const desktop = fakeDesktop()
    window.desktop = desktop
    render(<MemoryRouter><Backup /></MemoryRouter>)

    await userEvent.click(screen.getByRole('button', { name: 'Exportar backup' }))
    expect(desktop.exportBackup).toHaveBeenCalledOnce()
    expect(desktop.restoreBackup).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Restaurar backup' }))
    expect(desktop.restoreBackup).toHaveBeenCalledOnce()
  })

  it('avisa e desabilita os botões fora do programa', () => {
    render(<MemoryRouter><Backup /></MemoryRouter>)

    expect(screen.getByText('O backup só funciona no programa instalado.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Exportar backup' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Restaurar backup' })).toBeDisabled()
  })
})

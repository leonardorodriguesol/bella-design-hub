import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UpdateState } from '../../../shared/src/desktop'
import { Sidebar } from '../../src/components/layout/Sidebar'
import { fakeDesktop } from './fake-desktop'

const found: UpdateState = { version: '1.1.0', status: 'available', percent: 0, failed: false }
const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('Aviso de versão nova', () => {
  let desktop: ReturnType<typeof fakeDesktop>

  beforeEach(() => {
    desktop = fakeDesktop()
    window.desktop = desktop
  })

  afterEach(() => {
    delete window.desktop
  })

  const open = (collapsed = false) =>
    render(<MemoryRouter><Sidebar collapsed={collapsed} onToggle={vi.fn()} /></MemoryRouter>)
  const send = (update: UpdateState | null) => act(() => desktop.sendUpdate(update))

  it('não aparece sem versão nova nem fora do programa', () => {
    const { unmount } = open()
    send(null)
    expect(screen.queryByRole('region', { name: 'Atualização' })).not.toBeInTheDocument()
    unmount()

    delete window.desktop
    open()
    expect(screen.queryByRole('region', { name: 'Atualização' })).not.toBeInTheDocument()
  })

  it('avisa, baixa e instala, cada passo com um clique', async () => {
    open()
    send(found)
    expect(screen.getByText('Versão 1.1.0')).toBeInTheDocument()
    expect(desktop.downloadUpdate).not.toHaveBeenCalled()

    await userEvent.click(button('Atualizar'))
    expect(desktop.downloadUpdate).toHaveBeenCalledOnce()

    send({ ...found, status: 'downloading', percent: 42 })
    expect(screen.getByRole('progressbar', { name: 'Baixando a atualização' })).toHaveValue(42)
    expect(screen.queryByRole('button', { name: 'Atualizar' })).not.toBeInTheDocument()

    send({ ...found, status: 'ready', percent: 100 })
    expect(desktop.installUpdate).not.toHaveBeenCalled()
    await userEvent.click(button('Reiniciar e atualizar'))
    expect(desktop.installUpdate).toHaveBeenCalledOnce()
  })

  it('deixa tentar de novo quando o download falha', async () => {
    open()
    send({ ...found, failed: true })

    expect(screen.getByText('Não foi possível baixar. Confira a internet.')).toBeInTheDocument()
    await userEvent.click(button('Tentar de novo'))
    expect(desktop.downloadUpdate).toHaveBeenCalledOnce()
  })

  it('continua visível com o menu recolhido', async () => {
    open(true)
    send(found)
    await userEvent.click(button('Atualizar: versão 1.1.0'))
    expect(desktop.downloadUpdate).toHaveBeenCalledOnce()

    send({ ...found, status: 'downloading', percent: 42 })
    expect(button('Baixando a atualização: 42%')).toBeDisabled()
  })
})

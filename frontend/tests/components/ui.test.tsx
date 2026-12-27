import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RowMenu } from '../../src/components/ui/RowMenu'
import { SearchField } from '../../src/components/ui/SearchField'
import { StatusBadge } from '../../src/components/ui/StatusBadge'

describe('RowMenu', () => {
  const open = () => {
    const onSelect = vi.fn()
    render(
      <>
        <p>Fora</p>
        <RowMenu items={[{ label: 'Detalhes', onSelect }, { label: 'Excluir', danger: true, onSelect: vi.fn() }]} />
      </>,
    )
    return { onSelect, button: screen.getByRole('button', { name: 'Mais opções' }), user: userEvent.setup() }
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('abre com Enter, anda com as setas e fecha com Esc, devolvendo o foco', async () => {
    const { button, user } = open()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    button.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('menuitem', { name: 'Detalhes' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Excluir' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('fecha com clique fora, devolvendo o foco', async () => {
    const { button, user } = open()

    await user.click(button)
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.click(screen.getByText('Fora'))

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('Esc fecha mesmo depois de um clique na borda do menu', async () => {
    const { button, user } = open()

    await user.click(button)
    await user.click(screen.getByRole('menu'))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('escolher uma opção fecha o menu e age uma vez', async () => {
    const { button, onSelect, user } = open()

    await user.click(button)
    await user.click(screen.getByRole('menuitem', { name: 'Detalhes' }))

    expect(onSelect).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('na última linha, abre para cima e fica inteiro na janela', async () => {
    const { button, user } = open()
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(700, window.innerHeight - 40, 36, 36))
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(90)

    await user.click(button)

    const top = parseFloat(screen.getByRole('menu').style.top)
    expect(top).toBeGreaterThanOrEqual(0)
    expect(top + 90).toBeLessThanOrEqual(window.innerHeight - 40)
    // posição fixa: a rolagem da tabela não corta
    expect(screen.getByRole('menu')).toHaveClass('fixed')
  })
})

describe('StatusBadge', () => {
  it('cada status tem nome e aparência próprios', () => {
    render(
      <>
        {(['Pending', 'InProduction', 'Shipped', 'Delivered', 'Cancelled', 'Overdue'] as const).map((status) => (
          <StatusBadge key={status} status={status} />
        ))}
      </>,
    )

    const badges = ['Pendente', 'Produção', 'Enviado', 'Entregue', 'Cancelado', 'Atrasado'].map((name) => screen.getByText(name))
    expect(new Set(badges.map((badge) => badge.className)).size).toBe(6)
  })
})

describe('SearchField', () => {
  it('tem nome acessível e avisa o que foi digitado', async () => {
    const onChange = vi.fn()
    render(<SearchField label="Buscar por nome" value="" onChange={onChange} />)

    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar por nome' }), 'a')

    expect(onChange).toHaveBeenCalledWith('a')
  })
})

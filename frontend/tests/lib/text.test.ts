import { describe, expect, it } from 'vitest'

import { countLabel, matchesSearch } from '../../src/lib/text'

describe('matchesSearch', () => {
  it.each([
    ['joao', 'João Victor', true],
    ['JOÃO', 'joao victor', true],
    ['  ', 'qualquer', true],
    ['maria', 'João', false],
  ])('%s em %s: %s', (search, field, found) => {
    expect(matchesSearch(search, field)).toBe(found)
  })

  it('procura em qualquer campo e aceita campo sem valor', () => {
    expect(matchesSearch('ped-1', undefined, null, 'PED-1')).toBe(true)
    expect(matchesSearch('x', undefined, null)).toBe(false)
  })
})

it('countLabel usa o singular só para um', () => {
  expect([0, 1, 2].map((count) => countLabel(count, 'pedido', 'pedidos'))).toEqual(['0 pedidos', '1 pedido', '2 pedidos'])
})

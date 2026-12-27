import { describe, expect, it } from 'vitest'
import { withoutNulls } from './json.ts'

describe('withoutNulls', () => {
  it('omite os campos nulos, também em objetos e listas internos', () => {
    const input = { id: '1', notes: null, customer: { email: null, name: 'Ana' }, items: [{ productId: null, quantity: 1 }] }

    expect(JSON.parse(JSON.stringify(withoutNulls(input)))).toStrictEqual({
      id: '1',
      customer: { name: 'Ana' },
      items: [{ quantity: 1 }],
    })
  })

  it('mantém zero, falso, texto vazio e lista vazia', () => {
    const input = { total: 0, isActive: false, notes: '', parts: [] }

    expect(withoutNulls(input)).toEqual(input)
  })
})

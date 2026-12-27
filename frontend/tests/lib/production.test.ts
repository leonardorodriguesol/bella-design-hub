import { describe, expect, it } from 'vitest'

import { countParts, sumParts } from '../../src/lib/production'

const plan = (...parts: [string, string | null, number][]) => ({
  parts: parts.map(([name, measurements, quantity]) => ({ name, measurements, quantity })),
})

describe('sumParts', () => {
  it('soma por nome e medidas, sem diferenciar espaços nas pontas nem medida vazia', () => {
    const parts = sumParts([
      plan(['Porta', '50 cm', 2], ['Lateral', null, 1]),
      plan(['Porta', ' 50 cm ', 3], ['Porta', '100 cm', 1], ['Lateral', '', 4]),
    ])

    expect(parts.map(({ name, measurements, quantity }) => [name, measurements, quantity])).toEqual([
      ['Lateral', '', 5],
      ['Porta', '50 cm', 5],
      ['Porta', '100 cm', 1],
    ])
    expect(countParts(parts)).toBe(11)
  })

  it('dia sem peças dá zero', () => {
    expect(sumParts([plan()])).toEqual([])
    expect(countParts([])).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import { fromCents, toCents } from './money.ts'

describe('money', () => {
  it.each([
    [0, 0],
    [0.1, 10],
    [0.29, 29],
    [1.15, 115],
    [1234.56, 123456],
    [1470, 147000],
    [999999999, 99999999900],
  ])('converte %s reais em %s centavos e volta', (reais, cents) => {
    expect(toCents(reais)).toBe(cents)
    expect(fromCents(cents)).toBe(reais)
  })
})

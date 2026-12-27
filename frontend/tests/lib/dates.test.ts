import { afterEach, describe, expect, it, vi } from 'vitest'

import { addDays, addMonths, formatCalendarDate, parseCalendarDate, todayLocal } from '../../src/lib/dates'

vi.stubEnv('TZ', 'America/Sao_Paulo')

describe('datas de calendário (America/Sao_Paulo)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('roda no fuso de Brasília', () => {
    expect(new Date('2026-02-01T00:00:00.000Z').getDate()).toBe(31)
  })

  it.each(['2026-02-01', '2026-02-01T00:00:00.000Z', '2026-02-28', '2026-02-28T23:59:59.999Z'])(
    'lê %s como data local, pelos 10 primeiros caracteres',
    (value) => {
      const date = parseCalendarDate(value)!

      expect([date.getFullYear(), date.getMonth() + 1, date.getDate()]).toEqual([2026, 2, Number(value.slice(8, 10))])
    },
  )

  it.each([
    ['2026-02-01', '01/02/2026'],
    ['2026-02-01T00:00:00.000Z', '01/02/2026'],
    ['2026-12-31', '31/12/2026'],
  ])('formata %s como %s', (value, expected) => {
    expect(formatCalendarDate(value)).toBe(expected)
  })

  it.each([
    ['2026-02-10T22:00:00-03:00', '2026-02-10'],
    ['2026-02-10T23:59:59-03:00', '2026-02-10'],
    ['2026-02-11T00:00:00-03:00', '2026-02-11'],
    ['2026-12-31T22:00:00-03:00', '2026-12-31'],
  ])('em %s, hoje é %s', (now, expected) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(now))

    expect(todayLocal()).toBe(expected)
  })
})

describe('addDays', () => {
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2028-02-28', 1, '2028-02-29'],
  ])('%s %i dia(s): %s', (value, days, expected) => {
    expect(addDays(value, days)).toBe(expected)
  })
})

describe('addMonths', () => {
  it.each([
    ['2026-12', 1, '2027-01'],
    ['2027-01', -1, '2026-12'],
    ['2026-01', 1, '2026-02'],
    ['2026-03', -1, '2026-02'],
    ['2026-02', 24, '2028-02'],
  ])('%s %i mês(es): %s', (value, months, expected) => {
    expect(addMonths(value, months)).toBe(expected)
  })
})

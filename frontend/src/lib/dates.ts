/**
 * Datas de calendário (entrega, despesa, execução) não têm hora nem fuso.
 * `new Date('2026-02-01')` é meia-noite em UTC, que no Brasil ainda é o dia anterior.
 */
export const parseCalendarDate = (value?: string | null) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '')
  if (!match) return null
  const [, year, month, day] = match.map(Number)
  return new Date(year, month - 1, day)
}

export const formatCalendarDate = (value?: string | null) =>
  parseCalendarDate(value)?.toLocaleDateString('pt-BR') ?? '—'

/** `YYYY-MM-DD` no fuso do computador. */
export const toCalendarDate = (date: Date) => {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${String(date.getFullYear()).padStart(4, '0')}-${month}-${day}`
}

export const todayLocal = () => toCalendarDate(new Date())

/** Soma dias a uma data `YYYY-MM-DD`; negativo volta. */
export const addDays = (value: string, days: number) => {
  const date = parseCalendarDate(value)
  if (!date) return value
  date.setDate(date.getDate() + days)
  return toCalendarDate(date)
}

/** Primeiro e último dia do mês `YYYY-MM`. */
export const getMonthRange = (value: string) => {
  const [year, month] = value.split('-').map(Number)
  const start = new Date(2000, 0, 1)
  // setFullYear não soma 1900 aos anos parciais que o campo emite durante a digitação
  start.setFullYear(year, month - 1, 1)
  const end = new Date(start)
  end.setMonth(month, 0)
  return { start, end }
}

/** Anda meses a partir de `YYYY-MM`. `getMonthRange` devolve datas novas, então alterar `start` é seguro. */
export const addMonths = (value: string, amount: number) => {
  const { start } = getMonthRange(value)
  start.setMonth(start.getMonth() + amount)
  return toCalendarDate(start).slice(0, 7)
}

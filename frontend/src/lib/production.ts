import type { ProductionSchedule } from '../types/product'

export interface PartTotal {
  key: string
  name: string
  measurements: string
  quantity: number
}

/** Soma as peças do dia: nome e medidas iguais viram uma linha só. */
export const sumParts = (schedules: Pick<ProductionSchedule, 'parts'>[]): PartTotal[] => {
  const summary = new Map<string, PartTotal>()
  for (const part of schedules.flatMap((schedule) => schedule.parts)) {
    const measurements = part.measurements?.trim() ?? ''
    const key = JSON.stringify([part.name, measurements])
    const item = summary.get(key)
    if (item) item.quantity += part.quantity
    else summary.set(key, { key, name: part.name, measurements, quantity: part.quantity })
  }
  return [...summary.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.measurements.localeCompare(b.measurements, 'pt-BR', { numeric: true }),
  )
}

export const countParts = (parts: PartTotal[]) => parts.reduce((sum, part) => sum + part.quantity, 0)

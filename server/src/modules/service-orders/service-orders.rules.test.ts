import { describe, expect, it } from 'vitest'
import { BusinessError } from '../../lib/errors.ts'
import { buildServiceOrderItems } from './service-orders.rules.ts'

const orderLines = [
  { id: 'a', description: 'Armário', quantity: 2, unitPriceCents: 100000 },
  { id: 'b', description: 'Montagem', quantity: 1, unitPriceCents: 20050 },
]
const extra = { description: 'Instalação', quantity: 1, unitPriceCents: 15000 }
const copied = orderLines.map(({ id, ...line }) => ({ ...line, orderItemId: id, isExtra: false }))
const asExtra = { ...extra, orderItemId: null, isExtra: true }

describe('montagem dos itens da OS', () => {
  it('sem itens enviados, copia todos os do pedido', () => {
    expect(buildServiceOrderItems(orderLines, [])).toEqual(copied)
  })

  it('só com avulsos, copia o pedido e põe os avulsos depois', () => {
    expect(buildServiceOrderItems(orderLines, [{ ...extra, orderItemId: null }])).toEqual([...copied, asExtra])
  })

  it('com vinculado, entram só os vinculados com os valores enviados, antes dos avulsos', () => {
    const linked = { orderItemId: 'b', description: 'Parcial', quantity: 3, unitPriceCents: 7525 }

    expect(buildServiceOrderItems(orderLines, [extra, linked])).toEqual([{ ...linked, isExtra: false }, asExtra])
  })

  it('cria um item para cada vínculo repetido', () => {
    const linked = { orderItemId: 'a', description: 'Armário', quantity: 1, unitPriceCents: 100000 }

    expect(buildServiceOrderItems(orderLines, [linked, linked])).toHaveLength(2)
  })

  it('apara os espaços da descrição enviada', () => {
    const linked = { ...extra, orderItemId: 'a', description: '  Porta  ' }

    const items = buildServiceOrderItems(orderLines, [linked, { ...extra, description: ' Frete ' }])

    expect(items.map(({ description }) => description)).toEqual(['Porta', 'Frete'])
  })

  it('recusa vínculo que não é do pedido', () => {
    expect(() => buildServiceOrderItems(orderLines, [{ ...extra, orderItemId: 'c' }])).toThrow(BusinessError)
  })
})

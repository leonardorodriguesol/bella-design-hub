/** `1 pedido`, `15 pedidos`. */
export const countLabel = (count: number, singular: string, plural: string) =>
  `${count.toLocaleString('pt-BR')} ${count === 1 ? singular : plural}`

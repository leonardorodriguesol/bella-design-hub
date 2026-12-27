/** `1 pedido`, `15 pedidos`. */
export const countLabel = (count: number, singular: string, plural: string) =>
  `${count.toLocaleString('pt-BR')} ${count === 1 ? singular : plural}`

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Busca parte do texto em qualquer um dos campos, sem diferenciar maiúsculas nem acentos. */
export const matchesSearch = (search: string, ...fields: (string | null | undefined)[]) => {
  const term = normalize(search.trim())
  return !term || fields.some((field) => field && normalize(field).includes(term))
}

/** O banco guarda centavos inteiros; a API usa reais. */
export function toCents(reais: number) {
  return Math.round(reais * 100)
}

export function fromCents(cents: number) {
  return cents / 100
}

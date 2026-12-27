import { createContext, useContext, useEffect } from 'react'

export const PageSummaryContext = createContext<((summary: string | null) => void) | null>(null)

/** Mostra um resumo ao lado do título. Passe `null` na carga ou em falha. Sem o layout em volta, não faz nada. */
export const usePageSummary = (summary: string | null) => {
  const setSummary = useContext(PageSummaryContext)

  useEffect(() => {
    setSummary?.(summary)
    return () => setSummary?.(null)
  }, [setSummary, summary])
}

import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * Lê um atalho do endereço (`?new=1`, `?order=<id>`) ao abrir a tela e o tira de lá,
 * para fechar, voltar ou recarregar não repetir a ação.
 */
export const useAddressShortcut = (name: string) => {
  const [params, setParams] = useSearchParams()
  const [value] = useState(() => params.get(name))

  useEffect(() => {
    if (!params.has(name)) return
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete(name)
        return next
      },
      { replace: true },
    )
  }, [name, params, setParams])

  return value
}

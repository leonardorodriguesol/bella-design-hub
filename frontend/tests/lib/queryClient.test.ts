import { onlineManager } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'vitest'

import { queryClient } from '../../src/lib/queryClient'

describe('queryClient sem internet', () => {
  afterEach(() => {
    onlineManager.setOnline(true)
    queryClient.clear()
  })

  it('consulta e grava mesmo com o computador sem rede', async () => {
    onlineManager.setOnline(false)

    const query = queryClient.fetchQuery({ queryKey: ['teste'], queryFn: async () => 'consultado' })
    const mutation = queryClient.getMutationCache().build(queryClient, { mutationFn: async () => 'gravado' })

    await expect(query).resolves.toBe('consultado')
    await expect(mutation.execute(undefined)).resolves.toBe('gravado')
  })
})

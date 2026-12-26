import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  // `npm run test:contract`: os testes dos módulos contra a API de referência
  if (mode === 'contract') process.env.CONTRACT_BASE_URL ||= 'http://127.0.0.1:8080'

  return {
    test: {
      include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    },
  }
})

---
paths:
  - "frontend/**"
---
# Frontend
- Fluxo dos dados: `types/` → `api/` (axios) → `hooks/` (React Query) → `pages/` e `components/`. Tela não chama `httpClient` direto.
- Leitura em `useXs.ts`; escrita em `useXMutations.ts`, invalidando a `queryKey` no `onSuccess`.
- A API devolve enums como número; a conversão fica em `api/`.
- Formulários: React Hook Form com Zod (`zodResolver`).
- Erros para o usuário: `getHttpErrorMessage` de `lib/httpClient.ts`.
- Sem `any`. Estilo com Tailwind, seguindo a tela vizinha.
- Testes em `frontend/tests/`, com Vitest, Testing Library e MSW.
- As páginas são longas (até ~970 linhas): busque o trecho antes de ler o arquivo inteiro.

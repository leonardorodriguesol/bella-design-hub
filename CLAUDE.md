# Bella Design Hub

Sistema de uma marcenaria: clientes, pedidos, ordens de serviço, produção, despesas e financeiro.

- `backend/`: API .NET 8, EF Core e PostgreSQL
- `frontend/`: React 19, Vite, TypeScript, React Query e Tailwind
- `infra/`: Docker Compose e seed SQL

## Como trabalhar
- Responda em português do Brasil. Interface e mensagens de erro também; nomes no código em inglês.
- Mudança no projeto: `planejar` grava o plano em `local/tarefas/`; `executar` implementa. Pedido pequeno vai direto no `executar`.
- Não faça commit nem push, a menos que o usuário peça.
- Faça só o que foi pedido. Problema fora do escopo: avise, não corrija.
- Dependência nova só com aprovação.

## Verificar
`node scripts/verificar.mjs` confere só o que mudou; `--tudo` confere o projeto inteiro.
Use o script em vez de rodar lint, compilação e testes à mão.
"NÃO VERIFICADO" não é "passou": informe ao usuário.

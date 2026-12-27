# Bella Design Hub

Sistema de uma marcenaria: clientes, pedidos, ordens de serviço, produção, despesas e financeiro.

Programa instalável para Windows, com os dados no próprio computador.

- `frontend/`: telas em React 19, Vite, TypeScript, React Query e Tailwind
- `server/`: API em TypeScript com Hono, Drizzle e SQLite; migrações, seed e backup
- `shared/`: schemas Zod do servidor e tipos usados também pelas telas
- `desktop/`: janela em Electron, backup e instalador
- `docs/`: manual de uso (é a tela Ajuda do programa) e guia de desenvolvimento. Mudou uma tela, atualize `docs/manual.md`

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

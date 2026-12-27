---
paths:
  - "server/**"
  - "shared/**"
---
# Servidor e shared
- `server/src/modules/<modulo>/`: `<modulo>.routes.ts`, `<modulo>.service.ts`, `<modulo>.rules.ts` (só quando há regra) e testes. `server/src/db/`: conexão, tabelas e migrações. `shared/`: schemas Zod e tipos.
- O service usa Drizzle direto, sem interface de repositório. O `rules.ts` não conhece banco nem HTTP.
- `server/` não importa Electron. Um módulo usa outro pelo service, sem mexer nas tabelas dele.
- Dinheiro em centavos inteiros no banco e em reais decimais no JSON, com até 2 casas. Total do pedido calculado no servidor.
- Servidor só em 127.0.0.1. Nenhuma opção para escutar fora disso enquanto não houver login e HTTPS.
- Transações do `better-sqlite3` são síncronas: sem `await` dentro delas.
- Migração nova por `npm run db:generate`. Nunca edite migração que já existe.

## Contrato HTTP
- 200 em GET, PUT e PATCH; 201 em POST; 204 em DELETE, sem corpo.
- JSON camelCase, enums como número, ids UUID, campos nulos omitidos.
- Datas de calendário em `YYYY-MM-DD`; instantes em ISO UTC.
- 404 `{ "message": "<Recurso> não encontrado." }`, também para id que não é UUID. 400 de regra e 409: `{ "message" }`.
- 400 de validação: `{ "title": "Dados inválidos.", "status": 400, "errors": { "items.0.quantity": ["..."] } }`.
- Corpo acima de 1 MB: 413 `{ "message" }`.
- JSON malformado: 400 `{ "message": "Corpo da requisição inválido." }`. Erro inesperado: 500 `{ "message": "Ocorreu um erro interno." }`, detalhe só no log.
- Mensagens em português. Mudar rota, campo ou enum afeta o frontend.

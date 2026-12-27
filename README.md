# Bella Design Hub

Sistema da marcenaria Bella Design para operação comercial, ordens de serviço, produção e financeiro em uma única interface. É um programa instalável para Windows: funciona sem internet e guarda os dados no próprio computador.

## Funcionalidades da aplicação

- **Home da operação** com branding Bella Design e visão geral da proposta do sistema.
- **Clientes**: CRUD completo, busca por nome e uso integrado em pedidos e ordens de serviço.
- **Pedidos**:
  - CRUD completo com itens e cálculo automático de total.
  - Filtros por cliente e status.
  - Status operacionais (`Pending`, `InProduction`, `Shipped`, `Delivered`, `Cancelled`) e leitura de atraso na interface (`Atrasado`).
  - Painel lateral com detalhes, timeline visual do andamento e composição de itens.
- **Ordens de serviço**:
  - Geração a partir de um pedido existente.
  - Inclusão de itens adicionais de serviço.
  - CRUD completo.
  - Visualização detalhada e impressão em 2 vias (com dados do cliente, itens e assinatura).
- **Despesas**:
  - CRUD completo.
  - Filtros por mês e categoria (`Materials`, `Labor`, `Logistics`, `Utilities`, `Other`).
  - Totalização do período filtrado.
- **Produção**:
  - Catálogo de produtos com preço padrão, ativação e lista de peças.
  - Planejamento diário por data e quantidade.
  - Cálculo automático de peças/insumos por item planejado.
  - Consolidação de peças do dia e impressão do plano diário.
- **Financeiro**:
  - Visão mensal de caixa.
  - Faturamento calculado pelos pedidos entregues no mês.
  - Resultado (receita - despesas) e resumo por período.
- **Backup**: cópia automática diária, exportação e restauração pelo menu Arquivo.

## Arquitetura

| Pasta | Stack | Responsabilidade |
|-------|-------|------------------|
| `frontend/` | React 19, Vite, TypeScript, React Query e Tailwind CSS | Telas e formulários, validados com React Hook Form e Zod. |
| `server/` | Hono, Drizzle e SQLite (`better-sqlite3`) | API REST, regras de negócio, migrações e backup. |
| `shared/` | Zod | Schemas do servidor e tipos usados também pelas telas. |
| `desktop/` | Electron, esbuild e electron-builder | Janela, menu e instalador. |

O programa abre o servidor em uma porta livre de `127.0.0.1`, e a janela fala com ele por HTTP. Cada pasta tem as próprias dependências.

> **Uso em rede:** o servidor só atende o próprio computador, porque o sistema não tem login. Antes de abrir o acesso para outros computadores, é obrigatório ter login e HTTPS.

## Servidor

- **Módulos**: `server/src/modules/<modulo>/`, com rotas, serviço, regras e testes.
- **Endpoints REST**:
  - `api/customers`: CRUD de clientes.
  - `api/orders`: CRUD de pedidos + filtros (`customerId`, `status`, `createdFrom`, `createdTo`).
  - `api/serviceOrders`: CRUD de ordens de serviço + filtros (`customerId`, `orderId`, `status`, `scheduledFrom`, `scheduledTo`) + `PATCH /{id}/status`.
  - `api/expenses`: CRUD de despesas + filtros (`startDate`, `endDate`, `category`).
  - `api/products`: CRUD de produtos e peças.
  - `api/productionSchedules`: criação, consulta e exclusão do planejamento + filtros (`scheduledDate`, `startDate`, `endDate`, `status`) + `PATCH /{id}/status`.
- **Health check** em `/health`.
- **Migrações** aplicadas ao iniciar. Para criar uma: altere `server/src/db/schema.ts` e rode `npm run db:generate` em `server/`. Nunca edite uma migração que já existe.

## Frontend

- **Stack**: React 19, React Router, React Query, React Hook Form + Zod, Axios e Tailwind CSS.
- **Rotas**:
  - `/` home
  - `/finance` financeiro
  - `/customers` clientes
  - `/orders` pedidos
  - `/service-orders` ordens de serviço
  - `/expenses` despesas
  - `/production` produção
- **UX da operação**:
  - Modais de criação/edição.
  - Feedback de sucesso/erro por ação.
  - Tabelas com filtros e estados de carregamento/erro.
  - Impressão dedicada para OS e plano de produção.

## Como rodar em desenvolvimento

Pré-requisitos: Windows e Node.js 24 com npm.

Instale as dependências de cada pasta:

```bash
npm ci --prefix shared
npm ci --prefix server
npm ci --prefix frontend
npm ci --prefix desktop
```

Para trabalhar nas telas e na API, use dois terminais:

```bash
npm run dev --prefix server
npm run dev --prefix frontend
```

Abra `http://localhost:5173`. O Vite encaminha `/api` para o servidor, em `http://127.0.0.1:3001`. O banco de desenvolvimento fica em `server/data/dev.db`.

Para preencher o banco com dados fictícios:

```bash
npm run seed --prefix server
```

Se o banco já tiver dados, o comando não grava nada. `npm run seed --prefix server -- --limpar` apaga o que existe e grava de novo.

Para abrir na janela do programa:

```bash
npm start --prefix desktop
```

Os dados dessa janela ficam em `%APPDATA%\Bella Design Hub (desenvolvimento)`, separados dos do programa instalado.

## Verificação

```bash
node scripts/verificar.mjs         # só o que mudou
node scripts/verificar.mjs --tudo  # tudo, incluindo o instalador
```

O script roda tipos, lint e testes. `NÃO VERIFICADO` quer dizer que aquele item não foi conferido.

## Instalador

```bash
npm run package --prefix desktop
```

O arquivo sai em `desktop/release/Bella-Design-Hub-Setup-<versão>.exe`. Feche o VS Code antes: ele pode prender arquivos de um pacote anterior e causar o erro `EBUSY`. A versão é a de `desktop/package.json`; aumente-a a cada entrega.

- A instalação é só para o usuário atual do Windows e não pede administrador.
- O instalador não tem assinatura digital, então o Windows pode mostrar um aviso do SmartScreen. Clique em **Mais informações** e em **Executar assim mesmo**.
- Para atualizar, feche o programa e execute o instalador novo. Os dados são mantidos ao atualizar e ao desinstalar.

## Dados e backup

Tudo fica em `%APPDATA%\Bella Design Hub`:

| Caminho | Conteúdo |
|---------|----------|
| `bella-design-hub.db` | Banco de dados |
| `bella-design-hub.log` | Registro de erros |
| `backups/bella-AAAA-MM-DD.db` | Cópia automática, uma por dia (ficam as 7 mais novas) |
| `backups/antes-de-atualizar-*.db` | Cópia feita antes de atualizar o banco (ficam as 3 mais novas) |
| `backups/antes-de-restaurar-*.db` | Dados que estavam em uso antes de uma restauração (ficam as 3 mais novas) |

No menu **Arquivo**:

- **Exportar backup...** grava uma cópia onde você escolher.
- **Restaurar backup...** troca os dados atuais pelos do backup e reinicia o programa.

As cópias automáticas ficam no mesmo disco e não protegem contra defeito ou roubo do computador. Exporte um backup de vez em quando para um pendrive ou para a nuvem. O arquivo tem dados de clientes e não é protegido por senha.

## CI

Workflows no GitHub Actions:

- `server-ci.yml`: tipos, lint e testes do servidor; no Windows, gera o pacote e testa a abertura.
- `frontend-ci.yml`: lint, build e testes das telas.

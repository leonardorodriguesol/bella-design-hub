# Desenvolvimento

Como o Bella Design Hub é feito, como rodar, conferir e gerar o instalador. Para usar o sistema, veja o [manual](manual.md).

## Arquitetura

| Pasta | Stack | Responsabilidade |
|-------|-------|------------------|
| `frontend/` | React 19, Vite, TypeScript, React Query e Tailwind CSS | Telas e formulários, validados com React Hook Form e Zod. |
| `server/` | Hono, Drizzle e SQLite (`better-sqlite3`) | API REST, regras de negócio, migrações e backup. |
| `shared/` | Zod | Schemas do servidor e tipos usados também pelas telas. |
| `desktop/` | Electron, esbuild e electron-builder | Janela, backup e instalador. |

O programa abre o servidor em uma porta livre de `127.0.0.1`, e a janela fala com ele por HTTP. Só o backup usa uma ponte com o Electron (`window.desktop`, em `desktop/src/preload.ts`). Cada pasta tem as próprias dependências.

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
  - `/backup` exportar e restaurar
  - `/help` manual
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

O arquivo sai em `desktop/release/Bella-Design-Hub-Setup-<versão>.exe`. Feche o VS Code antes: ele pode prender arquivos de um pacote anterior e causar o erro `EBUSY`. Para entregar uma versão, use a [pipeline](#pipeline-e-versões).

Para testar o código atual como programa instalado, sem mudar a versão e com o VS Code aberto:

```bash
npm run install:local --prefix desktop
```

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

A pasta `backups/` fica no mesmo disco. Exportar, restaurar e trocar de computador estão no [manual](manual.md#cópia-de-segurança).

## Manual

O texto fica em [`docs/manual.md`](manual.md) e é o mesmo da tela **Ajuda**, que lê o arquivo no build. Mudou uma tela, atualize o manual.

`frontend/src/lib/manual.ts` entende títulos, parágrafos, listas de um nível, tabelas, citações, negrito, `código` e links para seções. Os testes falham se houver outro formato ou link quebrado.

## Pipeline e versões

Tudo roda em um workflow só do GitHub Actions: `.github/workflows/pipeline.yml`.

```mermaid
flowchart LR
  push["Push em uma branch"] --> checks
  tag["Tag v1.0.0"] --> checks
  subgraph checks["Build e testes"]
    telas["Telas"]
    servidor["Servidor"]
    desktop["Desktop"]
  end
  checks -- "só com tag" --> instalador["Instalador<br>gera, instala e testa a abertura"]
  instalador --> release["Release<br>recebe o .exe"]
```

| O que você faz | O que roda | Resultado |
|----------------|------------|-----------|
| Push em qualquer branch | Tipos, lint, testes e build | Certo ou erro no commit e no PR |
| Cria uma tag `v...` | O mesmo e, se passar, o instalador | `.exe` na página de Releases |

Para testar o programa antes de publicar, use o build local: `npm run install:local --prefix desktop`.

### Publicar uma versão

1. Confira se a última execução da branch passou, na aba **Actions**.
2. Abra [Releases](https://github.com/leonardorodriguesol/bella-design-hub/releases) e clique em **Draft a new release**.
3. Em **Choose a tag**, digite a versão nova, como `v1.0.0`, e escolha **Create new tag**.
4. Em **Target**, escolha a branch. Para uma versão de uso, a `main`.
5. Escreva o que mudou, ou clique em **Generate release notes**.
6. Se for versão de teste, marque **Set as a pre-release**.
7. Clique em **Publish release** e espere a pipeline terminar. O instalador aparece em **Assets**.

O número da tag vira a versão do programa. Não é preciso mudar `desktop/package.json`: o número de lá só vale para o build local.

| Mudou o quê | Exemplo |
|-------------|---------|
| Só correção | `v1.0.0` → `v1.0.1` |
| Novidade | `v1.0.1` → `v1.1.0` |
| Mudança grande | `v1.1.0` → `v2.0.0` |
| Versão de teste, marcada como pré-lançamento | `v1.1.0-beta.1` |

Uma tag enviada por `git push` também funciona: a pipeline cria a Release.

### Se a publicação falhar

A Release criada na tela fica visível, mas sem o instalador.

- **Falha passageira**, como queda de rede: na execução, clique em **Re-run failed jobs**. Depois de 7 dias, use **Re-run all jobs**.
- **Erro no código:** corrija, apague a Release e a tag, e publique de novo. Se alguém já baixou essa versão, use um número novo.
- **Erro 403 ao publicar:** em **Settings > Actions > General > Workflow permissions**, libere a escrita.

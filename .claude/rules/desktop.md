---
paths:
  - "desktop/**"
---
# Desktop
- `desktop/` cuida da janela, do instalador e do backup. Regra de negócio fica no `server/`, que não importa Electron.
- A janela fala com o servidor só por HTTP, em 127.0.0.1. Exceção: exportar e restaurar backup, por `window.desktop` (`src/preload.ts`).
- O `better-sqlite3` é externo no esbuild e fica fora do asar. Cada pasta tem a sua cópia; não use npm workspaces.
- Migrações vão em `extraResources`, a partir de `server/drizzle`.
- Gerar o pacote: `npm run package`. Conferir: `"release/win-unpacked/Bella Design Hub.exe" --smoke-test` (código 0; erro em `bella-design-hub-smoke-test.log` na pasta temporária).
- Mensagens e textos da interface em português.

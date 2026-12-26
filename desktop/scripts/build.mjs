// Junta a janela e o servidor em um arquivo só, em desktop/dist/.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

await build({
  absWorkingDir: desktop,
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  // o driver nativo vem da cópia instalada em desktop/node_modules
  external: ['electron', 'better-sqlite3'],
  logLevel: 'warning',
})

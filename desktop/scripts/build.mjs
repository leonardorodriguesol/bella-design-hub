// Gera o React em frontend/dist/ e, em desktop/dist/, junta a janela e o servidor em um arquivo só, mais o preload da tela.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const frontend = path.join(desktop, '..', 'frontend')

// o programa fala com o próprio servidor: um endereço de .env.local não pode ir no pacote
const vite = spawnSync(process.execPath, [path.join(frontend, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], {
  cwd: frontend,
  env: { ...process.env, VITE_API_BASE_URL: '' },
  stdio: 'inherit',
})
if (vite.status !== 0) process.exit(1)

await build({
  absWorkingDir: desktop,
  entryPoints: ['src/main.ts', 'src/preload.ts'],
  outdir: 'dist',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  // o driver nativo vem da cópia instalada em desktop/node_modules
  external: ['electron', 'better-sqlite3'],
  logLevel: 'warning',
})

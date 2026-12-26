#!/usr/bin/env node
// Confere o que mudou no projeto e mostra só os erros.
// uso: node scripts/verificar.mjs [--tudo]
// saída: 0 = passou | 1 = falhou | 2 = passou, mas há algo NÃO VERIFICADO
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// com a letra da unidade minúscula (c:\), o Vitest não encontra os testes no Windows
const root = fs.realpathSync.native(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const frontend = path.join(root, 'frontend')
const everything = process.argv.includes('--tudo')
const unknown = process.argv.slice(2).filter((arg) => arg !== '--tudo')
if (unknown.length) {
  console.error(`Opção desconhecida: ${unknown.join(' ')}. Uso: node scripts/verificar.mjs [--tudo]`)
  process.exit(1)
}

const MAX_LINES = 60
const TIMEOUT = 5 * 60_000

function changedFiles() {
  const git = spawnSync('git', ['status', '--porcelain', '-z', '-uall', '--no-renames'], { cwd: root, encoding: 'utf8' })
  if (git.status !== 0) throw new Error(`git status falhou: ${git.stderr || git.error?.message}`)
  return git.stdout.split('\0').filter(Boolean).map((entry) => entry.slice(3))
}

function run(name, command, args, cwd, timeout = TIMEOUT) {
  return new Promise((resolve) => {
    const start = Date.now()
    let output = ''
    const child = spawn(command, args, { cwd, timeout, windowsHide: true, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: undefined } })
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    const finish = (ok, extra = '') => resolve({ name, status: ok ? 'PASSOU' : 'FALHOU', output: output + extra, seconds: (Date.now() - start) / 1000 })
    child.on('error', (error) => finish(false, error.message))
    child.on('close', (code, signal) => finish(code === 0, signal ? `\nInterrompido (${signal}); limite de ${timeout / 60_000} min.` : ''))
  })
}

const notVerified = (name, reason) => ({ name, status: 'NÃO VERIFICADO', reason })
const bin = (...parts) => path.join(frontend, 'node_modules', ...parts)

// caminho de um arquivo dentro do node_modules de uma pasta
const dependency = (folder, ...parts) => path.join(root, folder, 'node_modules', ...parts)
const tsc = (folder) => run(`${folder}: tipos`, process.execPath, [dependency(folder, 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json'], path.join(root, folder))
const eslint = (folder) => run(`${folder}: lint`, process.execPath, [dependency(folder, 'eslint', 'bin', 'eslint.js'), '.'], path.join(root, folder))

// o código de uma pasta importa o das anteriores e precisa das dependências delas
function missingDependencies(name, folders) {
  const missing = folders.filter((folder) => !fs.existsSync(dependency(folder)))
  if (!missing.length) return null
  return notVerified(name, `dependências não instaladas; rode "npm ci" em ${missing.map((folder) => `${folder}/`).join(', ')}`)
}

async function checkFrontend(files) {
  if (!fs.existsSync(bin('vitest'))) return [notVerified('frontend', 'dependências não instaladas; rode "npm ci" em frontend/')]
  // os tipos das respostas vêm de shared/
  const missing = missingDependencies('frontend', ['shared'])
  if (missing) return [missing]

  const relative = files.map((file) => file.slice('frontend/'.length))
  const code = relative.filter((file) => /\.(ts|tsx)$/.test(file) && fs.existsSync(path.join(frontend, file)))
  // configuração, dependência ou arquivo apagado pode afetar qualquer teste
  const full = everything || relative.some((file) => !/^(src|tests)\//.test(file) || !fs.existsSync(path.join(frontend, file)))

  const jobs = [run('frontend: tipos', process.execPath, [bin('typescript', 'bin', 'tsc'), '-b'], frontend)]
  if (full || code.length) {
    jobs.push(run('frontend: lint', process.execPath, [bin('eslint', 'bin', 'eslint.js'), ...(full ? ['.'] : code)], frontend))
    const args = full ? ['run'] : ['related', '--run', '--passWithNoTests', ...code]
    jobs.push(run('frontend: testes', process.execPath, [bin('vitest', 'vitest.mjs'), ...args], frontend)
      .then((result) => (/No test files found/i.test(result.output) ? notVerified(result.name, 'nenhum teste cobre os arquivos alterados') : result)))
  }
  const results = await Promise.all(jobs)
  if (everything) results.push(await run('frontend: build', process.execPath, [bin('vite', 'bin', 'vite.js'), 'build'], frontend))
  return results
}

async function checkShared() {
  return [missingDependencies('shared', ['shared']) ?? (await tsc('shared'))]
}

async function checkServer() {
  const missing = missingDependencies('server', ['shared', 'server'])
  if (missing) return [missing]
  return Promise.all([
    tsc('server'),
    eslint('server'),
    run('server: testes', process.execPath, [dependency('server', 'vitest', 'vitest.mjs'), 'run'], path.join(root, 'server')),
  ])
}

async function checkDesktop(changed) {
  const missing = missingDependencies('desktop', ['shared', 'server', 'desktop'])
  if (missing) return [missing]
  // mudança só no servidor ou no shared confere apenas os tipos
  const jobs = [tsc('desktop')]
  if (everything || changed) jobs.push(eslint('desktop'))
  return Promise.all(jobs)
}

async function packageDesktop() {
  const desktop = path.join(root, 'desktop')
  const build = await run('desktop: build', process.execPath, ['scripts/build.mjs'], desktop)
  if (build.status !== 'PASSOU') return [build]
  // fora do projeto: o VS Code prende o app.asar de desktop/release e o empacotamento seguinte falha
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-pacote-'))
  const args = [dependency('desktop', 'electron-builder', 'cli.js'), '--win', '--x64', '--publish', 'never', `-c.directories.output=${output}`]
  // a primeira vez baixa o Electron e o instalador
  const result = await run('desktop: pacote', process.execPath, args, desktop, 2 * TIMEOUT)
  try {
    fs.rmSync(output, { recursive: true, force: true })
  } catch {
    // arquivo ainda em uso; a pasta fica nos temporários
  }
  return [build, result]
}

async function checkBackend() {
  const sdks = spawnSync('dotnet', ['--list-sdks'], { encoding: 'utf8' })
  if (sdks.error || !sdks.stdout.trim()) return [notVerified('backend: compilação e testes', 'SDK do .NET não instalado; só o CI do GitHub confere')]
  return [await run('backend: compilação e testes', 'dotnet', ['test', 'BellaDesignHub.sln', '--nologo', '--verbosity', 'quiet'], path.join(root, 'backend'))]
}

const files = everything ? [] : changedFiles()
const inFrontend = files.filter((file) => file.startsWith('frontend/') && !file.endsWith('.md'))
const inBackend = files.filter((file) => file.startsWith('backend/') && !file.endsWith('.md'))
const inFolder = (folder) => files.filter((file) => file.startsWith(`${folder}/`) && !file.endsWith('.md'))
const inShared = inFolder('shared').length > 0
const inServer = inFolder('server').length > 0
const inDesktop = inFolder('desktop').length > 0
const isDocs = (file) => /\.md$/.test(file) || file === '.gitignore'
const others = files.filter((file) => !/^(frontend|backend|shared|server|desktop)\//.test(file) && !isDocs(file))

const jobs = []
if (everything || inShared || inFrontend.length) jobs.push(checkFrontend(inFrontend))
if (everything || inBackend.length) jobs.push(checkBackend())
if (everything || inShared) jobs.push(checkShared())
if (everything || inShared || inServer) jobs.push(checkServer())
if (everything || inShared || inServer || inDesktop) jobs.push(checkDesktop(inDesktop))
const results = (await Promise.all(jobs)).flat()
// o pacote só é gerado depois de tudo conferido
if (everything && !missingDependencies('desktop', ['shared', 'server', 'desktop'])) {
  // o pacote leva o build do React
  const missing = missingDependencies('desktop: pacote', ['frontend'])
  results.push(...(missing ? [missing] : await packageDesktop()))
}
if (others.length) results.push(notVerified('outros arquivos', `sem verificação automática: ${others.join(', ')}`))

if (!results.length) console.log('Nada para verificar.')
for (const result of results) {
  console.log(`${result.status}  ${result.name}${result.reason ? ` (${result.reason})` : ` (${result.seconds.toFixed(1)}s)`}`)
}
for (const result of results.filter((item) => item.status === 'FALHOU')) {
  const lines = result.output.replace(/\u001b\[[0-9;]*m/g, '').trim().split(/\r?\n/)
  console.log(`\n--- ${result.name} ---`)
  if (lines.length > MAX_LINES) console.log(`(últimas ${MAX_LINES} de ${lines.length} linhas)`)
  console.log(lines.slice(-MAX_LINES).join('\n'))
}

process.exitCode = results.some((item) => item.status === 'FALHOU') ? 1 : results.some((item) => item.status === 'NÃO VERIFICADO') ? 2 : 0

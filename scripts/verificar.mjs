#!/usr/bin/env node
// Confere o que mudou no projeto e mostra só os erros.
// uso: node scripts/verificar.mjs [--tudo]
// saída: 0 = passou | 1 = falhou | 2 = passou, mas há algo NÃO VERIFICADO
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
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

function run(name, command, args, cwd) {
  return new Promise((resolve) => {
    const start = Date.now()
    let output = ''
    const child = spawn(command, args, { cwd, timeout: TIMEOUT, windowsHide: true, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: undefined } })
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    const finish = (ok, extra = '') => resolve({ name, status: ok ? 'PASSOU' : 'FALHOU', output: output + extra, seconds: (Date.now() - start) / 1000 })
    child.on('error', (error) => finish(false, error.message))
    child.on('close', (code, signal) => finish(code === 0, signal ? `\nInterrompido (${signal}); limite de ${TIMEOUT / 60_000} min.` : ''))
  })
}

const notVerified = (name, reason) => ({ name, status: 'NÃO VERIFICADO', reason })
const bin = (...parts) => path.join(frontend, 'node_modules', ...parts)

async function checkFrontend(files) {
  if (!fs.existsSync(bin('vitest'))) return [notVerified('frontend', 'dependências não instaladas; rode "npm ci" em frontend/')]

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

async function checkBackend() {
  const sdks = spawnSync('dotnet', ['--list-sdks'], { encoding: 'utf8' })
  if (sdks.error || !sdks.stdout.trim()) return [notVerified('backend: compilação e testes', 'SDK do .NET não instalado; só o CI do GitHub confere')]
  return [await run('backend: compilação e testes', 'dotnet', ['test', 'BellaDesignHub.sln', '--nologo', '--verbosity', 'quiet'], path.join(root, 'backend'))]
}

const files = everything ? [] : changedFiles()
const inFrontend = files.filter((file) => file.startsWith('frontend/') && !file.endsWith('.md'))
const inBackend = files.filter((file) => file.startsWith('backend/') && !file.endsWith('.md'))
const isDocs = (file) => /\.md$/.test(file) || file === '.gitignore'
const others = files.filter((file) => !/^(frontend|backend)\//.test(file) && !isDocs(file))

const jobs = []
if (everything || inFrontend.length) jobs.push(checkFrontend(inFrontend))
if (everything || inBackend.length) jobs.push(checkBackend())
const results = (await Promise.all(jobs)).flat()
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

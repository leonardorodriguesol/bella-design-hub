#!/usr/bin/env node
// Gera o programa e instala neste computador, para testes. Os dados já cadastrados são mantidos.
// uso: npm run install:local --prefix desktop
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop')
const PROGRAM = 'Bella Design Hub.exe'

function fail(message) {
  console.error(message)
  process.exit(1)
}

function run(step, command, args) {
  console.log(`${step}...`)
  const result = spawnSync(command, args, { cwd: desktop, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })
  if (result.status !== 0) fail(`Falhou: ${step}.\n${result.error?.message ?? `${result.stdout}\n${result.stderr}`.trim()}`)
}

// o instalador fecharia o programa no meio do uso
function checkClosed() {
  const { stdout } = spawnSync('tasklist', ['/FI', `IMAGENAME eq ${PROGRAM}`, '/NH'], { encoding: 'utf8', windowsHide: true })
  if (stdout?.includes('Bella Design')) fail('O Bella Design Hub está aberto. Feche o programa e rode de novo.')
}

if (process.platform !== 'win32') fail('O programa só é instalado no Windows.')
const builder = path.join(desktop, 'node_modules', 'electron-builder', 'cli.js')
if (!fs.existsSync(builder)) fail('Dependências não instaladas; rode "npm ci" em shared/, server/, frontend/ e desktop/.')
checkClosed()

// fora do projeto: o VS Code prende arquivos de desktop/release
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-instalar-'))
process.on('exit', () => {
  try {
    fs.rmSync(output, { recursive: true, force: true })
  } catch {
    // arquivo ainda em uso; a pasta fica nos temporários
  }
})

const { version } = JSON.parse(fs.readFileSync(path.join(desktop, 'package.json'), 'utf8'))
run('Gerando o programa', process.execPath, ['scripts/build.mjs'])
run('Gerando o instalador', process.execPath, [builder, '--win', '--x64', '--publish', 'never', `-c.directories.output=${output}`])
checkClosed()
run('Instalando', path.join(output, `Bella-Design-Hub-Setup-${version}.exe`), ['/S'])
run('Conferindo a instalação', path.join(process.env.LOCALAPPDATA, 'Programs', 'bella-design-hub', PROGRAM), ['--smoke-test'])
console.log(`Bella Design Hub ${version} instalado. Abra pelo atalho da área de trabalho ou do menu Iniciar.`)

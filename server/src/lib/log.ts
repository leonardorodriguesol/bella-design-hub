import fs from 'node:fs'
import path from 'node:path'

export type Log = (message: string) => void

const MAX_CAUSES = 5

/**
 * Descreve um erro sem os dados de quem usa o programa. A mensagem pode trazê-los (o erro de
 * consulta do Drizzle repete os parâmetros), por isso só vale a do SQLite e a do sistema,
 * que citam tabelas, colunas e arquivos. Das demais ficam o nome e onde aconteceu.
 */
export function describeError(error: unknown): string {
  const lines: string[] = []
  let current = error
  for (let depth = 0; depth < MAX_CAUSES && current !== undefined && current !== null; depth++) {
    const prefix = depth ? 'Causa: ' : ''
    if (!(current instanceof Error)) {
      lines.push(`${prefix}erro sem detalhes (${typeof current})`)
      break
    }
    const code = 'code' in current && /^[A-Z][A-Z0-9_]*$/.test(String(current.code)) ? String(current.code) : ''
    const safeMessage = code.startsWith('SQLITE_') || 'syscall' in current
    lines.push(`${prefix}${current.name}${code && ` [${code}]`}${safeMessage ? `: ${current.message}` : ''}`)
    lines.push(...stackFrames(current))
    current = current.cause
  }
  return lines.join('\n')
}

/** A pilha começa pela mensagem, que pode ter várias linhas: só vale o que vem depois dela. */
function stackFrames({ stack = '', message }: Error) {
  const start = message ? stack.indexOf(message) : 0
  if (start < 0) return []
  return stack
    .slice(start + message.length)
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
}

/** Grava em `file`; ao passar de `maxBytes`, guarda o anterior em `file.1` e recomeça. */
export function createFileLog(file: string, maxBytes = 512 * 1024): Log {
  return (message) => {
    const entry = Buffer.from(`${new Date().toISOString()} ${message}\n`).subarray(0, maxBytes)
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      const size = fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0
      if (size > 0 && size + entry.length > maxBytes) fs.renameSync(file, `${file}.1`)
      fs.appendFileSync(file, entry)
    } catch {
      // falha ao registrar não pode derrubar o programa
    }
  }
}

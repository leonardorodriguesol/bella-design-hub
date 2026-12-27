/** Trecho de texto: comum, em negrito, em código ou link para uma seção. */
export interface Span {
  kind: 'text' | 'strong' | 'code' | 'link'
  text: string
  href?: string
}

export type Block =
  | { kind: 'heading'; level: number; id: string; content: Span[] }
  | { kind: 'paragraph' | 'quote'; content: Span[] }
  | { kind: 'list'; ordered: boolean; items: Span[][] }
  | { kind: 'table'; head: Span[][]; rows: Span[][][] }

/** A mesma regra do GitHub, para os links valerem nos dois lugares. */
const slug = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-')

function parseText(text: string): Span[] {
  return text
    .split(/(\*\*.+?\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/)
    .filter(Boolean)
    .map((part): Span => {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
      if (link) return { kind: 'link', text: link[1], href: link[2] }
      if (part.startsWith('**')) return { kind: 'strong', text: part.slice(2, -2) }
      if (part.startsWith('`')) return { kind: 'code', text: part.slice(1, -1) }
      return { kind: 'text', text: part }
    })
}

const parseRow = (line: string) => line.split('|').slice(1, -1).map((cell) => parseText(cell.trim()))

function parseBlock(text: string): Block {
  const lines = text.split('\n')
  const heading = /^(#{1,3}) (.+)$/.exec(text)
  if (heading) return { kind: 'heading', level: heading[1].length, id: slug(heading[2]), content: parseText(heading[2]) }
  if (lines.every((line) => line.startsWith('- '))) {
    return { kind: 'list', ordered: false, items: lines.map((line) => parseText(line.slice(2))) }
  }
  if (lines.every((line) => /^\d+\. /.test(line))) {
    return { kind: 'list', ordered: true, items: lines.map((line) => parseText(line.replace(/^\d+\. /, ''))) }
  }
  if (lines.every((line) => line.startsWith('> '))) {
    return { kind: 'quote', content: parseText(lines.map((line) => line.slice(2)).join(' ')) }
  }
  if (lines.every((line) => line.startsWith('|'))) {
    return { kind: 'table', head: parseRow(lines[0]), rows: lines.slice(2).map(parseRow) }
  }
  return { kind: 'paragraph', content: parseText(lines.join(' ')) }
}

/** Lê só o que o manual usa: títulos, parágrafos, listas de um nível, tabelas, citações, negrito, código e links. */
export const parseManual = (markdown: string) => markdown.replace(/\r\n/g, '\n').trim().split(/\n{2,}/).map(parseBlock)

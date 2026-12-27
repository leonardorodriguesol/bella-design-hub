import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import manual from '../../../../docs/manual.md?raw'
import { parseManual, type Block, type Span } from '../../lib/manual'

const blocks = parseManual(manual)

const Text = ({ content }: { content: Span[] }) =>
  content.map((span, index) => {
    if (span.kind === 'strong') return <strong key={index} className="font-semibold text-brand-900">{span.text}</strong>
    if (span.kind === 'code') return <code key={index}>{span.text}</code>
    if (span.kind === 'link') return <a key={index} href={span.href} className="text-brand-600 underline hover:text-brand-800">{span.text}</a>
    return span.text
  })

const headingClasses: Record<number, string> = {
  1: 'text-3xl font-semibold text-brand-800',
  2: 'mt-12 border-t border-brand-100 pt-6 text-2xl font-semibold text-brand-800',
  3: 'mt-8 text-lg font-semibold text-brand-700',
}

const ManualBlock = ({ block }: { block: Block }) => {
  switch (block.kind) {
    case 'heading': {
      const Heading = `h${block.level + 1}` as 'h2' | 'h3' | 'h4'
      return <Heading id={block.id} className={`scroll-mt-6 ${headingClasses[block.level]}`}><Text content={block.content} /></Heading>
    }
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul'
      return (
        <List className={`mt-3 space-y-1.5 pl-6 ${block.ordered ? 'list-decimal' : 'list-disc'}`}>
          {block.items.map((item, index) => <li key={index}><Text content={item} /></li>)}
        </List>
      )
    }
    case 'table':
      return (
        <table className="mt-4 w-full border-collapse text-left text-sm">
          <thead>
            <tr>{block.head.map((cell, index) => <th key={index} className="border border-brand-100 bg-brand-50 px-3 py-2"><Text content={cell} /></th>)}</tr>
          </thead>
          <tbody>
            {block.rows.map((row, index) => (
              <tr key={index}>{row.map((cell, column) => <td key={column} className="border border-brand-100 px-3 py-2"><Text content={cell} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      )
    case 'quote':
      return <blockquote className="mt-4 rounded-r-xl border-l-4 border-brand-400 bg-brand-50 px-4 py-3"><Text content={block.content} /></blockquote>
    default:
      return <p className="mt-3"><Text content={block.content} /></p>
  }
}

export const Help = () => {
  const { hash } = useLocation()

  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView()
  }, [hash])

  return (
    <article className="mx-auto max-w-3xl rounded-3xl border border-brand-100 bg-white p-8 leading-relaxed text-brand-900/90 shadow-sm">
      {blocks.map((block, index) => <ManualBlock key={index} block={block} />)}
    </article>
  )
}

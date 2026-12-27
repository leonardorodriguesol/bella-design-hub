import type { ReactNode } from 'react'

type Column = { label: string; align?: 'right'; className?: string }

type TableProps = {
  columns: Column[]
  /** Aviso no lugar das linhas: carga, falha ou lista vazia. */
  message?: ReactNode
  footer?: ReactNode
  /** Largura mínima; abaixo dela, a tabela rola para o lado. */
  minWidth?: string
  /** Sem a moldura, para usar dentro de um quadro. */
  plain?: boolean
  children?: ReactNode
}

/** A última coluna de ações entra com o rótulo "Ações", só para leitor de tela. */
export const Table = ({ columns, message, footer, minWidth = '', plain, children }: TableProps) => (
  <div className={`overflow-x-auto ${plain ? '' : 'rounded-2xl border border-brand-100 bg-white'}`}>
    <table className={`w-full border-collapse text-left text-sm text-brand-900 ${minWidth}`}>
      <thead>
        <tr className="border-b border-brand-100 text-xs text-brand-700">
          {columns.map((column) => (
            <th
              key={column.label}
              className={`px-5 py-3 font-semibold ${column.align === 'right' ? 'text-right' : ''} ${column.className ?? ''}`}
            >
              {column.label === 'Ações' ? <span className="sr-only">Ações</span> : column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-brand-100">
        {message ? (
          <tr>
            <td className="px-5 py-8 text-brand-800" colSpan={columns.length}>
              {message}
            </td>
          </tr>
        ) : (
          children
        )}
      </tbody>
      {footer && !message && <tfoot className="border-t border-brand-100 font-semibold">{footer}</tfoot>}
    </table>
  </div>
)

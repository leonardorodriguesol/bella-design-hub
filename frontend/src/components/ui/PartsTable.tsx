type Part = { id?: string; name: string; measurements?: string | null; quantity: number }

export const PartsTable = ({ parts }: { parts: Part[] }) =>
  parts.length === 0 ? (
    <p className="text-sm text-brand-800">Sem peças cadastradas.</p>
  ) : (
    <table className="w-full text-left text-sm text-brand-900">
      <thead>
        <tr className="text-xs text-brand-700">
          <th className="pb-1 font-semibold">Peça</th>
          <th className="pb-1 font-semibold">Medidas</th>
          <th className="pb-1 text-right font-semibold">Qtd.</th>
        </tr>
      </thead>
      <tbody>
        {parts.map((part, index) => (
          <tr key={part.id ?? index}>
            <td className="py-1 pr-4">{part.name}</td>
            <td className="py-1 pr-4">{part.measurements || '—'}</td>
            <td className="py-1 text-right">{part.quantity.toLocaleString('pt-BR')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )

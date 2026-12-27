import { SearchIcon } from './icons'

type SearchFieldProps = {
  /** Nome para leitor de tela e texto de exemplo do campo. */
  label: string
  value: string
  onChange: (value: string) => void
}

export const SearchField = ({ label, value, onChange }: SearchFieldProps) => (
  <label className="flex min-h-11 w-full max-w-xs items-center gap-3 rounded-xl border border-brand-200 bg-white px-4 text-brand-800 focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600">
    <SearchIcon className="h-4 w-4" />
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      className="min-w-0 flex-1 bg-transparent py-2 text-sm text-brand-900 placeholder:text-brand-800/70 focus:outline-none"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
)

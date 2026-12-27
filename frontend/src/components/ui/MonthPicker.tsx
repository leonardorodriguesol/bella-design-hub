import { addMonths } from '../../lib/dates'
import { IconActionButton } from './IconActionButton'
import { NextIcon, PreviousIcon } from './icons'

type MonthPickerProps = {
  label: string
  /** `YYYY-MM` */
  value: string
  onChange: (value: string) => void
}

export const MonthPicker = ({ label, value, onChange }: MonthPickerProps) => (
  <div className="flex min-h-11 items-center gap-1 rounded-xl border border-brand-200 bg-white px-1">
    <IconActionButton label="Mês anterior" onClick={() => onChange(addMonths(value, -1))}>
      <PreviousIcon />
    </IconActionButton>
    <input
      type="month"
      aria-label={label}
      className="bg-transparent text-sm font-semibold text-brand-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      value={value}
      onChange={(event) => {
        // campo apagado: fica no mês em que estava
        if (event.target.value) onChange(event.target.value)
      }}
    />
    <IconActionButton label="Próximo mês" onClick={() => onChange(addMonths(value, 1))}>
      <NextIcon />
    </IconActionButton>
  </div>
)

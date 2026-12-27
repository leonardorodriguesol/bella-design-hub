import { Fragment, useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Feedback } from '../../components/ui/Feedback'
import { IconActionButton } from '../../components/ui/IconActionButton'
import { NextIcon, PlusIcon, PreviousIcon, PrintIcon, TrashIcon } from '../../components/ui/icons'
import { PartsTable } from '../../components/ui/PartsTable'
import { Table } from '../../components/ui/Table'
import { useAddressShortcut } from '../../hooks/useAddressShortcut'
import { useFeedback } from '../../hooks/useFeedback'
import { usePageSummary } from '../../hooks/usePageSummary'
import { useProducts } from '../../hooks/useProducts'
import { useProductionScheduleMutations } from '../../hooks/useProductionScheduleMutations'
import { useProductionSchedules } from '../../hooks/useProductionSchedules'
import { addDays, formatCalendarDate, parseCalendarDate, todayLocal } from '../../lib/dates'
import { getHttpErrorMessage } from '../../lib/httpClient'
import { countParts, sumParts } from '../../lib/production'
import { countLabel } from '../../lib/text'
import type { ProductionSchedule } from '../../types/product'

const fieldClasses =
  'min-h-11 rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 focus:border-brand-600 focus:outline-none'

const shortWeekday = (value: string) =>
  parseCalendarDate(value)?.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') ?? ''

export const Production = () => {
  const printOnOpen = useAddressShortcut('print') === '1'
  const [selectedDate, setSelectedDate] = useState(todayLocal)
  const { feedback, showMessage } = useFeedback()
  const [planProductId, setPlanProductId] = useState('')
  // texto, para o campo aceitar o que está sendo digitado; a validação é no envio
  const [planQuantity, setPlanQuantity] = useState('1')
  const [planError, setPlanError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    const style = document.createElement('style')
    style.textContent = `@media print {
      html, body {
        background: #fff !important;
        color: #000 !important;
      }
      .screen-only {
        display: none !important;
      }
      body * {
        visibility: hidden;
      }
      .print-only, .print-only * {
        visibility: visible;
      }
      .print-only {
        display: block !important;
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        padding: 32px;
        background: #fff !important;
        color: #000 !important;
        font-size: 12pt;
        line-height: 1.4;
      }
      .print-only table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 8px;
      }
      .print-only table th,
      .print-only table td {
        border: 1px solid #000;
        padding: 6px;
        text-align: left;
      }
      .print-only table th {
        text-transform: uppercase;
        font-weight: 600;
      }
    }`
    document.head.append(style)
    return () => {
      document.head.removeChild(style)
    }
  }, [])

  const { data: products } = useProducts()
  const scheduleFilters = useMemo(() => ({ scheduledDate: selectedDate }), [selectedDate])
  const { data: schedules, isLoading, isFetching, error } = useProductionSchedules(scheduleFilters)
  const { create: createSchedule, remove: removeSchedule } = useProductionScheduleMutations()

  const daySchedules = useMemo(() => schedules ?? [], [schedules])
  const partTotals = useMemo(() => sumParts(daySchedules), [daySchedules])
  const totalQuantity = daySchedules.reduce((sum, schedule) => sum + schedule.quantity, 0)
  const ready = Boolean(schedules) && !error

  usePageSummary(
    ready
      ? `${countLabel(daySchedules.length, 'produto', 'produtos')}, ${countLabel(totalQuantity, 'unidade', 'unidades')}`
      : null,
  )

  // a impressão pedida pelo endereço vale só para a primeira busca, tenha ela dado certo ou não
  const printPending = useRef(printOnOpen)
  useEffect(() => {
    if (!printPending.current || isFetching) return
    printPending.current = false
    if (ready && daySchedules.length > 0) window.print()
  }, [daySchedules, isFetching, ready])

  const changeDate = (date: string) => {
    printPending.current = false
    setExpandedId(null)
    setSelectedDate(date)
  }

  const handleCreateSchedule = async () => {
    setPlanError(null)
    if (!planProductId) {
      setPlanError('Selecione um produto para produzir')
      return
    }

    const quantity = Number(planQuantity)
    if (!Number.isInteger(quantity) || quantity < 1) {
      setPlanError('Informe uma quantidade inteira, a partir de 1')
      return
    }

    try {
      await createSchedule.mutateAsync({ productId: planProductId, quantity, scheduledDate: selectedDate })
      showMessage('Produção planejada!')
      setPlanProductId('')
      setPlanQuantity('1')
    } catch (err) {
      const message = getHttpErrorMessage(err, 'Erro ao planejar produção.')
      setPlanError(message)
      showMessage(message, 'error')
    }
  }

  const handleDeleteSchedule = (schedule: ProductionSchedule) => {
    if (!window.confirm('Deseja cancelar este planejamento?')) return
    removeSchedule.mutate(schedule.id, {
      onSuccess: () => showMessage('Planejamento removido!'),
      onError: (err) => showMessage(getHttpErrorMessage(err, 'Erro ao remover planejamento.'), 'error'),
    })
  }

  const message = isLoading ? (
    'Carregando o plano...'
  ) : error ? (
    <span className="text-red-700">Erro ao carregar o plano.</span>
  ) : daySchedules.length === 0 ? (
    <EmptyState
      title={`Nada planejado para ${formatCalendarDate(selectedDate)}.`}
      text="Escolha um produto e a quantidade para começar."
    />
  ) : null

  return (
    <>
      <section className="mx-auto max-w-6xl space-y-5 screen-only">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-h-11 items-center gap-1 rounded-xl border border-brand-200 bg-white px-1">
            <IconActionButton label="Dia anterior" onClick={() => changeDate(addDays(selectedDate, -1))}>
              <PreviousIcon />
            </IconActionButton>
            <span className="w-8 text-center text-sm font-semibold capitalize text-brand-900">{shortWeekday(selectedDate)}</span>
            <input
              type="date"
              aria-label="Data do plano"
              className="bg-transparent text-sm font-semibold text-brand-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
              value={selectedDate}
              onChange={(event) => changeDate(event.target.value || todayLocal())}
            />
            <IconActionButton label="Próximo dia" onClick={() => changeDate(addDays(selectedDate, 1))}>
              <NextIcon />
            </IconActionButton>
          </div>
          <Button variant="secondary" onClick={() => changeDate(todayLocal())}>
            Hoje
          </Button>
          <Button variant="secondary" className="ml-auto" disabled={!ready} onClick={() => window.print()}>
            <PrintIcon />
            Imprimir plano
          </Button>
        </div>

        <Feedback message={feedback} />

        <form
          noValidate
          className="rounded-2xl border border-brand-100 bg-white p-5"
          onSubmit={(event) => {
            event.preventDefault()
            void handleCreateSchedule()
          }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold text-brand-900">Adicionar ao plano</h2>
            <select
              aria-label="Produto"
              className={`${fieldClasses} min-w-0 flex-1 basis-52`}
              value={planProductId}
              onChange={(event) => setPlanProductId(event.target.value)}
            >
              <option value="">Escolha um produto</option>
              {products?.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-brand-900">
              Quantidade
              <input
                type="number"
                min={1}
                className={`${fieldClasses} w-20`}
                value={planQuantity}
                onChange={(event) => setPlanQuantity(event.target.value)}
              />
            </label>
            <Button type="submit" disabled={createSchedule.isPending}>
              <PlusIcon />
              {createSchedule.isPending ? 'Salvando...' : 'Adicionar'}
            </Button>
          </div>
          {planError && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {planError}
            </p>
          )}
        </form>

        <div className="grid items-start gap-5 lg:grid-cols-[4fr_3fr]">
          <section aria-label="Produtos do dia" className="rounded-2xl border border-brand-100 bg-white">
            <h2 className="px-5 pb-1 pt-5 font-semibold text-brand-900">Produtos do dia</h2>
            <Table
              plain
              columns={[{ label: 'Produto' }, { label: 'Qtd.', align: 'right' }, { label: 'Ações' }]}
              message={message}
            >
              {daySchedules.map((schedule) => {
                const expanded = expandedId === schedule.id

                return (
                  <Fragment key={schedule.id}>
                    <tr>
                      <td className="px-5 py-3">
                        <p className="font-semibold">{schedule.product?.name ?? 'Produto'}</p>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          className="text-brand-700 underline hover:text-brand-900"
                          onClick={() => setExpandedId(expanded ? null : schedule.id)}
                        >
                          {expanded ? 'Ocultar peças' : 'Ver peças'}
                        </button>
                      </td>
                      <td className="px-5 py-3 text-right">{schedule.quantity.toLocaleString('pt-BR')}</td>
                      <td className="px-5 py-3 text-right">
                        <IconActionButton
                          label="Remover do plano"
                          variant="danger"
                          onClick={() => handleDeleteSchedule(schedule)}
                          disabled={removeSchedule.isPending}
                        >
                          <TrashIcon />
                        </IconActionButton>
                      </td>
                    </tr>
                    {expanded && (
                      <tr>
                        <td colSpan={3} className="bg-brand-50/60 px-5 py-3">
                          <PartsTable parts={schedule.parts} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </Table>
          </section>

          {ready && daySchedules.length > 0 && (
            <section aria-label="Peças para separar" className="rounded-2xl border border-brand-100 bg-white">
              <h2 className="px-5 pb-1 pt-5 font-semibold text-brand-900">Peças para separar</h2>
              <Table
                plain
                columns={[{ label: 'Peça' }, { label: 'Medidas' }, { label: 'Qtd.', align: 'right' }]}
                message={partTotals.length === 0 ? 'Não há peças cadastradas.' : null}
                footer={
                  <tr>
                    <td className="px-5 py-3" colSpan={2}>
                      Total
                    </td>
                    <td className="px-5 py-3 text-right">{countParts(partTotals).toLocaleString('pt-BR')}</td>
                  </tr>
                }
              >
                {partTotals.map((part) => (
                  <tr key={part.key}>
                    <td className="px-5 py-3 font-semibold">{part.name}</td>
                    <td className="px-5 py-3">{part.measurements || '—'}</td>
                    <td className="px-5 py-3 text-right">{part.quantity.toLocaleString('pt-BR')}</td>
                  </tr>
                ))}
              </Table>
            </section>
          )}
        </div>
      </section>

      <section className="print-only hidden">
        <style>{`
          .print-only {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 24px;
            color: #000;
            font-family: 'Segoe UI', sans-serif;
          }
          .print-only header {
            margin-bottom: 16px;
          }
          .print-section {
            border-top: 2px solid #000;
            padding-top: 16px;
            margin-top: 24px;
          }
          .print-section:first-of-type {
            border-top: none;
            padding-top: 0;
            margin-top: 0;
          }
          .print-only table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 8px;
          }
          .print-only table th,
          .print-only table td {
            border: 1px solid #000;
            padding: 6px;
          }
          .print-only table th {
            text-transform: uppercase;
            font-weight: 600;
          }
          .print-only tr {
            break-inside: avoid;
          }
          .print-only h3,
          .print-only h4,
          .print-only h4 + p {
            break-after: avoid;
          }
        `}</style>
        <header>
          <p style={{ textTransform: 'uppercase', letterSpacing: '.3em', fontSize: '0.75rem', marginBottom: '4px' }}>Bella Design</p>
          <h2 style={{ fontSize: '2rem', margin: 0 }}>Plano diário – {formatCalendarDate(selectedDate)}</h2>
          <p style={{ margin: '4px 0 12px' }}>Resumo das peças necessárias para o dia.</p>
        </header>
        {daySchedules.length > 0 ? (
          <>
            <div className="print-section">
              <h3 style={{ margin: '0 0 8px', fontWeight: 700 }}>Produtos planejados</h3>
              {daySchedules.map((schedule) => (
                <div key={schedule.id} style={{ marginBottom: '24px' }}>
                  <h4 style={{ margin: '0 0 4px', fontWeight: 700 }}>{schedule.product?.name ?? 'Produto'}</h4>
                  <p style={{ margin: '0 0 8px' }}>Quantidade planejada: {schedule.quantity}</p>
                  {schedule.parts.length > 0 ? (
                    <table>
                      <thead>
                        <tr>
                          <th>Peça</th>
                          <th>Medidas</th>
                          <th>Quantidade</th>
                        </tr>
                      </thead>
                      <tbody>
                        {schedule.parts.map((part) => (
                          <tr key={part.id}>
                            <td>{part.name}</td>
                            <td>{part.measurements || '—'}</td>
                            <td>{part.quantity}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p>Sem peças cadastradas para este produto.</p>
                  )}
                </div>
              ))}
            </div>

            <div className="print-section">
              <h3 style={{ margin: '0 0 8px', fontWeight: 700 }}>Lista total de peças</h3>
              {partTotals.length > 0 ? (
                <table>
                  <thead>
                    <tr>
                      <th>Peça</th>
                      <th>Medidas</th>
                      <th>Quantidade total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {partTotals.map((part) => (
                      <tr key={part.key}>
                        <td>{part.name}</td>
                        <td>{part.measurements || '—'}</td>
                        <td>{part.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>Não há peças cadastradas.</p>
              )}
            </div>
          </>
        ) : (
          <p>Nenhum item planejado para {formatCalendarDate(selectedDate)}.</p>
        )}
      </section>
    </>
  )
}

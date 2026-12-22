import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { MoneyText } from '../../../../components/ui'
import { easings } from '../../../../lib/motion'

const dayLabel = (key) => `${key.slice(8)}/${key.slice(5, 7)}`

/** Biểu đồ cột thu/chi theo ngày (HTML flex, không méo chữ). days: [{ key: 'YYYY-MM-DD', income, expense }] */
function CashflowChart({ days }) {
  const [active, setActive] = useState(null)
  const max = useMemo(() => Math.max(1, ...days.flatMap((day) => [day.income, day.expense])), [days])
  const peak = useMemo(() => days.reduce((best, day) => (day.income + day.expense > best.income + best.expense ? day : best), days[0] || { income: 0, expense: 0 }), [days])
  const shown = active !== null ? days[active] : null
  const total = days.reduce((sum, day) => sum + day.income + day.expense, 0)

  return (
    <div>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex items-center gap-3 text-dense text-warm-600">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-success/80" />Thu</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-clay-400" />Chi</span>
        </div>
        <p aria-live="polite" className="text-dense text-warm-700">
          {shown ? (
            <>
              <span className="font-medium text-on-surface">Ngày {dayLabel(shown.key)}</span>
              {' · thu '}<MoneyText value={shown.income} className="text-success" />
              {' · chi '}<MoneyText value={shown.expense} />
            </>
          ) : total ? (
            <>Ngày nhiều nhất: <span className="font-medium text-on-surface">{dayLabel(peak.key)}</span></>
          ) : (
            'Chưa có phát sinh'
          )}
        </p>
      </div>

      <div
        role="img"
        aria-label={`Biểu đồ thu chi ${days.length} ngày, tổng thu ${days.reduce((s, d) => s + d.income, 0).toLocaleString('vi-VN')} đồng, tổng chi ${days.reduce((s, d) => s + d.expense, 0).toLocaleString('vi-VN')} đồng`}
        className="relative mt-2 flex h-36 items-end gap-[3px] border-b border-line pb-px"
        onPointerLeave={() => setActive(null)}
      >
        {days.map((day, index) => {
          const labelled = index === 0 || index === days.length - 1 || (index + 1) % 5 === 0
          return (
            <div
              key={day.key}
              onPointerEnter={() => setActive(index)}
              onClick={() => setActive((current) => (current === index ? null : index))}
              className={`relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center gap-px rounded-t-item transition-colors duration-(--motion-fast) ${active === index ? 'bg-warm-100' : ''}`}
            >
              {[['income', 'bg-success/80'], ['expense', 'bg-clay-400']].map(([field, color], barIndex) => {
                const value = day[field]
                return (
                  <motion.span
                    key={field}
                    aria-hidden="true"
                    className={`w-full max-w-[9px] origin-bottom rounded-t-[3px] ${color}`}
                    style={{ height: value ? `max(3px, ${(value / max) * 100}%)` : 0 }}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.45, ease: easings.emphasized, delay: Math.min(index * 0.014, 0.5) + barIndex * 0.03 }}
                  />
                )
              })}
              {labelled ? <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap font-num text-caption text-warm-600">{Number(day.key.slice(8))}</span> : null}
            </div>
          )
        })}
      </div>
      <div className="h-6" aria-hidden="true" />
    </div>
  )
}

export default CashflowChart

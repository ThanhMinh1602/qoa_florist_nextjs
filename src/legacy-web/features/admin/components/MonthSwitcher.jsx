import { useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Button, DropdownMenu, IconButton } from '../../../components/ui'
import { durations, easings } from '../../../lib/motion'

const pad = (value) => String(value).padStart(2, '0')

/** Chuyển tháng: ‹ [Tháng 12/2026 ▾] › + "Tháng này". counts: { 'YYYY-MM': số đơn } hiện cạnh tên tháng trong menu. */
function MonthSwitcher({ month, year, onChange, counts }) {
  const now = new Date()
  const isCurrent = month === now.getMonth() + 1 && year === now.getFullYear()
  const direction = useRef(1)
  const shift = (delta) => {
    direction.current = delta
    const index = year * 12 + (month - 1) + delta
    onChange(Math.floor(index / 12), (index % 12) + 1)
  }
  const jump = (nextYear, nextMonth) => {
    direction.current = nextYear * 12 + nextMonth >= year * 12 + month ? 1 : -1
    onChange(nextYear, nextMonth)
  }
  const items = [
    ...Array.from({ length: 12 }, (_, index) => ({
      label: `Tháng ${index + 1}/${year}${counts?.[`${year}-${pad(index + 1)}`] ? ` (${counts[`${year}-${pad(index + 1)}`]} đơn)` : ''}`,
      icon: index + 1 === month ? 'check' : undefined,
      onSelect: () => jump(year, index + 1),
    })),
    { type: 'separator' },
    { label: `Năm ${year - 1}`, icon: 'keyboard_double_arrow_left', onSelect: () => jump(year - 1, month) },
    { label: `Năm ${year + 1}`, icon: 'keyboard_double_arrow_right', onSelect: () => jump(year + 1, month) },
  ]
  return (
    <div className="flex items-center gap-1.5">
      <IconButton icon="chevron_left" label="Tháng trước" variant="secondary" onClick={() => shift(-1)} />
      <DropdownMenu
        label="Chọn tháng"
        items={items}
        trigger={(props) => (
          <button
            type="button"
            {...props}
            className="relative inline-flex h-10 min-w-[10.5rem] items-center justify-center gap-1 overflow-hidden rounded-field border border-line-strong bg-surface-container-lowest px-3 text-body font-semibold text-on-surface transition-colors hover:border-warm-400"
          >
            <AnimatePresence mode="popLayout" initial={false} custom={direction.current}>
              <motion.span
                key={`${year}-${month}`}
                custom={direction.current}
                className="font-num"
                variants={{
                  enter: (dir) => ({ opacity: 0, y: dir > 0 ? 10 : -10 }),
                  center: { opacity: 1, y: 0 },
                  exit: (dir) => ({ opacity: 0, y: dir > 0 ? -10 : 10 }),
                }}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: durations.base, ease: easings.emphasized }}
              >
                Tháng {month}/{year}
              </motion.span>
            </AnimatePresence>
          </button>
        )}
      />
      <IconButton icon="chevron_right" label="Tháng sau" variant="secondary" onClick={() => shift(1)} />
      {!isCurrent ? <Button variant="ghost" size="sm" onClick={() => jump(now.getFullYear(), now.getMonth() + 1)}>Tháng này</Button> : null}
    </div>
  )
}

export default MonthSwitcher

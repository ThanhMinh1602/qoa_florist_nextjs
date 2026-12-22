import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Badge, Button, IconButton, Skeleton, StatusBadge } from '../../../../components/ui'
import { cx } from '../../../../components/ui/cx'
import { springs } from '../../../../lib/motion'
import AnimatedMoney from './AnimatedMoney'
import { currentWeekStart, dayMonth, isoAddDays, shipIsoOf, todayIso, weekdayLabel } from './orderMeta'

function DayCard({ item, index, dup, onOpen }) {
  return (
    <motion.button
      layout
      type="button"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...springs.layout, delay: Math.min(index, 6) * 0.03 }}
      onClick={() => onOpen(item)}
      className="w-full rounded-field border border-line bg-surface-container-lowest p-2.5 text-left shadow-e1 transition-[border-color,box-shadow] duration-(--motion-fast) hover:border-warm-400 hover:shadow-e2 focus-visible:shadow-focus focus-visible:outline-none"
    >
      <div className="flex items-center gap-1.5">
        <span className="font-num text-caption font-semibold text-warm-700">{item.code}</span>
        {dup ? <Badge tone="danger">Trùng mã</Badge> : null}
      </div>
      <p className="mt-0.5 truncate text-body font-medium text-on-surface">{item.primaryName}</p>
      <p className="mt-0.5 line-clamp-1 text-dense text-warm-600">{item.productsLine || '—'}</p>
      <div className="mt-1.5">
        <StatusBadge kind="shipping" value={item.shippingStatus} />
      </div>
    </motion.button>
  )
}

/**
 * Lịch tuần: 7 cột theo ngày ship, đơn của ngày nằm trong cột. Bấm đơn → xem nhanh; "Lịch tháng" mở trang lịch đầy đủ.
 * weekStart = thứ Hai (YYYY-MM-DD).
 */
function OrderWeekView({ items, weekStart, loading, dupCodes, onWeekChange, onOpen }) {
  const today = todayIso()
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => isoAddDays(weekStart, index)), [weekStart])
  const byDay = useMemo(() => {
    const map = new Map(days.map((day) => [day, []]))
    items.forEach((item) => map.get(shipIsoOf(item))?.push(item))
    return map
  }, [items, days])
  const weekRange = `${dayMonth(days[0])} – ${dayMonth(days[6])}`

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <IconButton icon="chevron_left" label="Tuần trước" variant="secondary" size="sm" onClick={() => onWeekChange(isoAddDays(weekStart, -7))} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.h2 key={weekStart} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.12 }} className="min-w-[8.5rem] text-center text-title-sm font-semibold text-on-surface">
            Tuần {weekRange}
          </motion.h2>
        </AnimatePresence>
        <IconButton icon="chevron_right" label="Tuần sau" variant="secondary" size="sm" onClick={() => onWeekChange(isoAddDays(weekStart, 7))} />
        <Button variant="secondary" size="sm" disabled={weekStart === currentWeekStart()} onClick={() => onWeekChange(currentWeekStart())}>Tuần này</Button>
        <Button as={Link} to="/admin/calendar" variant="ghost" size="sm" icon="calendar_month" className="ml-auto">Lịch tháng</Button>
      </div>

      <div data-scroll-lock-scrollable className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-2 overflow-y-auto md:grid-cols-7 md:auto-rows-auto">
        {days.map((day, dayIndex) => {
          const list = byDay.get(day) || []
          const isToday = day === today
          const cod = list.reduce((sum, item) => sum + (Number(item.codAmount) || 0), 0)
          return (
            <motion.section
              key={day}
              aria-label={`${weekdayLabel(day)} ${dayMonth(day)}: ${list.length} đơn`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springs.layout, delay: dayIndex * 0.04 }}
              className={cx('flex min-h-0 flex-col rounded-panel border md:max-h-full', isToday ? 'border-accent bg-clay-50/60' : 'border-line bg-warm-100/60', !list.length && !loading && 'max-md:hidden')}
            >
              <header className="flex shrink-0 items-baseline gap-1.5 px-2.5 pb-1 pt-2">
                <span className={cx('text-body font-semibold', isToday ? 'text-accent' : 'text-on-surface')}>{weekdayLabel(day)}</span>
                <span className="font-num text-dense text-warm-600">{dayMonth(day)}</span>
                <span className="ml-auto flex items-center gap-1 text-caption text-warm-600">
                  {list.length ? <><span className="font-num">{list.length}</span> đơn</> : null}
                </span>
              </header>
              {list.length ? <p className="px-2.5 pb-1 text-caption text-warm-600">COD <AnimatedMoney value={cod} unit={false} className="font-medium text-on-surface" /></p> : null}
              <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1.5 pb-2 md:min-h-24">
                {loading ? (
                  <Skeleton className="h-20 w-full rounded-field" />
                ) : list.length ? (
                  list.map((item, index) => <DayCard key={item.id} item={item} index={index} dup={Boolean(item.trackingCode && dupCodes?.has(item.trackingCode))} onOpen={onOpen} />)
                ) : (
                  <p className="px-1 py-3 text-center text-caption text-warm-500"><MaterialIcon name="event_available" className="mr-1 align-[-3px] text-[1rem]" />Trống</p>
                )}
              </div>
            </motion.section>
          )
        })}
      </div>
    </div>
  )
}

export default OrderWeekView

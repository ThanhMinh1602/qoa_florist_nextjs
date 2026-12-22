import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { AnimatedNumber, Button, Card, Skeleton, cx } from '../../../components/ui'
import { durations, easings } from '../../../lib/motion'

const TONES = {
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  rose: 'bg-rose-soft text-rose',
  brand: 'bg-primary-fixed text-primary',
  success: 'bg-success-soft text-success',
}
const COUNT_TONES = { warning: 'text-warning', danger: 'text-danger', info: 'text-info', rose: 'text-rose', brand: 'text-primary', success: 'text-success' }

/** Xuất hiện lần lượt khi bảng "Việc cần làm" mở (cha dùng variants hidden/show). */
export const taskCardIn = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: durations.slow, ease: easings.emphasized } },
}
export const taskListStagger = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } } }

/** Hàng danh sách trong thẻ: trượt nhẹ vào theo thứ tự. */
export function TaskRow({ index = 0, children, className }) {
  return (
    <motion.li
      className={cx('min-w-0', className)}
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: durations.base, delay: Math.min(index, 8) * 0.03, ease: easings.emphasized }}
    >
      {children}
    </motion.li>
  )
}

/**
 * Thẻ việc cần làm: icon + tên + số lượng to bên phải, danh sách xem nhanh, hành động một chạm ở chân.
 * loading → skeleton; error → thông báo + Thử lại.
 */
function TaskCard({ id, icon, title, hint, count, tone = 'warning', loading, error, onRetry, headerExtra, footer, children, className }) {
  return (
    <motion.div variants={taskCardIn} id={id} className="min-w-0 scroll-mt-20">
      <Card padding="none" className={cx('flex flex-col overflow-hidden transition-shadow duration-(--motion-base) hover:shadow-e2', className)}>
        <div className="flex items-start gap-3 px-4 pb-2.5 pt-3.5">
          <span className={cx('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-field', TONES[tone] || TONES.warning)}>
            <MaterialIcon name={icon} className="text-[1.15rem]" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-title-sm font-semibold text-on-surface">{title}</h3>
            {hint ? <p className="text-caption text-warm-600">{hint}</p> : null}
          </div>
          {loading ? (
            <Skeleton className="h-8 w-10" />
          ) : count !== undefined ? (
            <AnimatedNumber value={count} className={cx('text-display font-semibold leading-none', count > 0 ? COUNT_TONES[tone] : 'text-warm-500')} />
          ) : null}
        </div>
        {headerExtra ? <div className="px-4 pb-2">{headerExtra}</div> : null}
        <div className="min-w-0 flex-1">
          {loading ? (
            <div className="space-y-2 px-4 pb-4" aria-busy="true" aria-label="Đang tải">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-between gap-3 px-4 pb-4 text-dense text-danger" role="alert">
              <span>Không tải được dữ liệu.</span>
              {onRetry ? <Button size="sm" variant="secondary" icon="refresh" onClick={onRetry}>Thử lại</Button> : null}
            </div>
          ) : (
            children
          )}
        </div>
        {footer && !loading && !error ? <div className="flex flex-wrap items-center gap-2 border-t border-line bg-warm-50/70 px-4 py-2.5">{footer}</div> : null}
      </Card>
    </motion.div>
  )
}

export default TaskCard

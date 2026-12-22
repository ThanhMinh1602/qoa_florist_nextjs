import MaterialIcon from '../common/MaterialIcon'
import { cx } from './cx'

const ICON_TONES = {
  brand: 'bg-primary-fixed text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  info: 'bg-info-soft text-info',
  danger: 'bg-danger-soft text-danger',
  rose: 'bg-rose-soft text-rose',
}

/** <StatCard label="Doanh thu tháng" value={<MoneyText value={n} />} hint="+12% so với tháng trước" icon="payments" /> */
function StatCard({ label, value, hint, icon, tone = 'brand', className }) {
  return (
    <div className={cx('min-w-0 rounded-2xl border border-line bg-surface-container-lowest p-4 shadow-card', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-on-surface-variant">{label}</p>
        {icon ? (
          <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', ICON_TONES[tone] || ICON_TONES.brand)}>
            <MaterialIcon name={icon} className="text-[1.15rem]" />
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 break-words text-lg font-semibold leading-tight tracking-tight text-on-surface tabular-nums sm:text-2xl">{value}</p>
      {hint ? <p className="mt-1 text-xs text-outline">{hint}</p> : null}
    </div>
  )
}

export default StatCard

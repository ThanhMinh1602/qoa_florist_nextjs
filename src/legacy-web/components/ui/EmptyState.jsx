import MaterialIcon from '../common/MaterialIcon'
import { cx } from './cx'

/** <EmptyState icon="inbox" title="Chưa có đơn nào" description="Tạo đơn đầu tiên để bắt đầu." action={<Button>Tạo đơn</Button>} /> */
function EmptyState({ icon = 'inbox', title, description, action, className }) {
  return (
    <div className={cx('flex flex-col items-center px-6 py-12 text-center', className)}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-container text-outline">
        <MaterialIcon name={icon} className="text-[1.5rem]" />
      </span>
      <p className="mt-3 text-[15px] font-semibold text-on-surface">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-on-surface-variant">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export default EmptyState

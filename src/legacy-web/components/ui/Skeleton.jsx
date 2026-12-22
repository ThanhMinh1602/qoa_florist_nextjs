import { cx } from './cx'

/** Khối chờ tải. Đặt kích thước bằng className: <Skeleton className="h-4 w-32" /> */
function Skeleton({ className, rounded = 'rounded-lg' }) {
  return <span aria-hidden="true" className={cx('img-shimmer block', rounded, className)} />
}

export default Skeleton

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import useSWR from 'swr'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { fetchStockMovementsApi } from '../../../api/stockApi'
import { Button, EmptyState, Skeleton, cx } from '../../../components/ui'
import { easings } from '../../../lib/motion'

const STEP = 50

const REASONS = {
  restock: { label: 'Nhập kho', icon: 'add_box' },
  order: { label: 'Trừ theo đơn', icon: 'shopping_bag' },
  order_cancel: { label: 'Hoàn kho (đơn huỷ/sửa)', icon: 'undo' },
  adjust: { label: 'Điều chỉnh tay', icon: 'tune' },
  import: { label: 'Nhập từ file', icon: 'upload_file' },
}

const dayFmt = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' })

function groupByDay(rows) {
  const groups = []
  for (const row of rows) {
    const date = new Date(row.at)
    const key = Number.isNaN(date.getTime()) ? 'unknown' : date.toDateString()
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.rows.push(row)
    else groups.push({ key, label: key === 'unknown' ? 'Không rõ ngày' : dayFmt.format(date), rows: [row] })
  }
  return groups
}

/** Dòng thời gian biến động tồn kho của 1 sản phẩm (mới nhất trước). */
function ProductStockHistory({ productId }) {
  const [limit, setLimit] = useState(STEP)
  const { data, error, isLoading, isValidating } = useSWR(
    productId ? ['products', productId, 'stock-movements', limit] : null,
    () => fetchStockMovementsApi(productId, { limit }),
    { keepPreviousData: true },
  )
  const rows = data?.data || []
  const pagination = data?.pagination
  const groups = useMemo(() => groupByDay(rows), [rows])

  if (isLoading && !data) {
    return (
      <div className="space-y-3" aria-hidden>
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
      </div>
    )
  }
  if (error) {
    return <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error.message || 'Không tải được lịch sử kho.'}</p>
  }
  if (!rows.length) {
    return <EmptyState icon="history" title="Chưa có biến động kho" description="Mỗi lần nhập kho, bán hàng hoặc điều chỉnh tồn sẽ hiện ở đây." />
  }

  let index = 0
  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.key} aria-label={group.label}>
          <h3 className="mb-2 text-caption font-medium capitalize text-warm-600">{group.label}</h3>
          <ol className="relative space-y-2 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-line">
            {group.rows.map((row) => {
              const reason = REASONS[row.reason] || { label: row.reason, icon: 'swap_vert' }
              const delta = Number(row.delta) || 0
              const positive = delta > 0
              const at = new Date(row.at)
              const delay = Math.min(index++, 10) * 0.03
              return (
                <motion.li
                  key={row.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.24, ease: easings.emphasized, delay }}
                  className="relative flex items-start gap-3"
                >
                  <span
                    className={cx(
                      'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-surface-container-lowest',
                      positive ? 'bg-success-soft text-success' : 'bg-warm-100 text-warm-700',
                    )}
                    aria-hidden
                  >
                    <MaterialIcon name={reason.icon} className="text-[1.1rem]" />
                  </span>
                  <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface-container-lowest px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <p className="text-body font-medium text-on-surface">{reason.label}</p>
                      <span className={cx('font-num text-body font-semibold tabular-nums', positive ? 'text-success' : 'text-danger')}>
                        {positive ? '+' : delta < 0 ? '−' : ''}
                        {Math.abs(delta)}
                      </span>
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-warm-600">
                      {row.colorName ? <span className="font-medium text-warm-700">{row.colorName}</span> : null}
                      {row.balanceAfter != null ? <span>Tồn sau: <span className="font-num">{row.balanceAfter}</span></span> : null}
                      {row.orderId ? (
                        <Link to={`/admin/orders/${row.orderId}`} className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline">
                          Xem đơn
                          <MaterialIcon name="arrow_outward" className="text-[0.9rem]" />
                        </Link>
                      ) : null}
                      {row.by ? <span>bởi {row.by}</span> : null}
                      <span className="ml-auto font-num">{Number.isNaN(at.getTime()) ? '' : timeFmt.format(at)}</span>
                    </p>
                  </div>
                </motion.li>
              )
            })}
          </ol>
        </section>
      ))}
      {pagination?.hasMore ? (
        <div className="flex justify-center">
          <Button variant="secondary" loading={isValidating} onClick={() => setLimit((n) => n + STEP * 2)}>
            Xem thêm ({pagination.total - rows.length} dòng nữa)
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export default ProductStockHistory

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ViDatePicker from '../../../components/common/ViDatePicker'
import { useStatsOverview } from '../../../hooks/swr'
import { easeOut, fadeUp, staggerFast } from '../../../lib/motion'
import { formatMoney } from '../../../utils/money'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { SHIPPING_STATUS_META } from '../../../constants/customRequestDefaults'
import { isoToDmY } from '../../../utils/dateFormat'
import { filterPendingWorkProducts } from '../../../../lib/pending-work-products'

const EMPTY_PENDING_WORK = { totalQuantity: 0, boxQuantity: 0, orderCount: 0, byDate: [] }
const EMPTY_WORK_FILTERS = { from: '', to: '', kind: 'all', q: '' }

function PendingWorkSection({ pendingWork, todayIso }) {
  const [filters, setFilters] = useState(EMPTY_WORK_FILTERS)
  const filtered = useMemo(() => filterPendingWorkProducts(pendingWork, filters), [pendingWork, filters])
  const hasFilters = Boolean(filters.from || filters.to || filters.kind !== 'all' || filters.q.trim())

  function patch(next) {
    setFilters((prev) => ({ ...prev, ...next }))
  }

  function applyPreset(preset) {
    if (preset === 'today' && todayIso) {
      patch({ from: todayIso, to: todayIso })
      return
    }
    if (preset === 'upcoming' && todayIso) {
      patch({ from: todayIso, to: '' })
      return
    }
    patch({ from: '', to: '' })
  }

  const controlClass =
    'h-9 w-full rounded-lg border border-outline-variant/30 bg-white px-2.5 text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary/20'

  return (
    <motion.section className="glass-card overflow-hidden" initial="hidden" animate="show" variants={fadeUp}>
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-outline-variant/25 px-4 py-3 lg:px-5">
        <div className="min-w-0">
          <h3 className="font-display text-lg text-primary lg:text-xl">Sản phẩm cần làm</h3>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Chưa làm · chưa ship · theo ngày giao
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-secondary-fixed/60 px-2.5 py-1 font-semibold text-secondary">
            {filtered.totalQuantity} SP
          </span>
          {filtered.boxQuantity > 0 ? (
            <span className="rounded-full bg-primary/10 px-2.5 py-1 font-semibold text-primary">
              {filtered.boxQuantity} hộp
            </span>
          ) : null}
          <span className="text-outline">
            {hasFilters ? `${filtered.dayCount} ngày` : `${pendingWork.orderCount || 0} đơn`}
          </span>
        </div>
      </div>

      <div className="space-y-3 border-b border-outline-variant/25 px-4 py-3 lg:px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'Tất cả ngày' },
            { id: 'today', label: 'Hôm nay' },
            { id: 'upcoming', label: 'Từ hôm nay' },
          ].map((preset) => {
            const active =
              preset.id === 'all'
                ? !filters.from && !filters.to
                : preset.id === 'today'
                  ? filters.from === todayIso && filters.to === todayIso
                  : filters.from === todayIso && !filters.to
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container text-on-surface-variant hover:bg-primary/10 hover:text-primary'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
          {hasFilters ? (
            <button
              type="button"
              onClick={() => setFilters(EMPTY_WORK_FILTERS)}
              className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/10"
            >
              <MaterialIcon name="filter_alt_off" className="text-sm" />
              Xóa lọc
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Từ ngày</span>
            <ViDatePicker
              label="Từ ngày"
              value={filters.from}
              onChange={(from) => patch({ from })}
              className={controlClass}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Đến ngày</span>
            <ViDatePicker
              label="Đến ngày"
              value={filters.to}
              onChange={(to) => patch({ to })}
              className={controlClass}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Loại</span>
            <select
              value={filters.kind}
              onChange={(event) => patch({ kind: event.target.value })}
              className={controlClass}
            >
              <option value="all">Tất cả SP</option>
              <option value="box">Chỉ hộp</option>
              <option value="other">Không phải hộp</option>
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Tìm SP</span>
            <input
              type="search"
              value={filters.q}
              onChange={(event) => patch({ q: event.target.value })}
              placeholder="Tên sản phẩm…"
              className={controlClass}
            />
          </label>
        </div>
      </div>

      {filtered.byDate.length ? (
        <ul className="max-h-[22rem] divide-y divide-outline-variant/25 overflow-y-auto">
          {filtered.byDate.map((day) => (
            <li key={day.date || 'no-date'} className="px-4 py-3 lg:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-on-surface">
                  {day.date ? isoToDmY(day.date) : 'Chưa có ngày ship/giao'}
                </p>
                <p className="text-[11px] text-outline">
                  {day.totalQuantity} SP
                  {day.boxQuantity > 0 ? ` · ${day.boxQuantity} hộp` : ''}
                </p>
              </div>
              <ul className="mt-2 space-y-1.5">
                {day.products.map((product) => (
                  <li
                    key={`${day.date}-${product.productId || product.productName}`}
                    className="flex min-w-0 items-center justify-between gap-2 text-sm"
                  >
                    <span className="min-w-0 truncate text-on-surface">
                      {product.productName}
                      {product.isBox ? (
                        <span className="ml-1.5 rounded bg-primary/10 px-1 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                          hộp
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-primary">
                      ×{product.quantity}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-outline lg:px-5">
          {hasFilters ? 'Không có sản phẩm khớp bộ lọc.' : 'Không còn sản phẩm cần làm.'}
        </p>
      )}
    </motion.section>
  )
}

function KpiCard({ icon, label, value, hint, accent = 'primary' }) {
  const accents = {
    primary: 'text-primary bg-surface-container-low',
    secondary: 'text-secondary bg-secondary-fixed/50',
    muted: 'text-on-surface-variant bg-surface-container',
  }

  return (
    <motion.div className="glass-card p-3.5 lg:p-5" variants={fadeUp} whileHover={{ y: -2 }}>
      <div className="flex items-center justify-between gap-2">
        <p className="label-caps text-[10px] text-on-surface-variant lg:text-xs">{label}</p>
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-xl lg:h-9 lg:w-9 ${accents[accent]}`}
        >
          <MaterialIcon name={icon} className="text-lg lg:text-xl" />
        </span>
      </div>
      <p className="font-display mt-2 text-lg leading-tight text-on-surface lg:mt-3 lg:text-3xl">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[10px] text-outline lg:mt-1 lg:text-xs">{hint}</p> : null}
    </motion.div>
  )
}

function DashboardPage() {
  const { data, isLoading, error } = useStatsOverview({ refreshInterval: 5 * 60_000 })
  const errorMessage = error?.message || ''
  const todayShip = data?.todayShip || []
  const pendingWork = data?.pendingWork || EMPTY_PENDING_WORK

  const maxRevenue = Math.max(...(data?.chartMonths?.map((m) => m.revenue) || [1]), 1)

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-outline-variant/20 bg-surface-container-lowest/70 px-4 py-3 backdrop-blur-xl lg:px-8 lg:py-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 lg:items-start lg:gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg text-primary lg:text-4xl">Tổng quan Boutique</h2>
            <p className="mt-0.5 hidden text-sm text-on-surface-variant lg:mt-1 lg:block">
              Dưới đây là thông tin hoạt động kinh doanh hoa handmade ngày hôm nay.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 lg:gap-2">
            <Link to="/admin/qr/new" className="btn-glass !px-3 !py-2 text-[10px] lg:!py-2.5 lg:text-xs">
              <MaterialIcon name="qr_code_2" className="text-lg" />
              <span className="hidden sm:inline">Tạo QR</span>
            </Link>
            <Link to="/admin/orders/new" className="btn-primary !px-3 !py-2 text-[10px] lg:!py-2.5 lg:text-xs">
              <MaterialIcon name="add" className="text-lg" />
              Tạo đơn
            </Link>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-8">
        {errorMessage ? (
          <p className="rounded-xl bg-error-container px-4 py-3 text-sm text-on-error-container">
            {errorMessage}
          </p>
        ) : null}

        {isLoading || !data ? (
          <p className="py-16 text-center text-sm text-on-surface-variant">Đang tải thống kê...</p>
        ) : (
          <>
            <motion.section
              className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:gap-4 xl:grid-cols-4"
              initial="hidden"
              animate="show"
              variants={staggerFast}
            >
              <KpiCard
                icon="qr_code_2"
                label="Giá trị đơn tạo hôm nay"
                value={formatMoney(data.today.revenue)}
                hint={`${data.today.orderCount} đơn`}
              />
              <KpiCard
                icon="local_shipping"
                label="Đơn chưa giao"
                value={String(data.pendingOrderCount ?? (data.pendingOrders || []).length).padStart(2, '0')}
                hint="Chưa giao / đang giao"
                accent="secondary"
              />
              <KpiCard
                icon="trending_up"
                label="Lãi gộp ước tính ngày"
                value={formatMoney(data.today.profit)}
                hint={`Đã thu: ${formatMoney(data.today.deposit)}`}
              />
              <KpiCard
                icon="account_balance_wallet"
                label="Thu − Chi tháng"
                value={formatMoney(data.month.cashBalance)}
                hint={`Thu ${formatMoney(data.month.cashIncome)} · Chi ${formatMoney(data.month.cashExpense)}`}
                accent="muted"
              />
            </motion.section>

            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:items-start lg:gap-6">
              <motion.section className="glass-card min-w-0 overflow-hidden lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1" initial="hidden" animate="show" variants={fadeUp}>
                <div className="bg-primary px-4 py-3 text-on-primary">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display min-w-0 text-base leading-tight lg:text-lg">Đơn cần giao hôm nay</h3>
                    <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-on-primary/20 px-1.5 text-xs font-bold">{todayShip.length}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                    <span className="text-on-primary/85">{isoToDmY(data.todayShipDate)}</span>
                    <Link to="/admin/manage" className="font-semibold text-on-primary underline underline-offset-4 hover:text-on-primary/75">Xem tất cả →</Link>
                  </div>
                </div>
                {todayShip.length ? (
                  <ul className="max-h-[32rem] divide-y divide-outline-variant/30 overflow-y-auto">
                    {todayShip.map((order) => {
                      const status = SHIPPING_STATUS_META[order.shippingStatus] ?? SHIPPING_STATUS_META.pending
                      const products = (order.items || []).map((item) => `${item.productName} ×${item.quantity || 1}`).join(', ')
                      return (
                        <li key={order.id} className="min-w-0">
                          <Link to={`/admin/orders/${order.id}`} className="block px-4 py-2.5 transition hover:bg-primary/5 focus-visible:bg-primary/5">
                            <div className="flex min-w-0 items-center justify-between gap-2">
                              <span className="min-w-0 truncate font-mono text-xs font-bold text-secondary">#{getInvoiceCode(order)}</span>
                              <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${status.className}`}>{status.label}</span>
                            </div>
                            <p className="mt-0.5 truncate text-sm font-bold text-primary">{order.customerName || 'Khách hàng'}</p>
                            <p className="truncate text-xs font-medium text-on-surface">{products || 'Chưa có sản phẩm'}</p>
                            {order.deliveryAddress ? <p className="truncate text-[11px] text-on-surface-variant">{order.deliveryAddress}</p> : null}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                ) : <p className="px-4 py-6 text-center text-sm font-medium text-primary">Hôm nay không có đơn cần giao.</p>}
              </motion.section>

              <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1 lg:gap-6">
            <PendingWorkSection pendingWork={pendingWork} todayIso={data.todayShipDate} />

            <motion.section
              className="grid gap-4 lg:grid-cols-2"
              initial="hidden"
              animate="show"
              variants={staggerFast}
            >
              <motion.div className="glass-card p-4 lg:p-5" variants={fadeUp}>
                <h3 className="font-display text-lg text-primary lg:text-xl">Tháng này</h3>
                <dl className="mt-4 grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                  <div>
                    <dt className="label-caps text-outline">Giá trị đơn tạo</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {formatMoney(data.month.revenue)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Số đơn</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {data.month.orderCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Lãi gộp ước tính</dt>
                    <dd className="mt-1 text-lg font-semibold text-primary">
                      {formatMoney(data.month.profit)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Đã thu của đơn tạo</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {formatMoney(data.month.deposit)}
                    </dd>
                  </div>
                </dl>
              </motion.div>

              <motion.div className="glass-card p-4 lg:p-5" variants={fadeUp}>
                <h3 className="font-display text-lg text-primary lg:text-xl">Năm nay</h3>
                <dl className="mt-4 grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                  <div>
                    <dt className="label-caps text-outline">Giá trị đơn tạo</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {formatMoney(data.year.revenue)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Số đơn</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {data.year.orderCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Lãi gộp ước tính</dt>
                    <dd className="mt-1 text-lg font-semibold text-primary">
                      {formatMoney(data.year.profit)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Đã thu của đơn tạo</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {formatMoney(data.year.deposit)}
                    </dd>
                  </div>
                </dl>
              </motion.div>
            </motion.section>

            <motion.section
              className="glass-card p-4 lg:p-5"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: easeOut, delay: 0.08 }}
            >
              <h3 className="font-display text-lg text-primary lg:text-xl">Giá trị đơn tạo 6 tháng gần nhất</h3>
              <div className="mt-3 flex h-36 items-end gap-1.5 lg:mt-4 lg:h-44 lg:gap-2">
                {data.chartMonths.map((month, index) => (
                  <div key={month.key} className="flex flex-1 flex-col items-center gap-1">
                    <motion.div
                      className="w-full origin-bottom rounded-t-xl bg-primary/75"
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.55, delay: 0.12 + index * 0.05, ease: easeOut }}
                      style={{
                        height: `${Math.max(4, (month.revenue / maxRevenue) * 100)}%`,
                      }}
                      title={formatMoney(month.revenue)}
                    />
                    <span className="text-[10px] text-outline">{month.label}</span>
                  </div>
                ))}
              </div>
            </motion.section>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="glass-card p-4 lg:p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg text-primary lg:text-xl">Hoạt động gần đây</h3>
                  <Link to="/admin/manage" className="label-caps text-primary hover:text-primary-container">
                    Xem tất cả →
                  </Link>
                </div>
                <ul className="mt-4 divide-y divide-surface-container">
                  {(data.pendingOrders || []).slice(0, 6).map((order) => {
                    const status = SHIPPING_STATUS_META[order.shippingStatus] ?? SHIPPING_STATUS_META.pending
                    return (
                      <li key={order.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-low text-primary">
                            <MaterialIcon name="shopping_bag" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-on-surface">
                              {order.customerName}
                            </p>
                            <p className="font-mono text-[10px] text-outline">
                              {getInvoiceCode(order)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${status.className}`}
                        >
                          {status.label}
                        </span>
                      </li>
                    )
                  })}
                  {(data.pendingOrders || []).length === 0 ? (
                    <li className="py-8 text-center text-sm text-outline">Không có đơn chờ</li>
                  ) : null}
                </ul>
              </section>

              <section className="glass-card p-4 lg:p-5">
                <h3 className="font-display text-lg text-primary lg:text-xl">Sản phẩm nổi bật</h3>
                <ul className="mt-4 space-y-3">
                  {(data.topProducts || []).slice(0, 5).map((product) => (
                    <li
                      key={product.productId || product.productName}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="truncate text-on-surface">
                        {product.productName}
                        <span className="ml-1 text-xs text-outline">×{product.quantity}</span>
                      </span>
                      <span className="shrink-0 font-semibold text-primary">
                        {formatMoney(product.revenue)}
                      </span>
                    </li>
                  ))}
                  {(data.topProducts || []).length === 0 ? (
                    <li className="py-8 text-center text-sm text-outline">Chưa có dữ liệu bán hàng</li>
                  ) : null}
                </ul>

                <div className="mt-5 flex items-center justify-between border-t border-outline-variant/20 pt-4">
                  <h3 className="text-sm font-semibold text-on-surface">Thu chi gần đây</h3>
                  <Link to="/admin/cashbook" className="label-caps text-primary">
                    Sổ quỹ
                  </Link>
                </div>
                <ul className="mt-2 space-y-2">
                  {(data.recentCash || []).slice(0, 5).map((entry) => (
                    <li key={entry.id} className="flex justify-between gap-2 text-sm">
                      <span className="truncate text-on-surface-variant">{entry.content}</span>
                      <span
                        className={
                          entry.type === 'income' ? 'font-medium text-primary' : 'font-medium text-secondary'
                        }
                      >
                        {entry.type === 'income' ? '+' : '−'}
                        {formatMoney(entry.amount)}
                      </span>
                    </li>
                  ))}
                </ul>

                <Link to="/admin/products" className="btn-glass mt-5 w-full">
                  Quản lý sản phẩm
                </Link>
              </section>
            </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default DashboardPage

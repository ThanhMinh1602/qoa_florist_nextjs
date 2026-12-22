import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import AdminPageHeader from '../components/AdminPageHeader'
import VtpBookingDialog from '../components/VtpBookingDialog'
import {
  AnimatedNumber, Button, Card, CardHeader, EmptyState, MiniBarChart, MoneyText, Segmented, SideSheet, Skeleton, StatusBadge, cx, formatCompactVnd,
} from '../../../components/ui'
import { useStatsOverview } from '../../../hooks/swr'
import { durations, easings } from '../../../lib/motion'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import PendingWorkPanel from '../dashboard/PendingWorkPanel'
import { taskListStagger } from '../dashboard/TaskCard'
import { CodCard, DraftCard, FailedCard, LateShipCard, LowStockCard, PendingWorkCard, ShipTodayCard, needsBooking, vnDay } from '../dashboard/TaskCards'
import { useCodMismatches, useDraftOrders, useFailedOrders, useLedgerTotals, useLowStock, vnMonthKey } from '../dashboard/useTodayBoard'

const EMPTY_PENDING_WORK = { totalQuantity: 0, boxQuantity: 0, addOnQuantity: 0, orderCount: 0, byDate: [] }
const EMPTY_SHIP = { today: [], tomorrow: [], late: [], counts: { today: 0, tomorrow: 0, late: 0 } }

const todayLabel = () => new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
const cellIn = { hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: { duration: durations.base, ease: easings.emphasized } } }

/** Một ô số liệu của dải KPI: nhãn nhỏ, số lớn (đếm chạy), chú thích. */
function Kpi({ label, value, money = false, hint, tone, href }) {
  const body = (
    <>
      <p className="text-dense text-warm-600">{label}</p>
      <p className={cx('mt-1 text-[1.625rem] font-semibold leading-none tracking-tight lg:text-[1.875rem]', tone)}>
        {value === undefined ? <Skeleton className="h-7 w-24" /> : value === null ? <span className="text-warm-500">—</span> : <AnimatedNumber value={value} money={money} />}
      </p>
      {hint ? <p className="mt-1.5 truncate text-caption text-warm-600">{hint}</p> : null}
    </>
  )
  const cls = 'block min-w-0 bg-surface-container-lowest px-4 py-3.5'
  return (
    <motion.div variants={cellIn} className="min-w-0">
      {href ? <a href={href} className={cx(cls, 'transition-colors hover:bg-warm-50')}>{body}</a> : <div className={cls}>{body}</div>}
    </motion.div>
  )
}

const ledgerValue = (ledger, key) => (ledger.data ? ledger.data[key] : ledger.error ? null : undefined)

function KpiStrip({ data, ledger, pendingBooking }) {
  const today = data.today
  return (
    <section aria-label="Số liệu nhanh">
      <motion.div
        initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
        className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line shadow-e1 md:grid-cols-3 xl:grid-cols-6"
      >
        <Kpi label="Doanh thu đơn đặt hôm nay" money value={today.revenue} hint={`${today.orderCount} đơn · lãi gộp ${formatCompactVnd(today.profit)}`} />
        <Kpi label="Đơn cần ship hôm nay" value={data.shipQueue?.counts?.today ?? data.todayShip?.length ?? 0} hint={`${data.pendingOrderCount ?? 0} đơn chưa giao xong`} href="#task-ship" />
        <Kpi label="Chưa lên đơn VTP" value={pendingBooking} tone={pendingBooking > 0 ? 'text-warning' : undefined} hint="Hôm nay + trễ, chưa có mã vận đơn" href="#task-ship" />
        <Kpi label="Ny nhận tháng này" money value={ledgerValue(ledger, 'netDeposit')} hint={ledger.error ? 'Không tải được sổ đơn' : 'Cọc ròng theo sổ đơn'} />
        <Kpi label="Hiếu nhận tháng này" money value={ledgerValue(ledger, 'appReceive')} hint={ledger.error ? 'Không tải được sổ đơn' : 'Thu về app (COD − ship thực tế)'} />
        <Kpi label="Thu − chi tháng này" money value={data.month.cashBalance} hint={<>Thu {formatCompactVnd(data.month.cashIncome)} · chi {formatCompactVnd(data.month.cashExpense)}</>} />
      </motion.div>
      <p className="mt-2 text-caption text-warm-600">
        Doanh thu là giá trị đơn tính theo ngày đặt; Sổ quỹ là tiền thực thu/chi theo ngày ghi sổ — hai số khác nhau là bình thường.
      </p>
    </section>
  )
}

function PeriodSummary({ data }) {
  const [period, setPeriod] = useState('month')
  const p = period === 'month' ? data.month : data.year
  const rows = [
    ['Doanh thu (theo ngày đặt)', <MoneyText key="r" value={p.revenue} />],
    ['Số đơn', <span key="c" className="font-num tabular-nums">{p.orderCount}</span>],
    ['Lãi gộp ước tính', <MoneyText key="p" value={p.profit} />],
    ['Đã thu của đơn đặt', <MoneyText key="d" value={p.deposit} />],
  ]
  return (
    <Card className="flex flex-col">
      <CardHeader title="Tổng kết" actions={<Segmented size="sm" label="Kỳ" value={period} onChange={setPeriod} options={[{ value: 'month', label: 'Tháng này' }, { value: 'year', label: 'Năm nay' }]} />} />
      <dl className="divide-y divide-line text-body">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <dt className="text-warm-600">{label}</dt>
            <dd className="font-semibold text-on-surface">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function RevenueChart({ months }) {
  const data = months.map((m) => ({ key: m.key, label: m.label.replace(/\/\d{4}$/, ''), values: [m.revenue, m.profit] }))
  return (
    <Card>
      <CardHeader title="Doanh thu 6 tháng gần nhất" subtitle="Giá trị đơn tính theo ngày đặt" actions={<Link to="/admin/reports" className="text-dense font-medium text-primary hover:underline">Xem báo cáo</Link>} />
      <MiniBarChart title="Doanh thu và lãi gộp 6 tháng gần nhất" series={['Doanh thu', 'Lãi gộp']} data={data} formatFull={(v) => `${Math.round(v).toLocaleString('vi-VN')}₫`} highlightLast />
    </Card>
  )
}

function RecentLists({ data }) {
  const pending = (data.pendingOrders || []).slice(0, 6)
  const top = (data.topProducts || []).slice(0, 5)
  const cash = (data.recentCash || []).slice(0, 5)
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card padding="none">
        <div className="px-4 pt-4 lg:px-5"><CardHeader title="Đơn chờ xử lý" actions={<Link to="/admin/manage" className="text-dense font-medium text-primary hover:underline">Xem tất cả</Link>} /></div>
        {pending.length ? (
          <ul className="divide-y divide-line">
            {pending.map((order) => (
              <li key={order.id}>
                <Link to={`/admin/orders/${order.id}`} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-warm-50 lg:px-5">
                  <span className="min-w-0"><span className="block truncate text-body font-medium text-on-surface">{order.customerName}</span><span className="block font-num text-caption text-warm-600">{getInvoiceCode(order)}</span></span>
                  <StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} />
                </Link>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon="task_alt" title="Không có đơn chờ" className="py-8" />}
      </Card>

      <Card>
        <CardHeader title="Sản phẩm nổi bật" actions={<Link to="/admin/products" className="text-dense font-medium text-primary hover:underline">Quản lý</Link>} />
        {top.length ? (
          <ul className="divide-y divide-line">
            {top.map((product) => (
              <li key={product.productId || product.productName} className="flex items-center justify-between gap-3 py-2 text-body">
                <span className="min-w-0 truncate text-on-surface">{product.productName}<span className="ml-1.5 font-num text-caption text-warm-600">×{product.quantity}</span></span>
                <MoneyText value={product.revenue} className="shrink-0 font-semibold" />
              </li>
            ))}
          </ul>
        ) : <EmptyState icon="bar_chart" title="Chưa có dữ liệu bán hàng" className="py-8" />}
      </Card>

      <Card>
        <CardHeader title="Thu chi gần đây" actions={<Link to="/admin/cashbook" className="text-dense font-medium text-primary hover:underline">Sổ quỹ</Link>} />
        {cash.length ? (
          <ul className="divide-y divide-line">
            {cash.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-body">
                <span className="min-w-0 truncate text-warm-700">{entry.content}</span>
                <MoneyText value={entry.type === 'income' ? entry.amount : -Math.abs(Number(entry.amount) || 0)} signed className={entry.type === 'income' ? 'shrink-0 font-medium text-success' : 'shrink-0 font-medium'} />
              </li>
            ))}
          </ul>
        ) : <EmptyState icon="payments" title="Chưa có thu chi nào" className="py-8" />}
      </Card>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải">
      <Skeleton className="h-24 w-full rounded-panel" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((key) => <Skeleton key={key} className="h-64 rounded-panel" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]"><Skeleton className="h-60 rounded-panel" /><Skeleton className="h-60 rounded-panel" /></div>
    </div>
  )
}

function DashboardPage() {
  const stats = useStatsOverview({ refreshInterval: 5 * 60_000 })
  const { data, isLoading, error, mutate: mutateStats } = stats
  const ledger = useLedgerTotals(vnMonthKey())
  const failed = useFailedOrders()
  const drafts = useDraftOrders()
  const cod = useCodMismatches()
  const lowStock = useLowStock()
  const [booking, setBooking] = useState(null) // { ids }
  const [workOpen, setWorkOpen] = useState(false)

  const pendingWork = data?.pendingWork || EMPTY_PENDING_WORK
  const shipQueue = useMemo(() => data?.shipQueue || { ...EMPTY_SHIP, today: data?.todayShip || [], counts: { today: data?.todayShip?.length || 0, tomorrow: 0, late: 0 } }, [data])
  const pendingBooking = useMemo(() => [...shipQueue.today, ...shipQueue.late].filter(needsBooking).length, [shipQueue])
  const todayIso = data?.todayShipDate
  const tomorrowIso = data?.tomorrowShipDate
  const onBook = (ids) => setBooking({ ids })
  const refreshAfterBooking = () => { mutateStats(); failed.mutate(); drafts.mutate(); ledger.mutate() }

  // Thẻ có việc (hoặc đang tải/lỗi) hiện trước; thẻ rỗng gom thành dòng "Đã ổn" ở dưới để mắt dừng vào chỗ cần làm.
  const tasks = data ? [
    { id: 'ship', always: true, count: shipQueue.counts.today, el: <ShipTodayCard key="ship" shipQueue={shipQueue} todayIso={todayIso} tomorrowIso={tomorrowIso} onBook={onBook} /> },
    { id: 'late', label: 'Không trễ ship', count: shipQueue.late.length, el: <LateShipCard key="late" orders={shipQueue.late} todayIso={todayIso} onBook={onBook} /> },
    { id: 'work', label: 'Không còn SP cần cắm', count: pendingWork.totalQuantity || 0, el: <PendingWorkCard key="work" pendingWork={pendingWork} onOpenDetail={() => setWorkOpen(true)} /> },
    { id: 'failed', label: 'Không có đơn thất bại/hoàn', query: failed, count: undefined, el: <FailedCard key="failed" query={failed} todayIso={todayIso} /> },
    { id: 'cod', label: 'Không lệch COD', query: cod, count: cod.data?.length, el: <CodCard key="cod" query={cod} /> },
    { id: 'draft', label: 'Không có đơn nháp VTP', query: drafts, count: drafts.data?.length, el: <DraftCard key="draft" query={drafts} onBook={onBook} /> },
    { id: 'stock', label: 'Kho ổn', query: lowStock, count: lowStock.data?.length, el: <LowStockCard key="stock" query={lowStock} /> },
  ] : []
  // FailedCard tự lọc 14 ngày nên báo count qua dữ liệu thô để quyết định ẩn/hiện (rỗng thật → vào "Đã ổn").
  const failedCutoff = todayIso ? new Date(Date.parse(todayIso) - 14 * 86_400_000).toISOString().slice(0, 10) : ''
  const failedRecent = (failed.data || []).filter((o) => vnDay(o.shipDate || o.orderDate) >= failedCutoff).length
  tasks.forEach((task) => { if (task.id === 'failed') task.count = failed.data ? failedRecent : undefined })
  const pendingQuery = (task) => task.query && !task.query.data && (task.query.isLoading || task.query.error)
  const visible = tasks.filter((task) => task.always || pendingQuery(task) || task.count > 0)
  const calm = tasks.filter((task) => !visible.includes(task))

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        bordered
        title="Hôm nay"
        subtitle={<span className="capitalize">{todayLabel()}</span>}
        actions={(
          <>
            <Button as={Link} to="/admin/qr/new" variant="secondary" icon="qr_code_2" aria-label="Tạo QR"><span className="hidden sm:inline">Tạo QR</span></Button>
            <Button as={Link} to="/admin/orders/new" icon="add">Tạo đơn</Button>
          </>
        )}
      />

      <div className="flex flex-1 flex-col gap-6 px-4 py-5 lg:px-6">
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">
            <span>{error.message || 'Không tải được số liệu.'}</span>
            <Button size="sm" variant="secondary" icon="refresh" onClick={() => mutateStats()}>Thử lại</Button>
          </div>
        ) : null}

        {isLoading || !data ? (
          error ? null : <DashboardSkeleton />
        ) : (
          <>
            <KpiStrip data={data} ledger={ledger} pendingBooking={pendingBooking} />

            <section aria-labelledby="tasks-title">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="tasks-title" className="text-title-sm font-semibold text-on-surface">Việc cần làm</h2>
                <p className="text-caption text-warm-600">Tự cập nhật mỗi 5 phút</p>
              </div>
              <motion.div variants={taskListStagger} initial="hidden" animate="show" className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visible.map((task) => task.el)}
              </motion.div>
              {calm.length ? (
                <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-dense text-warm-600" aria-label="Đã ổn">
                  {calm.map((task) => (
                    <li key={task.id} className="inline-flex items-center gap-1.5"><MaterialIcon name="check_circle" className="text-[1.05rem] text-success" />{task.label}</li>
                  ))}
                </ul>
              ) : null}
            </section>

            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <RevenueChart months={data.chartMonths} />
              <PeriodSummary data={data} />
            </div>

            <RecentLists data={data} />
          </>
        )}
      </div>

      <SideSheet open={workOpen} onClose={() => setWorkOpen(false)} title="Sản phẩm cần làm" description="Theo ngày ship, từ đơn chưa lên đơn." size="md">
        <PendingWorkPanel pendingWork={pendingWork} todayIso={todayIso} tomorrowIso={tomorrowIso} />
      </SideSheet>

      <VtpBookingDialog open={Boolean(booking)} mode="confirm" orderIds={booking?.ids || []} onClose={() => setBooking(null)} onDone={refreshAfterBooking} />
    </div>
  )
}

export default DashboardPage

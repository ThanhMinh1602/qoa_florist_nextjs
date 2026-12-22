import { useState } from 'react'
import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, Button, Segmented, StatusBadge } from '../../../components/ui'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { isoToDmY } from '../../../utils/dateFormat'
import { productStockTotal } from '../../../../lib/alert-rules'
import TaskCard, { TaskRow } from './TaskCard'
import { summarizeProductsByTypeColor, flattenPendingProducts } from './pendingWorkUtils'

const PREVIEW = 4

/** ISO instant → 'YYYY-MM-DD' theo lịch VN (ngày ship lưu 00:00 VN = 17:00 UTC hôm trước). */
export const vnDay = (iso) => (iso ? new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 10) : '')

const hasTracking = (order) => Boolean(String(order.shippingTrackingCode || '').trim())
/** Đơn chưa có mã VTP và chưa lên đơn: cần bấm "Lên đơn VTP". */
export const needsBooking = (order) => !hasTracking(order) && (order.shippingStatus || 'pending') === 'pending'
const isDraft = (order) => order.vtp?.mode === 'draft' && order.shippingStatus === 'booking'

function itemsText(order) {
  const items = Array.isArray(order.items) ? order.items : []
  if (!items.length) return 'Chưa có sản phẩm'
  return items.map((item) => `${item.productName || 'SP'}${item.color ? ` ${item.color}` : ''} ×${item.quantity || 1}`).join(' · ')
}

/** Mã vận đơn / trạng thái lên đơn của một đơn, một dòng. */
function VtpState({ order }) {
  if (isDraft(order)) return <Badge tone="info" dot>Đơn nháp</Badge>
  if (hasTracking(order)) {
    return <span className="inline-flex min-w-0 items-center gap-1.5"><span className="truncate font-num text-caption text-warm-700">{order.shippingTrackingCode}</span><StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} /></span>
  }
  if (needsBooking(order)) return <Badge tone="warning" dot>Chưa lên đơn</Badge>
  return <StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} />
}

/** Hàng đơn: tên + mã link tới đơn, dòng phụ SP, hành động bên phải. */
function OrderRow({ order, index, action, sub, extra }) {
  return (
    <TaskRow index={index}>
      <div className="flex items-center gap-2 px-4 py-2 transition-colors hover:bg-warm-50">
        <Link to={`/admin/orders/${order.id}`} className="block min-w-0 flex-1 rounded-item outline-offset-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 font-num text-caption font-semibold text-accent">#{getInvoiceCode(order)}</span>
            <span className="truncate text-body font-medium text-on-surface">{order.customerName || 'Khách hàng'}</span>
            {extra}
          </span>
          <span className="mt-0.5 block truncate text-caption text-warm-600">{sub ?? itemsText(order)}</span>
          <span className="mt-1 block"><VtpState order={order} /></span>
        </Link>
        {action}
      </div>
    </TaskRow>
  )
}

function MoreToggle({ total, expanded, onToggle }) {
  if (total <= PREVIEW) return null
  return (
    <button type="button" onClick={onToggle} className="flex w-full items-center justify-center gap-1 border-t border-line py-2 text-dense font-medium text-primary transition-colors hover:bg-warm-50">
      {expanded ? 'Thu gọn' : `Xem thêm ${total - PREVIEW} đơn`}
      <MaterialIcon name={expanded ? 'expand_less' : 'expand_more'} className="text-[1.1rem]" />
    </button>
  )
}

function List({ children }) {
  return <ul className="max-h-[26rem] divide-y divide-line overflow-y-auto" data-scroll-lock-scrollable>{children}</ul>
}

function Calm({ text }) {
  return (
    <p className="flex items-center gap-2 px-4 pb-4 text-dense text-warm-600">
      <MaterialIcon name="check_circle" className="text-[1.1rem] text-success" />
      {text}
    </p>
  )
}

function BookButton({ order, onBook, label = 'Lên đơn VTP' }) {
  return <Button size="sm" icon="local_shipping" onClick={() => onBook([order.id])} aria-label={`${label} cho đơn ${getInvoiceCode(order)}`}>{label}</Button>
}

/** Ship hôm nay / ngày mai: trạng thái VTP, nút lên đơn một chạm. */
export function ShipTodayCard({ shipQueue, todayIso, tomorrowIso, onBook }) {
  const [tab, setTab] = useState('today')
  const [expanded, setExpanded] = useState(false)
  const counts = shipQueue.counts
  const orders = shipQueue[tab] || []
  const shown = expanded ? orders : orders.slice(0, PREVIEW)
  const bookable = orders.filter(needsBooking)
  return (
    <TaskCard
      id="task-ship"
      icon="local_shipping"
      tone="warning"
      title="Ship hôm nay"
      hint={tab === 'today' ? isoToDmY(todayIso) : `Ngày mai ${isoToDmY(tomorrowIso)}`}
      count={counts.today}
      headerExtra={(
        <Segmented size="sm" label="Ngày ship" value={tab} onChange={(next) => { setTab(next); setExpanded(false) }}
          options={[{ value: 'today', label: 'Hôm nay', count: counts.today }, { value: 'tomorrow', label: 'Ngày mai', count: counts.tomorrow }]} />
      )}
      footer={(
        <>
          {bookable.length ? <Button size="sm" icon="bolt" onClick={() => onBook(bookable.map((o) => o.id))}>Lên đơn {bookable.length} đơn chưa có mã</Button> : null}
          <Button as={Link} to="/admin/manage" size="sm" variant="ghost" className="ml-auto">Tất cả đơn</Button>
        </>
      )}
    >
      {orders.length ? (
        <>
          <List>{shown.map((order, index) => <OrderRow key={order.id} order={order} index={index} action={needsBooking(order) ? <BookButton order={order} onBook={onBook} /> : null} />)}</List>
          <MoreToggle total={orders.length} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
        </>
      ) : <Calm text={tab === 'today' ? 'Hôm nay không có đơn cần giao.' : 'Ngày mai không có đơn cần giao.'} />}
    </TaskCard>
  )
}

/** Trễ ngày ship (đơn chưa kết thúc, ngày ship đã qua). */
export function LateShipCard({ orders, todayIso, onBook }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? orders : orders.slice(0, PREVIEW)
  const daysLate = (order) => {
    const ship = vnDay(order.shipDate)
    return ship ? Math.max(1, Math.round((Date.parse(todayIso) - Date.parse(ship)) / 86_400_000)) : null
  }
  return (
    <TaskCard id="task-late" icon="schedule" tone="danger" title="Trễ ship" hint="Quá ngày ship mà chưa giao xong" count={orders.length}
      footer={<Button as={Link} to="/admin/manage" size="sm" variant="ghost" className="ml-auto">Mở danh sách đơn</Button>}>
      {orders.length ? (
        <>
          <List>
            {shown.map((order, index) => (
              <OrderRow key={order.id} order={order} index={index}
                extra={daysLate(order) ? <span className="shrink-0 font-num text-caption font-semibold text-danger">trễ {daysLate(order)} ngày</span> : null}
                action={needsBooking(order) ? <BookButton order={order} onBook={onBook} /> : null} />
            ))}
          </List>
          <MoreToggle total={orders.length} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
        </>
      ) : <Calm text="Không có đơn trễ ngày ship." />}
    </TaskCard>
  )
}

/** Cần cắm: tóm tắt loại + màu theo ngày gần nhất, mở panel đầy đủ ở SideSheet. */
export function PendingWorkCard({ pendingWork, onOpenDetail }) {
  const summary = summarizeProductsByTypeColor(flattenPendingProducts(pendingWork.byDate)).slice(0, 8)
  return (
    <TaskCard id="task-work" icon="handyman" tone="brand" title="Cần cắm" hint={`${pendingWork.orderCount || 0} đơn${pendingWork.boxQuantity ? ` · ${pendingWork.boxQuantity} hộp` : ''} · tính từ đơn chưa lên đơn`} count={pendingWork.totalQuantity || 0}
      footer={<Button size="sm" variant="secondary" icon="list_alt" onClick={onOpenDetail}>Chi tiết theo ngày</Button>}>
      {summary.length ? (
        <ul className="flex flex-wrap gap-1.5 px-4 pb-3.5">
          {summary.map((item, index) => (
            <TaskRow key={`${item.productName}||${item.color}`} index={index} className="max-w-full">
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-item border border-line bg-warm-50 px-2 py-1 text-dense">
                {item.isBox ? <span className="shrink-0 rounded-[4px] bg-primary px-1 text-caption font-semibold text-on-primary">hộp</span> : null}
                <span className="truncate font-medium text-on-surface">{item.productName}</span>
                {item.color ? <span className="shrink-0 text-warm-600">{item.color}</span> : null}
                <span className="shrink-0 font-num font-semibold text-primary">×{item.quantity}</span>
              </span>
            </TaskRow>
          ))}
        </ul>
      ) : <Calm text="Không còn sản phẩm cần làm." />}
    </TaskCard>
  )
}

/** Giao thất bại / hoàn hàng (VTP) trong 14 ngày gần đây. */
export function FailedCard({ query, todayIso }) {
  const { data, error, isLoading, mutate } = query
  const cutoff = new Date(Date.parse(todayIso) - 14 * 86_400_000).toISOString().slice(0, 10)
  const orders = (data || []).filter((o) => vnDay(o.shipDate || o.orderDate) >= cutoff)
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? orders : orders.slice(0, PREVIEW)
  return (
    <TaskCard id="task-failed" icon="assignment_return" tone="danger" title="Giao thất bại / hoàn" hint="VTP báo trong 14 ngày gần đây" count={orders.length} loading={isLoading && !data} error={error && !data} onRetry={() => mutate()}
      footer={<Button as={Link} to="/admin/manage?shippingStatus=delivery_failed,returned" size="sm" variant="ghost" className="ml-auto">Mở danh sách</Button>}>
      {orders.length ? (
        <>
          <List>{shown.map((order, index) => <OrderRow key={order.id} order={order} index={index} extra={<StatusBadge kind="shipping" value={order.shippingStatus} />} sub={`${order.deliveryRecipientName || order.customerName || ''} · ${itemsText(order)}`} />)}</List>
          <MoreToggle total={orders.length} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
        </>
      ) : <Calm text="Không có đơn thất bại hoặc hoàn." />}
    </TaskCard>
  )
}

/** Cảnh báo COD lệch từ VTP (thông báo chưa đọc). */
export function CodCard({ query }) {
  const { data, error, isLoading, mutate } = query
  const list = data || []
  return (
    <TaskCard id="task-cod" icon="price_change" tone="rose" title="Lệch COD" hint="VTP thu hộ khác số tiền trên đơn" count={list.length} loading={isLoading && !data} error={error && !data} onRetry={() => mutate()}
      footer={<Button as={Link} to="/admin/ledger?import=vtp" size="sm" variant="ghost" className="ml-auto">Đối soát VTP</Button>}>
      {list.length ? (
        <List>
          {list.slice(0, 6).map((n, index) => (
            <TaskRow key={n.id} index={index}>
              <Link to={`/admin/orders/${n.referenceId}`} className="block px-4 py-2 transition-colors hover:bg-warm-50">
                <span className="block text-body font-medium text-on-surface">{String(n.body || n.title)}</span>
              </Link>
            </TaskRow>
          ))}
        </List>
      ) : <Calm text="Không có đơn lệch COD." />}
    </TaskCard>
  )
}

/** Đơn nháp VTP: đã lưu trên web, chưa gửi — bấm để tạo đơn thật. */
export function DraftCard({ query, onBook }) {
  const { data, error, isLoading, mutate } = query
  const orders = data || []
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? orders : orders.slice(0, PREVIEW)
  return (
    <TaskCard id="task-draft" icon="drafts" tone="info" title="Đơn nháp VTP" hint="Mới lưu trên web, chưa gửi Viettel Post" count={orders.length} loading={isLoading && !data} error={error && !data} onRetry={() => mutate()}
      footer={orders.length ? <Button size="sm" icon="bolt" onClick={() => onBook(orders.map((o) => o.id))}>Lên đơn thật {orders.length} đơn</Button> : null}>
      {orders.length ? (
        <>
          <List>{shown.map((order, index) => <OrderRow key={order.id} order={order} index={index} action={<BookButton order={order} onBook={onBook} label="Lên đơn thật" />} />)}</List>
          <MoreToggle total={orders.length} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
        </>
      ) : <Calm text="Không có đơn nháp." />}
    </TaskCard>
  )
}

/** Sắp hết / âm kho (cùng quy tắc với chuông cảnh báo). */
export function LowStockCard({ query }) {
  const { data, error, isLoading, mutate } = query
  const products = data || []
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? products : products.slice(0, 5)
  return (
    <TaskCard id="task-stock" icon="inventory" tone="warning" title="Sắp hết / âm kho" hint="Tồn dưới ngưỡng báo hoặc âm" count={products.length} loading={isLoading && !data} error={error && !data} onRetry={() => mutate()}
      footer={<Button as={Link} to="/admin/products/inventory" size="sm" variant="ghost" className="ml-auto">Tồn kho & ưu tiên</Button>}>
      {products.length ? (
        <>
          <List>
            {shown.map((product, index) => {
              const stock = productStockTotal(product)
              return (
                <TaskRow key={product.id} index={index}>
                  <Link to={`/admin/products/${product.id}`} className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-warm-50">
                    <span className="min-w-0 flex-1 truncate text-body font-medium text-on-surface">{product.name}</span>
                    <span className="shrink-0 text-right">
                      <span className={`block font-num text-body font-semibold ${stock < 0 ? 'text-danger' : 'text-warning'}`}>{stock}</span>
                      <span className="block text-caption text-warm-600">ngưỡng {Number(product.minStock) || 0}</span>
                    </span>
                  </Link>
                </TaskRow>
              )
            })}
          </List>
          <MoreToggle total={products.length} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
        </>
      ) : <Calm text="Kho ổn." />}
    </TaskCard>
  )
}


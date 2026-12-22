import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { checkTrackingDuplicatesApi } from '../../../../api/customRequestsApi'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Button, EmptyState, Select, StatusBadge, Tabs, useToast } from '../../../../components/ui'
import { PAYMENT_STATUS_OPTIONS, SHIPPING_PROVIDERS, SHIPPING_STATUS_OPTIONS } from '../../../../constants/customRequestDefaults'
import { ORDER_STATUS_OPTIONS } from '../../../../constants/orderStatus'
import { copyText } from '../../../../utils/copyText'
import { normalizeTrackingCode } from '../../../../utils/trackingCode'
import { durations, easings } from '../../../../lib/motion'
import OrderHistoryTimeline from './OrderHistoryTimeline'
import VtpTimeline from '../VtpTimeline'

export const ORDER_TABS = [
  { value: 'detail', label: 'Chi tiết' },
  { value: 'history', label: 'Lịch sử' },
  { value: 'shipping', label: 'Vận chuyển' },
]

/** Ba ô đổi nhanh trạng thái giao / làm hàng / thanh toán. */
export function OrderStatusControls({ request, busy, onChange }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Select label="Giao hàng" value={request.shippingStatus || 'pending'} disabled={busy} options={SHIPPING_STATUS_OPTIONS} onChange={(event) => onChange({ shippingStatus: event.target.value })} />
      <Select label="Làm hàng" value={request.status === 'reviewed' ? 'arranging' : request.status || 'pending'} disabled={busy} options={ORDER_STATUS_OPTIONS} onChange={(event) => onChange({ status: event.target.value })} />
      <Select label="Thanh toán" value={request.paymentStatus || 'unpaid'} disabled={busy} options={PAYMENT_STATUS_OPTIONS} onChange={(event) => onChange({ paymentStatus: event.target.value })} />
    </div>
  )
}

/** Mã vận đơn + cảnh báo trùng + hành trình Viettel Post. */
export function OrderShippingTab({ request, onBook }) {
  const toast = useToast()
  const [duplicates, setDuplicates] = useState([])
  const code = normalizeTrackingCode(request.shippingTrackingCode)
  const providerLabel = SHIPPING_PROVIDERS.find((item) => item.id === request.shippingProvider)?.label

  useEffect(() => {
    setDuplicates([])
    if (!code) return undefined
    let alive = true
    checkTrackingDuplicatesApi(code, { excludeId: request.id })
      .then((result) => alive && setDuplicates(Array.isArray(result?.data) ? result.data : []))
      .catch(() => alive && setDuplicates([]))
    return () => { alive = false }
  }, [code, request.id])

  if (!code) {
    const canBook = ['pending', 'booking'].includes(request.shippingStatus || 'pending')
    return (
      <EmptyState
        icon="qr_code_2"
        title="Chưa có mã vận đơn"
        description="Lên đơn Viettel Post để lấy mã, hoặc nhập mã thủ công khi sửa đơn."
        action={canBook && onBook ? (
          <div className="flex flex-wrap justify-center gap-2">
            <Button icon="local_shipping" onClick={() => onBook('confirm')}>Lên đơn VTP</Button>
            <Button variant="secondary" icon="edit_note" onClick={() => onBook('draft')}>Lên đơn nháp</Button>
          </div>
        ) : null}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-panel border border-line bg-warm-50 p-3">
        <div className="min-w-0 flex-1">
          <p className="text-caption text-warm-600">Mã vận đơn{providerLabel ? ` · ${providerLabel}` : ''}</p>
          <p className="mt-0.5 break-all font-num text-title-sm font-semibold text-on-surface">{code}</p>
        </div>
        <StatusBadge kind="shipping" value={request.shippingStatus || 'pending'} />
        <Button
          variant="secondary"
          size="sm"
          icon="content_copy"
          onClick={async () => (await copyText(code)) ? toast.success('Đã sao chép mã vận đơn') : toast.error('Không sao chép được', { description: 'Kiểm tra quyền clipboard của trình duyệt.' })}
        >
          Sao chép
        </Button>
      </div>
      <AnimatePresence initial={false}>
        {duplicates.length ? (
          <motion.div
            key="dup"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: durations.base, ease: easings.standard }}
            className="overflow-hidden"
            role="alert"
          >
            <div className="rounded-panel border border-danger-line bg-danger-soft px-3 py-2.5 text-dense text-danger">
              <p className="flex items-center gap-1.5 font-semibold"><MaterialIcon name="warning" className="text-[1.1rem]" />Mã này đang dùng ở {duplicates.length} đơn khác</p>
              <ul className="mt-1 space-y-0.5">
                {duplicates.slice(0, 5).map((order) => (
                  <li key={order.id}>
                    <Link to={`/admin/orders/${order.id}`} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">{order.invoiceCode || order.id}</Link>
                    {order.customerName ? <span className="text-danger/80"> — {order.customerName}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <VtpTimeline orderId={request.id} trackingCode={request.shippingTrackingCode} />
    </div>
  )
}

/**
 * Tab Chi tiết / Lịch sử / Vận chuyển dùng chung cho SideSheet và trang chi tiết.
 * `detail` = nội dung tab Chi tiết (render theo ngữ cảnh). `reloadKey` đổi → tải lại lịch sử. `locked` = chỉ hiện Chi tiết.
 */
function OrderTabsPanel({ request, detail, onBook, reloadKey = 0, tab: tabProp, onTabChange, locked = false }) {
  const [innerTab, setInnerTab] = useState('detail')
  const tab = locked ? 'detail' : tabProp ?? innerTab
  const setTab = onTabChange ?? setInnerTab
  // locked (đang sửa đơn): chỉ hiện Chi tiết để không mất dữ liệu đang nhập khi đổi tab.
  if (locked) return <div>{detail}</div>
  return (
    <div>
      <Tabs items={ORDER_TABS} value={tab} onChange={setTab} label="Thông tin đơn" className="mb-4" />
      <motion.div key={tab} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: durations.base, ease: easings.emphasized }}>
        {tab === 'detail' ? detail : null}
        {tab === 'history' ? <OrderHistoryTimeline orderId={request.id} reloadKey={reloadKey} /> : null}
        {tab === 'shipping' ? <OrderShippingTab request={request} onBook={onBook} /> : null}
      </motion.div>
    </div>
  )
}

export default OrderTabsPanel

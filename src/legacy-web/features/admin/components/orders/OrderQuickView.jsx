import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchCustomRequestByIdApi } from '../../../../api/notificationsApi'
import { Badge, Button, DropdownMenu, EmptyState, IconButton, SideSheet, Skeleton, useToast } from '../../../../components/ui'
import { buildCustomerOrderSummary } from '../../../../utils/customerOrderSummary'
import { buildUnifiedManageItems } from '../../../../utils/buildUnifiedManageItems'
import { copyText } from '../../../../utils/copyText'
import { getInvoiceCode } from '../../../../utils/invoiceCode'
import { openZaloChatWithCustomer } from '../../../../utils/zalo'
import { openVtpLabels } from '../../../../api/vtpApi'
import OrderDetailContent from '../OrderDetailContent'
import OrderTabsPanel, { OrderStatusControls } from './OrderTabsPanel'

/**
 * Xem nhanh đơn trong SideSheet (?sheet=<id>): Chi tiết · Lịch sử · Vận chuyển.
 * Đổi trạng thái đi qua applyUpdate của trang (cùng luồng 409 kho âm / màu lạ).
 */
function OrderQuickView({ orderId, onClose, applyUpdate, onChanged, onBook, onDelete, refreshKey = 0 }) {
  const navigate = useNavigate()
  const toast = useToast()
  const open = Boolean(orderId)
  const [request, setRequest] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('detail')
  const [historyKey, setHistoryKey] = useState(0)

  const load = useCallback(async () => {
    if (!orderId) return
    setLoading(true)
    setError('')
    try {
      const result = await fetchCustomRequestByIdApi(orderId)
      if (!result.data) throw new Error('Không tìm thấy đơn.')
      setRequest(result.data)
    } catch (err) {
      setRequest(null)
      setError(err.message || 'Không tải được đơn.')
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    // Giữ nội dung cũ khi đóng để sheet trượt ra không bị trống; chỉ reset khi mở đơn khác.
    if (!orderId) return
    setTab('detail')
    setRequest((current) => (current?.id === orderId ? current : null))
  }, [orderId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const changed = (next) => {
    setRequest(next)
    setHistoryKey((key) => key + 1)
    onChanged?.(next)
  }

  async function quickChange(set) {
    if (!request) return
    setBusy(true)
    try {
      const { updated } = await applyUpdate([request.id], set)
      if (updated[request.id]) changed(updated[request.id])
    } finally {
      setBusy(false)
    }
  }

  async function copyConfirmation() {
    const order = buildUnifiedManageItems([request])[0]
    const ok = order ? await copyText(buildCustomerOrderSummary(order)) : false
    if (ok) toast.success('Đã sao chép xác nhận đơn')
    else toast.error('Không sao chép được', { description: 'Kiểm tra quyền clipboard của trình duyệt.' })
  }

  async function printLabel() {
    try {
      const { skipped } = await openVtpLabels([request.id])
      if (skipped) toast.info('Đơn chưa có mã vận đơn nên không in được tem')
    } catch (err) {
      toast.error('Không in được tem VTP', { description: err.message })
    }
  }

  const code = request ? getInvoiceCode(request) : ''
  const hasTracking = Boolean(request?.shippingTrackingCode)
  const menu = request
    ? [
        { label: 'Sửa đơn', icon: 'edit', onSelect: () => navigate(`/admin/orders/${request.id}?edit=1`) },
        { label: 'Sao chép xác nhận đơn', icon: 'content_copy', onSelect: () => void copyConfirmation() },
        ...(request.customerPhone ? [{ label: 'Chat Zalo khách', icon: 'chat', onSelect: () => openZaloChatWithCustomer(request) }] : []),
        { type: 'separator' },
        ...(!hasTracking ? [{ label: 'Lên đơn VTP', icon: 'local_shipping', onSelect: () => onBook?.([request.id], 'confirm') }, { label: 'Lên đơn nháp', icon: 'edit_note', onSelect: () => onBook?.([request.id], 'draft') }] : []),
        ...(hasTracking ? [{ label: 'In tem VTP', icon: 'print', onSelect: () => void printLabel() }] : []),
        { type: 'separator' },
        { label: 'Chuyển vào thùng rác', icon: 'delete', danger: true, onSelect: () => onDelete?.(request) },
      ]
    : []

  return (
    <SideSheet
      open={open}
      onClose={onClose}
      size="md"
      title={request ? `Đơn ${code}` : 'Chi tiết đơn'}
      description={request ? [request.customerName, request.customerPhone].filter(Boolean).join(' · ') : undefined}
      actions={request ? (
        <>
          <IconButton icon="open_in_full" label="Mở trang đầy đủ" size="sm" onClick={() => navigate(`/admin/orders/${request.id}`)} />
          {/* Esc trong menu chỉ đóng menu, không đóng cả sheet (sự kiện React nổi lên qua portal) */}
          <span onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()}>
            <DropdownMenu label="Thao tác đơn" align="end" items={menu} trigger={(props) => <IconButton icon="more_horiz" label="Thao tác khác" size="sm" {...props} />} />
          </span>
        </>
      ) : null}
      footer={request ? (
        <>
          <Button variant="secondary" icon="open_in_full" onClick={() => navigate(`/admin/orders/${request.id}`)}>Trang đầy đủ</Button>
          <Button icon="edit" onClick={() => navigate(`/admin/orders/${request.id}?edit=1`)}>Sửa đơn</Button>
        </>
      ) : null}
    >
      {loading && !request ? (
        <div className="space-y-4" aria-busy="true" aria-label="Đang tải đơn">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : error && !request ? (
        <EmptyState icon="error" title="Không mở được đơn" description={error} action={<Button variant="secondary" onClick={() => void load()}>Thử lại</Button>} />
      ) : request ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {request.monthEndChecked ? <Badge tone="success" dot>Đã check cuối tháng</Badge> : <Badge tone="warning" dot>Chưa check cuối tháng</Badge>}
          </div>
          <OrderStatusControls request={request} busy={busy} onChange={(set) => void quickChange(set)} />
          <OrderTabsPanel
            request={request}
            tab={tab}
            onTabChange={setTab}
            reloadKey={historyKey}
            onBook={(mode) => onBook?.([request.id], mode)}
            detail={<OrderDetailContent compact request={request} isEditing={false} onUpdated={changed} />}
          />
        </div>
      ) : null}
    </SideSheet>
  )
}

export default OrderQuickView

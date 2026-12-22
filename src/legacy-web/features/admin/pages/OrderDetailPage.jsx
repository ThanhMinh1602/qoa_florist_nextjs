import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { fetchCustomRequestByIdApi } from '../../../api/notificationsApi'
import { cancelVtpOrdersApi, confirmVtpOrdersApi, openVtpLabels } from '../../../api/vtpApi'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, Button, Card, DropdownMenu, EmptyState, IconButton, Skeleton, StatusBadge, useToast } from '../../../components/ui'
import { durations, easings } from '../../../lib/motion'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { openZaloChatWithCustomer } from '../../../utils/zalo'
import { useAdminBreadcrumbs } from '../layouts/AdminShellContext'
import OrderDetailContent from '../components/OrderDetailContent'
import RequestExportButton from '../components/RequestExportButton'
import VtpBookingDialog from '../components/VtpBookingDialog'
import { useConfirmModal } from '../components/orders/ConfirmModal'
import OrderTabsPanel, { OrderStatusControls } from '../components/orders/OrderTabsPanel'
import { useOrderUpdates } from '../components/orders/useOrderUpdates'

const VALID_TABS = ['detail', 'history', 'shipping']

function OrderDetailPage() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const { confirm, confirmDialog } = useConfirmModal()
  const contentRef = useRef(null)

  const editFromQuery = searchParams.get('edit') === '1'
  const tabParam = searchParams.get('tab')
  const tab = VALID_TABS.includes(tabParam) ? tabParam : 'detail'
  const [isEditing, setIsEditing] = useState(editFromQuery)
  const [request, setRequest] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [vtpMode, setVtpMode] = useState(null)
  const [historyKey, setHistoryKey] = useState(0)

  useEffect(() => {
    if (editFromQuery) setIsEditing(true)
  }, [editFromQuery, orderId])

  const code = request ? getInvoiceCode(request) : ''
  useAdminBreadcrumbs(request ? [{ label: 'Đơn hàng', to: '/admin/manage' }, { label: code }] : null)

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setIsLoading(true)
    setLoadError('')
    try {
      const result = await fetchCustomRequestByIdApi(orderId)
      if (!result.data) throw new Error('Không tìm thấy đơn.')
      setRequest(result.data)
      setHistoryKey((key) => key + 1)
    } catch (err) {
      setLoadError(err.message || 'Không tải được đơn.')
    } finally {
      setIsLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    void load()
  }, [load])

  const { applyUpdate, resultDialog } = useOrderUpdates({ labelOf: () => code || orderId })

  function setTab(next) {
    const params = new URLSearchParams(searchParams)
    if (next === 'detail') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  function setEditQuery(on) {
    const params = new URLSearchParams(searchParams)
    if (on) params.set('edit', '1')
    else params.delete('edit')
    setSearchParams(params, { replace: true })
  }

  function enterEdit() {
    setTab('detail')
    setIsEditing(true)
    setEditQuery(true)
  }

  function exitEdit() {
    setIsEditing(false)
    setEditQuery(false)
  }

  function handleCancel() {
    contentRef.current?.revert()
    exitEdit()
  }

  async function handleSave() {
    if (!contentRef.current?.save) return
    setIsSaving(true)
    try {
      const updated = await contentRef.current.save()
      if (updated) {
        exitEdit()
        setHistoryKey((key) => key + 1)
        toast.success('Đã lưu đơn')
      }
    } finally {
      setIsSaving(false)
    }
  }

  async function quickChange(set) {
    setBusy(true)
    try {
      const { updated } = await applyUpdate([request.id], set)
      if (updated[request.id]) {
        setRequest(updated[request.id])
        setHistoryKey((key) => key + 1)
      }
    } finally {
      setBusy(false)
    }
  }

  /** Duyệt / hủy / in tem VTP; thành công thì tải lại đơn. */
  async function runVtp(action, failTitle, successTitle) {
    setBusy(true)
    try {
      if (action === 'print') {
        const { skipped } = await openVtpLabels([request.id])
        if (skipped) toast.info('Đơn chưa có mã vận đơn nên không in được tem')
      } else {
        const [result] = (await (action === 'confirm' ? confirmVtpOrdersApi([request.id]) : cancelVtpOrdersApi([request.id]))).data
        if (!result.ok) throw new Error(result.message)
        await load({ quiet: true })
        if (successTitle) toast.success(successTitle)
      }
    } catch (err) {
      toast.error(failTitle, { description: err.message || 'Thử lại sau.' })
    } finally {
      setBusy(false)
    }
  }

  const hasTracking = Boolean(request?.shippingTrackingCode)
  const vtpDraft = !hasTracking && request?.vtp?.mode === 'draft' && request?.shippingStatus === 'booking'
  const vtpCancellable = vtpDraft || (hasTracking && ['booking', 'booked'].includes(request?.shippingStatus))

  async function handleVtpCancel() {
    const ok = await confirm({
      title: vtpDraft ? 'Hủy đơn nháp' : 'Hủy đơn VTP',
      message: vtpDraft ? 'Bỏ đơn nháp (chưa gửi VTP)?' : 'Hủy đơn trên Viettel Post và trả kho? Có thể lên đơn lại sau.',
      confirmLabel: vtpDraft ? 'Hủy đơn nháp' : 'Hủy đơn VTP',
      cancelLabel: 'Giữ lại',
      danger: true,
    })
    if (ok) await runVtp('cancel', 'Không hủy được đơn VTP', vtpDraft ? 'Đã hủy đơn nháp' : 'Đã hủy đơn VTP')
  }

  const menuItems = request
    ? [
        ...(request.customerPhone ? [{ label: 'Chat Zalo khách', icon: 'chat', onSelect: () => openZaloChatWithCustomer(request) }] : []),
        ...(!hasTracking && ['pending', 'booking'].includes(request.shippingStatus) && !vtpDraft
          ? [
              { label: 'Lên đơn VTP', icon: 'local_shipping', onSelect: () => setVtpMode('confirm') },
              { label: 'Lên đơn nháp', icon: 'edit_note', onSelect: () => setVtpMode('draft') },
            ]
          : []),
        ...(vtpDraft ? [{ label: 'Gửi đơn nháp lên VTP', icon: 'task_alt', onSelect: () => void runVtp('confirm', 'Không gửi được đơn lên VTP', 'Đã gửi đơn lên VTP') }] : []),
        ...(hasTracking ? [{ label: 'In tem VTP', icon: 'print', onSelect: () => void runVtp('print', 'Không in được tem') }] : []),
        ...(vtpCancellable ? [{ type: 'separator' }, { label: vtpDraft ? 'Hủy đơn nháp' : 'Hủy đơn VTP', icon: 'cancel', danger: true, onSelect: () => void handleVtpCancel() }] : []),
      ]
    : []

  const editActions = isEditing ? (
    <>
      <Button variant="secondary" onClick={handleCancel} disabled={isSaving}>Hủy</Button>
      <Button onClick={() => void handleSave()} loading={isSaving} icon="check">{isSaving ? 'Đang lưu…' : 'Lưu'}</Button>
    </>
  ) : (
    <Button icon="edit" onClick={enterEdit}>Sửa đơn</Button>
  )

  if (isLoading) {
    return (
      <div className="space-y-4 px-4 py-5 lg:px-6" aria-busy="true" aria-label="Đang tải đơn">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 w-full rounded-panel" />
        <Skeleton className="h-72 w-full rounded-panel" />
      </div>
    )
  }

  if (loadError || !request) {
    return (
      <div className="px-4 py-10 lg:px-6">
        <EmptyState
          icon="receipt_long"
          title="Không mở được đơn"
          description={loadError || 'Không tìm thấy đơn.'}
          action={
            <div className="flex gap-2">
              <Button variant="secondary" icon="refresh" onClick={() => void load()}>Thử lại</Button>
              <Button onClick={() => navigate('/admin/manage')}>Về danh sách</Button>
            </div>
          }
        />
      </div>
    )
  }

  return (
    <div className="min-h-full w-full bg-background pb-[calc(var(--admin-bottom-nav-offset)+5rem)] lg:pb-8">
      <motion.header
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: durations.base, ease: easings.emphasized }}
        className="space-y-3 px-4 pt-5 lg:px-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2">
            <IconButton icon="arrow_back" label="Về danh sách đơn" variant="secondary" size="sm" className="mt-1" onClick={() => navigate('/admin/manage')} />
            <div className="min-w-0">
              <h1 className="truncate text-heading font-semibold text-on-surface">
                <span className="font-num">{code}</span> · {request.customerName || 'Khách'}
              </h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-dense text-warm-600">
                {request.customerPhone ? <a href={`tel:${request.customerPhone.replace(/[^\d+]/g, '')}`} className="font-num hover:underline">{request.customerPhone}</a> : null}
                {request.deliveryAddress ? <span className="max-w-[40rem] truncate">{request.deliveryAddress}</span> : null}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RequestExportButton request={request} />
            {menuItems.length ? (
              <DropdownMenu
                label="Thao tác khác"
                align="end"
                width="w-56"
                items={menuItems}
                trigger={(props) => <Button variant="secondary" icon="more_horiz" disabled={busy} {...props}>Khác</Button>}
              />
            ) : null}
            <div className="hidden items-center gap-2 lg:flex">{editActions}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge kind="order" value={request.status || 'pending'} />
          <StatusBadge kind="shipping" value={request.shippingStatus || 'pending'} />
          <StatusBadge kind="payment" value={request.paymentStatus || 'unpaid'} />
          {request.monthEndChecked ? <Badge tone="success" dot>Đã check cuối tháng</Badge> : <Badge tone="warning" dot>Chưa check cuối tháng</Badge>}
          {vtpDraft ? <Badge tone="info" dot>Đơn nháp VTP</Badge> : null}
        </div>
      </motion.header>

      <div className="space-y-4 px-4 py-4 lg:px-6">
        {!isEditing ? (
          <Card padding="sm">
            <OrderStatusControls request={request} busy={busy} onChange={(set) => void quickChange(set)} />
          </Card>
        ) : (
          <p className="flex items-center gap-2 rounded-field bg-info-soft px-3 py-2 text-dense text-info">
            <MaterialIcon name="edit" className="text-[1.1rem]" />
            Đang sửa đơn. Bấm Lưu để áp dụng hoặc Hủy để bỏ thay đổi.
          </p>
        )}
        <OrderTabsPanel
          request={request}
          tab={tab}
          onTabChange={setTab}
          reloadKey={historyKey}
          locked={isEditing}
          onBook={(mode) => setVtpMode(mode)}
          detail={<OrderDetailContent ref={contentRef} request={request} isEditing={isEditing} onUpdated={(next) => { setRequest(next); setHistoryKey((key) => key + 1) }} />}
        />
      </div>

      <VtpBookingDialog open={Boolean(vtpMode)} mode={vtpMode || 'confirm'} orderIds={[request.id]} onClose={() => setVtpMode(null)} onDone={() => void load({ quiet: true })} />
      <div className="glass-chrome fixed inset-x-0 bottom-[var(--admin-bottom-nav-offset)] z-30 flex items-center justify-end gap-2 border-t border-line px-4 py-2.5 lg:hidden">
        {editActions}
      </div>
      {resultDialog}
      {confirmDialog}
    </div>
  )
}

export default OrderDetailPage

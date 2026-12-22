import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  fetchCustomRequestByIdApi,
  updateCustomRequestApi,
} from '../../../api/notificationsApi'
import { Button } from '../../../components/ui'
import { cancelVtpOrdersApi, confirmVtpOrdersApi, openVtpLabels } from '../../../api/vtpApi'
import VtpBookingDialog from '../components/VtpBookingDialog'
import OrderStatusOptions from '../components/OrderStatusOptions'
import ShippingStatusOptions from '../components/ShippingStatusOptions'
import { useDialog } from '../../../context/DialogContext'
import { stockConfirmationMessage } from '../../../utils/stockConfirmation'
import { buildZaloChatUrlToCustomer, openZaloChatWithCustomer } from '../../../utils/zalo'
import OrderDetailContent from '../components/OrderDetailContent'
import RequestExportButton from '../components/RequestExportButton'

function OrderDetailPage() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { alert, confirm } = useDialog()
  const contentRef = useRef(null)

  const editFromQuery = searchParams.get('edit') === '1'
  const [isEditing, setIsEditing] = useState(editFromQuery)
  const [request, setRequest] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [vtpMode, setVtpMode] = useState(null)

  useEffect(() => {
    if (editFromQuery) setIsEditing(true)
  }, [editFromQuery, orderId])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setIsLoading(true)
      setLoadError('')
      try {
        const result = await fetchCustomRequestByIdApi(orderId)
        if (cancelled) return
        const data = result.data
        if (!data) throw new Error('Không tìm thấy đơn.')
        setRequest(data)
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Không tải được đơn.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [orderId])

  function clearEditQuery() {
    if (!searchParams.has('edit')) return
    const next = new URLSearchParams(searchParams)
    next.delete('edit')
    setSearchParams(next, { replace: true })
  }

  function enterEdit() {
    setIsEditing(true)
    const next = new URLSearchParams(searchParams)
    next.set('edit', '1')
    setSearchParams(next, { replace: true })
  }

  function exitEdit() {
    setIsEditing(false)
    clearEditQuery()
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
      if (updated) exitEdit()
    } finally {
      setIsSaving(false)
    }
  }

  async function handleShippingStatusChange(id, shippingStatus) {
    setUpdatingId(id)
    try {
      let result
      try {
        result = await updateCustomRequestApi(id, { shippingStatus })
      } catch (stockError) {
        if (stockError.code !== 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED') throw stockError
        setUpdatingId(null)
        const approved = await confirm({
          title: 'Xác nhận trừ kho âm',
          message: stockConfirmationMessage(stockError.shortages, 'chuyển trạng thái giao'),
          confirmLabel: 'Vẫn cập nhật',
          cancelLabel: 'Hủy',
        })
        if (!approved) return
        setUpdatingId(id)
        result = await updateCustomRequestApi(id, { shippingStatus, confirmNegativeStock: true })
      }
      setRequest(result.data)
    } catch (err) {
      await alert({
        title: 'Không thể cập nhật',
        message: err.message || 'Không thể cập nhật trạng thái giao hàng.',
        variant: 'error',
      })
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleOrderStatusChange(id, status) {
    setUpdatingId(id)
    try {
      const result = await updateCustomRequestApi(id, { status })
      setRequest(result.data)
    } catch (err) {
      await alert({
        title: 'Không thể cập nhật',
        message: err.message || 'Không thể cập nhật trạng thái làm hàng.',
        variant: 'error',
      })
    } finally {
      setUpdatingId(null)
    }
  }

  async function reloadRequest() {
    const result = await fetchCustomRequestByIdApi(orderId)
    if (result.data) setRequest(result.data)
  }

  /** Duyệt / hủy / in tem VTP; chỉ báo lỗi, thành công thì tải lại đơn. */
  async function runVtp(action, title) {
    setUpdatingId(request.id)
    try {
      if (action === 'print') await openVtpLabels([request.id])
      else {
        const [r] = (await (action === 'confirm' ? confirmVtpOrdersApi([request.id]) : cancelVtpOrdersApi([request.id]))).data
        if (!r.ok) throw new Error(r.message)
        await reloadRequest()
      }
    } catch (err) {
      await alert({ title, message: err.message || 'Thử lại sau.', variant: 'error' })
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleVtpCancel() {
    if (await confirm({ title: vtpDraft ? 'Hủy đơn nháp' : 'Hủy đơn VTP', message: vtpDraft ? 'Bỏ đơn nháp (chưa gửi VTP)?' : 'Hủy đơn trên Viettel Post và trả kho? Có thể lên đơn lại sau.', confirmLabel: vtpDraft ? 'Hủy đơn nháp' : 'Hủy đơn VTP', cancelLabel: 'Giữ lại' })) {
      await runVtp('cancel', 'Không hủy được đơn VTP')
    }
  }

  const hasTracking = Boolean(request?.shippingTrackingCode)
  const vtpDraft = !hasTracking && request?.vtp?.mode === 'draft' && request?.shippingStatus === 'booking'
  const vtpCancellable = vtpDraft || (hasTracking && ['booking', 'booked'].includes(request?.shippingStatus))
  const shippingKey = request?.shippingStatus || 'pending'
  const orderKey = request?.status || 'pending'
  const selectClass =
    'h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm font-medium text-on-surface outline-none transition focus:border-primary focus:ring-[3px] focus:ring-primary/12 disabled:opacity-60'

  const editActions = isEditing ? (
    <>
      <Button variant="secondary" onClick={handleCancel} disabled={isSaving}>
        Hủy
      </Button>
      <Button onClick={() => void handleSave()} loading={isSaving}>
        {isSaving ? 'Đang lưu...' : 'Lưu'}
      </Button>
    </>
  ) : (
    <Button icon="edit" onClick={enterEdit}>
      Sửa đơn
    </Button>
  )

  return (
    <div className="min-h-full w-full bg-background pb-[calc(var(--admin-bottom-nav-offset)+5rem)] lg:pb-6">
      <header className="border-b border-line bg-surface-container-lowest px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Button as={Link} to="/admin/manage" variant="secondary" size="sm" icon="arrow_back">
              Đơn hàng
            </Button>
            {isLoading ? (
              <p className="text-sm text-on-surface-variant">Đang tải đơn…</p>
            ) : loadError || !request ? (
              <div className="flex items-center gap-3 text-sm text-danger" role="alert">
                {loadError || 'Không tìm thấy đơn.'}
                <button type="button" onClick={() => navigate('/admin/manage')} className="min-h-9 font-semibold underline">Về danh sách</button>
              </div>
            ) : (
              <h1 className="min-w-0 truncate font-display text-xl text-primary">{request.customerName || '—'}</h1>
            )}
          </div>
          {request && !loadError ? (
            <div className="flex flex-wrap items-center gap-2">
              {request.customerPhone ? (
                <Button variant="secondary" icon="chat" onClick={() => openZaloChatWithCustomer(request)} title={buildZaloChatUrlToCustomer(request)}>
                  Chat Zalo khách
                </Button>
              ) : null}
              {!hasTracking && ['pending', 'booking'].includes(request.shippingStatus) ? (
                <>
                  {vtpDraft ? null : <Button variant="secondary" icon="local_shipping" onClick={() => setVtpMode('confirm')}>Lên đơn VTP</Button>}
                  {vtpDraft ? null : <Button variant="secondary" icon="edit_note" onClick={() => setVtpMode('draft')}>Lên đơn nháp</Button>}
                </>
              ) : null}
              {vtpDraft ? (
                <Button variant="secondary" icon="task_alt" disabled={updatingId === request.id} onClick={() => void runVtp('confirm', 'Không gửi được đơn lên VTP')}>Gửi đơn nháp lên VTP</Button>
              ) : null}
              {vtpCancellable ? (
                <Button variant="danger" icon="cancel" disabled={updatingId === request.id} onClick={() => void handleVtpCancel()}>{vtpDraft ? 'Hủy đơn nháp' : 'Hủy đơn VTP'}</Button>
              ) : null}
              {hasTracking ? (
                <Button variant="secondary" icon="print" disabled={updatingId === request.id} onClick={() => void runVtp('print', 'Không in được tem')}>In tem</Button>
              ) : null}
              <RequestExportButton request={request} />
              <select
                value={orderKey}
                disabled={updatingId === request.id}
                onChange={(event) => void handleOrderStatusChange(request.id, event.target.value)}
                aria-label="Trạng thái làm hàng"
                className={selectClass}
              >
                <OrderStatusOptions />
              </select>
              <select value={shippingKey} disabled={updatingId === request.id} onChange={(event) => void handleShippingStatusChange(request.id, event.target.value)} aria-label="Trạng thái giao hàng" className={selectClass}>
                <ShippingStatusOptions />
              </select>
              <div className="hidden items-center gap-2 lg:flex">{editActions}</div>
            </div>
          ) : null}
        </div>
      </header>
      {request ? (
        <VtpBookingDialog open={Boolean(vtpMode)} mode={vtpMode || 'confirm'} orderIds={[request.id]} onClose={() => setVtpMode(null)} onDone={() => void reloadRequest()} />
      ) : null}
      {!isLoading && request ? (
        <div className="w-full px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
          <OrderDetailContent
            ref={contentRef}
            request={request}
            isEditing={isEditing}
            onUpdated={setRequest}
          />
        </div>
      ) : null}
      {request && !loadError ? (
        <div className="glass-chrome fixed inset-x-0 bottom-[var(--admin-bottom-nav-offset)] z-30 flex items-center justify-end gap-2 border-t border-line px-4 py-2.5 lg:hidden">
          {editActions}
        </div>
      ) : null}
    </div>
  )
}

export default OrderDetailPage

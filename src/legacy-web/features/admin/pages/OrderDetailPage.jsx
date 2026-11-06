import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  fetchCustomRequestByIdApi,
  updateCustomRequestApi,
} from '../../../api/notificationsApi'
import MaterialIcon from '../../../components/common/MaterialIcon'
import OrderStatusOptions from '../components/OrderStatusOptions'
import ShippingStatusOptions from '../components/ShippingStatusOptions'
import { ORDER_STATUS_LABELS } from '../../../constants/orderStatus'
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

  const shippingKey = request?.shippingStatus || 'pending'
  const orderKey = request?.status || 'pending'
  const orderMeta = ORDER_STATUS_LABELS[orderKey] ?? ORDER_STATUS_LABELS.pending

  const headerActions = isEditing ? (
    <>
      <button
        type="button"
        onClick={handleCancel}
        disabled={isSaving}
        className="rounded-xl border border-outline-variant/35 bg-white px-3 py-2 text-xs font-semibold text-primary transition hover:bg-surface-container-low disabled:opacity-60"
      >
        Hủy
      </button>
      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={isSaving}
        className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-on-primary transition hover:bg-primary-container disabled:opacity-60"
      >
        {isSaving ? 'Đang lưu...' : 'Lưu'}
      </button>
    </>
  ) : (
    <button type="button" onClick={enterEdit} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-on-primary transition hover:bg-primary-container">
      <MaterialIcon name="edit" className="text-sm" />
      Sửa đơn
    </button>
  )

  return (
    <div className="min-h-full w-full bg-background pb-[calc(var(--admin-bottom-nav-offset)+1rem)] lg:pb-6">
      <header className="border-b border-outline-variant/25 bg-surface-container-lowest px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <Link to="/admin/manage" className="inline-flex items-center gap-1 rounded-xl border border-outline-variant/35 px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition hover:bg-surface-container-low hover:text-primary">
              <MaterialIcon name="arrow_back" className="text-sm" />
              Đơn hàng
            </Link>
            {isLoading ? (
              <p className="text-sm text-on-surface-variant">Đang tải đơn…</p>
            ) : loadError || !request ? (
              <div className="flex items-center gap-3 text-sm text-red-600">
                {loadError || 'Không tìm thấy đơn.'}
                <button type="button" onClick={() => navigate('/admin/manage')} className="font-semibold underline">Về danh sách</button>
              </div>
            ) : (
              <>
                <span className="hidden h-5 w-px bg-outline-variant/60 sm:block" />
                <h2 className="font-display min-w-0 truncate text-xl font-semibold tracking-tight text-primary">{request.customerName || '—'}</h2>
              </>
            )}
          </div>
          {request && !loadError ? (
            <div className="flex flex-wrap items-center gap-2">
              {request.customerPhone ? (
                <button type="button" onClick={() => openZaloChatWithCustomer(request)} title={buildZaloChatUrlToCustomer(request)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0068ff] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0053cc]">
                  <MaterialIcon name="chat" className="text-base" />
                  Chat Zalo khách
                </button>
              ) : null}
              <RequestExportButton request={request} />
              <select
                value={orderKey}
                disabled={updatingId === request.id}
                onChange={(event) => void handleOrderStatusChange(request.id, event.target.value)}
                aria-label="Trạng thái làm hàng"
                className={`rounded-xl border-0 px-2.5 py-2 text-xs font-semibold outline-none ring-1 focus:ring-2 focus:ring-primary/20 ${orderMeta.className}`}
              >
                <OrderStatusOptions />
              </select>
              <select value={shippingKey} disabled={updatingId === request.id} onChange={(event) => void handleShippingStatusChange(request.id, event.target.value)} aria-label="Trạng thái giao hàng" className="rounded-xl border border-outline-variant/35 bg-white px-2.5 py-2 text-xs font-semibold text-primary outline-none focus:ring-2 focus:ring-primary/20">
                <ShippingStatusOptions />
              </select>
              {headerActions}
            </div>
          ) : null}
        </div>
      </header>
      {!isLoading && request ? (
        <div className="w-full px-4 py-5 sm:px-6 lg:px-8">
          <OrderDetailContent
            ref={contentRef}
            request={request}
            isEditing={isEditing}
            onUpdated={setRequest}
          />
        </div>
      ) : null}
    </div>
  )
}

export default OrderDetailPage

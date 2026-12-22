import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  emptyOrderTrashApi,
  fetchDeletedOrdersApi,
  purgeDeletedOrdersApi,
  restoreDeletedOrdersApi,
} from '../../../api/notificationsApi'
import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { ORDER_STATUS_LABELS } from '../../../constants/orderStatus'
import { SHIPPING_STATUS_META } from '../../../constants/customRequestDefaults'
import { useDialog } from '../../../context/DialogContext'
import { formatViDate, isoToDmY } from '../../../utils/dateFormat'

function formatDeletedAt(value) {
  if (!value) return '—'
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value))
  } catch {
    return formatViDate(value) || '—'
  }
}
import { stockConfirmationMessage } from '../../../utils/stockConfirmation'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { formatMoney } from '../../../utils/money'

const PAGE_SIZE = 25

function daysLabel(daysLeft) {
  if (daysLeft <= 0) return 'Sắp xóa'
  if (daysLeft === 1) return 'Còn 1 ngày'
  return `Còn ${daysLeft} ngày`
}

function DeletedOrdersPage() {
  const { alert, confirm } = useDialog()
  const [orders, setOrders] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 })
  const [retentionDays, setRetentionDays] = useState(30)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const selectedCount = selectedIds.length
  const allSelected = orders.length > 0 && orders.every((order) => selectedIds.includes(order.id))

  async function load(nextPage = page, nextQuery = query) {
    setIsLoading(true)
    setErrorMessage('')
    try {
      const result = await fetchDeletedOrdersApi({ page: nextPage, limit: PAGE_SIZE, q: nextQuery })
      setOrders(result.data || [])
      setPagination(result.pagination || { page: nextPage, total: 0, totalPages: 1 })
      setRetentionDays(result.meta?.retentionDays || 30)
      setSelectedIds([])
    } catch (err) {
      setErrorMessage(err.message || 'Không tải được thùng rác đơn hàng.')
      setOrders([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void load(page, query)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, query])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1)
      setQuery(search.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const summary = useMemo(() => {
    const expiringSoon = orders.filter((order) => (order.trashDaysLeft ?? 99) <= 7).length
    return { expiringSoon }
  }, [orders])

  function toggleSelect(id) {
    setSelectedIds((previous) => (
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]
    ))
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([])
      return
    }
    setSelectedIds(orders.map((order) => order.id))
  }

  async function restoreIds(ids) {
    if (!ids.length || busy) return
    const ok = await confirm({
      title: 'Khôi phục đơn hàng',
      message: ids.length === 1
        ? 'Đưa đơn này trở lại danh sách quản lý?'
        : `Khôi phục ${ids.length} đơn đã chọn?`,
      confirmLabel: 'Khôi phục',
    })
    if (!ok) return
    setBusy(true)
    try {
      let result
      try {
        result = await restoreDeletedOrdersApi(ids)
      } catch (stockError) {
        if (stockError.code !== 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED') throw stockError
        const approved = await confirm({
          title: 'Xác nhận đơn hàng âm kho',
          message: stockConfirmationMessage(stockError.shortages, 'khôi phục các đơn này'),
          confirmLabel: 'Vẫn khôi phục',
          cancelLabel: 'Hủy',
        })
        if (!approved) return
        result = await restoreDeletedOrdersApi(ids, { confirmNegativeStock: true })
      }
      await alert({ title: 'Đã khôi phục', message: result.message || 'Đơn đã trở lại danh sách.' })
      await load(page, query)
    } catch (err) {
      await alert({ title: 'Không thể khôi phục', message: err.message, variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function purgeIds(ids) {
    if (!ids.length || busy) return
    const ok = await confirm({
      title: 'Xóa vĩnh viễn',
      message: ids.length === 1
        ? 'Xóa vĩnh viễn đơn này? Không thể hoàn tác.'
        : `Xóa vĩnh viễn ${ids.length} đơn đã chọn? Không thể hoàn tác.`,
      confirmLabel: 'Xóa vĩnh viễn',
      variant: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      const result = await purgeDeletedOrdersApi(ids)
      await alert({ title: 'Đã xóa vĩnh viễn', message: result.message || 'Đơn đã bị xóa khỏi hệ thống.' })
      await load(page, query)
    } catch (err) {
      await alert({ title: 'Không thể xóa', message: err.message, variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function emptyTrash() {
    if (busy || pagination.total === 0 || query.trim()) return
    const ok = await confirm({
      title: 'Dọn thùng rác',
      message: `Xóa vĩnh viễn toàn bộ ${pagination.total} đơn trong thùng rác? Không thể hoàn tác.`,
      confirmLabel: 'Dọn hết',
      variant: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      const result = await emptyOrderTrashApi()
      await alert({ title: 'Đã dọn thùng rác', message: result.message || 'Thùng rác trống.' })
      setPage(1)
      await load(1, query)
    } catch (err) {
      await alert({ title: 'Không thể dọn thùng rác', message: err.message, variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-outline-variant/20 bg-surface-container-lowest/70 px-4 py-3 backdrop-blur-xl lg:px-8 lg:py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/admin/manage"
                className="inline-flex items-center gap-1 text-xs font-medium text-on-surface-variant hover:text-primary"
              >
                <MaterialIcon name="arrow_back" className="text-sm" />
                Quản lý đơn
              </Link>
            </div>
            <h2 className="font-display mt-1 text-lg text-primary lg:text-3xl">Đơn hàng đã xóa</h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Đơn trong thùng rác tự xóa vĩnh viễn sau {retentionDays} ngày. Có thể khôi phục trước hạn.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || pagination.total === 0 || Boolean(query.trim())}
              title={query.trim() ? 'Xóa bộ lọc tìm kiếm để dọn toàn bộ thùng rác' : undefined}
              onClick={() => void emptyTrash()}
              className="btn-glass !px-3 !py-2 text-xs text-red-700 disabled:opacity-50"
            >
              <MaterialIcon name="delete_forever" className="text-lg" />
              Dọn thùng rác
            </button>
            <Link to="/admin/manage" className="btn-primary !px-3 !py-2 text-xs">
              <MaterialIcon name="receipt_long" className="text-lg" />
              Danh sách đơn
            </Link>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-8">
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="glass-card px-4 py-3">
            <p className="label-caps text-[10px] text-outline">Trong thùng rác</p>
            <p className="mt-1 font-display text-2xl text-on-surface">{pagination.total}</p>
          </div>
          <div className="glass-card px-4 py-3">
            <p className="label-caps text-[10px] text-outline">Sắp hết hạn (≤7 ngày)</p>
            <p className="mt-1 font-display text-2xl text-amber-700">{summary.expiringSoon}</p>
          </div>
          <div className="glass-card px-4 py-3">
            <p className="label-caps text-[10px] text-outline">Giữ tối đa</p>
            <p className="mt-1 font-display text-2xl text-primary">{retentionDays} ngày</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <MaterialIcon
              name="search"
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-base text-outline"
            />
            <ImeInput
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm mã đơn, khách, SĐT, sản phẩm…"
              className="h-10 w-full rounded-xl border border-outline-variant/30 bg-white pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          {selectedCount > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">Đã chọn {selectedCount}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void restoreIds(selectedIds)}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                <MaterialIcon name="restore_from_trash" className="text-base" />
                Khôi phục
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void purgeIds(selectedIds)}
                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <MaterialIcon name="delete_forever" className="text-base" />
                Xóa vĩnh viễn
              </button>
            </div>
          ) : null}
        </div>

        {errorMessage ? (
          <p className="rounded-xl bg-error-container px-4 py-3 text-sm text-on-error-container">{errorMessage}</p>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest shadow-sm">
          {isLoading ? (
            <p className="px-4 py-12 text-center text-sm text-on-surface-variant">Đang tải thùng rác…</p>
          ) : orders.length === 0 ? (
            <div className="px-4 py-14 text-center">
              <MaterialIcon name="delete" className="text-4xl text-outline" />
              <p className="mt-2 text-sm font-medium text-on-surface">Thùng rác trống</p>
              <p className="mt-1 text-xs text-outline">Đơn xóa từ Quản lý đơn sẽ xuất hiện tại đây.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-outline-variant/25 bg-surface-container-low/60 text-[11px] uppercase tracking-wide text-on-surface-variant">
                  <tr>
                    <th className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        aria-label="Chọn tất cả trên trang"
                      />
                    </th>
                    <th className="px-3 py-2.5 font-semibold">Đơn</th>
                    <th className="px-3 py-2.5 font-semibold">Khách / nhận</th>
                    <th className="px-3 py-2.5 font-semibold">Sản phẩm</th>
                    <th className="px-3 py-2.5 font-semibold">Đã xóa</th>
                    <th className="px-3 py-2.5 font-semibold">Tự xóa còn</th>
                    <th className="px-3 py-2.5 font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {orders.map((order) => {
                    const code = getInvoiceCode(order)
                    const orderStatus = ORDER_STATUS_LABELS[order.status] ?? ORDER_STATUS_LABELS.pending
                    const shipStatus = SHIPPING_STATUS_META[order.shippingStatus] ?? SHIPPING_STATUS_META.pending
                    const products = (order.items || [])
                      .map((item) => `${item.productName || 'SP'} ×${item.quantity || 1}`)
                      .join(', ')
                    const daysLeft = order.trashDaysLeft ?? 0
                    const urgent = daysLeft <= 7
                    return (
                      <tr key={order.id} className="align-top hover:bg-primary/5">
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(order.id)}
                            onChange={() => toggleSelect(order.id)}
                            aria-label={`Chọn đơn ${code}`}
                          />
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-mono text-xs font-bold text-secondary">#{code}</p>
                          <p className="mt-1 text-xs font-semibold text-primary">{formatMoney(order.subtotal)}</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${orderStatus.className}`}>
                              {orderStatus.label}
                            </span>
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${shipStatus.className}`}>
                              {shipStatus.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-on-surface">{order.customerName || '—'}</p>
                          <p className="text-xs text-on-surface-variant">{order.customerPhone || '—'}</p>
                          <p className="mt-1 text-xs text-outline">
                            Nhận: {order.deliveryRecipientName || '—'}
                            {order.deliveryDate ? ` · ${isoToDmY(order.deliveryDate) || order.deliveryDate}` : ''}
                          </p>
                        </td>
                        <td className="max-w-[16rem] px-3 py-3">
                          <p className="line-clamp-3 text-xs text-on-surface" title={products}>
                            {products || '—'}
                          </p>
                          {order.note ? (
                            <p className="mt-1 line-clamp-2 text-[11px] text-outline" title={order.note}>
                              Ghi chú: {order.note}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-xs text-on-surface-variant">
                          {formatDeletedAt(order.deletedAt)}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            urgent ? 'bg-amber-100 text-amber-800' : 'bg-surface-container text-on-surface-variant'
                          }`}>
                            {daysLabel(daysLeft)}
                          </span>
                          {order.trashExpiresAt ? (
                            <p className="mt-1 text-[10px] text-outline">
                              Hết hạn {formatDeletedAt(order.trashExpiresAt)}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col gap-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void restoreIds([order.id])}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
                            >
                              <MaterialIcon name="restore_from_trash" className="text-base" />
                              Khôi phục
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void purgeIds([order.id])}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <MaterialIcon name="delete_forever" className="text-base" />
                              Xóa vĩnh viễn
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {pagination.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-on-surface-variant">
              Trang {pagination.page}/{pagination.totalPages}
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={busy || page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="rounded-lg border border-outline-variant/30 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={busy || page >= pagination.totalPages}
                onClick={() => setPage((value) => value + 1)}
                className="rounded-lg border border-outline-variant/30 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                Sau
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default DeletedOrdersPage

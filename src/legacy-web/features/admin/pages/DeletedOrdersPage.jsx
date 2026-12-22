import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  emptyOrderTrashApi,
  fetchDeletedOrdersApi,
  purgeDeletedOrdersApi,
  restoreDeletedOrdersApi,
} from '../../../api/notificationsApi'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  MoneyText,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
  Table,
  Td,
  Th,
  Toolbar,
  Tr,
} from '../../../components/ui'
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
      // Xóa/khôi phục hết trang cuối: lùi về trang cuối còn lại (effect [page] sẽ tải lại).
      const lastPage = Math.max(1, Number(result.pagination?.totalPages) || 1)
      if (nextPage > lastPage) {
        setPage(lastPage)
        return
      }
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

  const hasQuery = Boolean(query.trim())

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <PageHeader
        title="Đơn hàng đã xóa"
        subtitle={`Đơn trong thùng rác tự xóa vĩnh viễn sau ${retentionDays} ngày. Có thể khôi phục trước hạn.`}
        breadcrumbs={[{ label: 'Quản lý đơn', to: '/admin/manage' }, { label: 'Đã xóa' }]}
        actions={
          <>
            <Button
              variant="secondary"
              icon="delete_forever"
              disabled={busy || pagination.total === 0 || hasQuery}
              title={hasQuery ? 'Xóa bộ lọc tìm kiếm để dọn toàn bộ thùng rác' : undefined}
              onClick={() => void emptyTrash()}
              className="text-danger"
            >
              Dọn thùng rác
            </Button>
            <Button as={Link} to="/admin/manage" icon="receipt_long">
              Danh sách đơn
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Trong thùng rác" value={pagination.total} icon="delete" />
        <StatCard label="Sắp hết hạn (≤7 ngày)" value={summary.expiringSoon} icon="schedule" tone="warning" />
        <StatCard label="Giữ tối đa" value={`${retentionDays} ngày`} icon="inventory_2" tone="info" />
      </div>

      <Toolbar
        end={
          selectedCount > 0 ? (
            <>
              <span className="text-[13px] font-medium text-on-surface-variant" aria-live="polite">Đã chọn {selectedCount}</span>
              <Button size="sm" icon="restore_from_trash" disabled={busy} onClick={() => void restoreIds(selectedIds)}>
                Khôi phục
              </Button>
              <Button size="sm" variant="danger" icon="delete_forever" disabled={busy} onClick={() => void purgeIds(selectedIds)}>
                Xóa vĩnh viễn
              </Button>
            </>
          ) : null
        }
      >
        <Input
          type="search"
          icon="search"
          aria-label="Tìm đơn đã xóa"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm mã đơn, khách, SĐT, sản phẩm…"
          className="w-full sm:w-96"
        />
      </Toolbar>

      {errorMessage ? (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{errorMessage}</p>
      ) : null}

      {isLoading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Đang tải thùng rác">
          {[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-16 w-full rounded-xl" />)}
        </div>
      ) : orders.length === 0 ? (
        <Card padding="none">
          <EmptyState icon="delete" title="Thùng rác trống" description="Đơn xóa từ Quản lý đơn sẽ xuất hiện tại đây." />
        </Card>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th className="w-10">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  aria-label="Chọn tất cả trên trang"
                />
              </Th>
              <Th>Đơn</Th>
              <Th>Khách / nhận</Th>
              <Th>Sản phẩm</Th>
              <Th>Đã xóa</Th>
              <Th>Tự xóa còn</Th>
              <Th>Thao tác</Th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const code = getInvoiceCode(order)
              const products = (order.items || [])
                .map((item) => `${item.productName || 'SP'} ×${item.quantity || 1}`)
                .join(', ')
              const daysLeft = order.trashDaysLeft ?? 0
              return (
                <Tr key={order.id} className="align-top">
                  <Td>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={selectedIds.includes(order.id)}
                      onChange={() => toggleSelect(order.id)}
                      aria-label={`Chọn đơn ${code}`}
                    />
                  </Td>
                  <Td>
                    <p className="font-mono text-[13px] font-semibold text-on-surface">#{code}</p>
                    <p className="mt-0.5 text-[13px] font-semibold text-primary"><MoneyText value={order.subtotal} /></p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <StatusBadge kind="order" value={order.status || 'pending'} />
                      <StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} />
                    </div>
                  </Td>
                  <Td>
                    <p className="font-semibold text-on-surface">{order.customerName || '—'}</p>
                    <p className="text-[13px] text-on-surface-variant">{order.customerPhone || '—'}</p>
                    <p className="mt-1 text-xs text-outline">
                      Nhận: {order.deliveryRecipientName || '—'}
                      {order.deliveryDate ? ` · ${isoToDmY(order.deliveryDate) || order.deliveryDate}` : ''}
                    </p>
                  </Td>
                  <Td className="max-w-[16rem]">
                    <p className="line-clamp-3 text-[13px] text-on-surface" title={products}>{products || '—'}</p>
                    {order.note ? (
                      <p className="mt-1 line-clamp-2 text-xs text-outline" title={order.note}>Ghi chú: {order.note}</p>
                    ) : null}
                  </Td>
                  <Td className="whitespace-nowrap text-[13px] text-on-surface-variant">{formatDeletedAt(order.deletedAt)}</Td>
                  <Td>
                    <Badge tone={daysLeft <= 7 ? 'warning' : 'neutral'}>{daysLabel(daysLeft)}</Badge>
                    {order.trashExpiresAt ? (
                      <p className="mt-1 text-xs text-outline">Hết hạn {formatDeletedAt(order.trashExpiresAt)}</p>
                    ) : null}
                  </Td>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <Button size="sm" variant="ghost" icon="restore_from_trash" disabled={busy} onClick={() => void restoreIds([order.id])}>
                        Khôi phục
                      </Button>
                      <Button size="sm" variant="ghost" icon="delete_forever" disabled={busy} onClick={() => void purgeIds([order.id])} className="text-danger hover:bg-danger-soft hover:text-danger">
                        Xóa vĩnh viễn
                      </Button>
                    </div>
                  </Td>
                </Tr>
              )
            })}
          </tbody>
        </Table>
      )}

      {pagination.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="tabular-nums text-on-surface-variant">
            Trang {pagination.page}/{pagination.totalPages}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={busy || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
              Trước
            </Button>
            <Button variant="secondary" size="sm" disabled={busy || page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>
              Sau
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default DeletedOrdersPage

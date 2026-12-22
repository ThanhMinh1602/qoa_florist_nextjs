import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  emptyOrderTrashApi,
  fetchDeletedOrdersApi,
  purgeDeletedOrdersApi,
  restoreDeletedOrdersApi,
} from '../../../api/notificationsApi'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, Button, DataTable, EmptyState, IconButton, Input, MoneyText, StatCard, StatusBadge, useToast } from '../../../components/ui'
import { formatViDate, isoToDmY } from '../../../utils/dateFormat'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { stockConfirmationMessage } from '../../../utils/stockConfirmation'
import { useConfirmModal } from '../components/orders/ConfirmModal'

const PAGE_SIZE = 25

function formatDeletedAt(value) {
  if (!value) return '—'
  try {
    return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
  } catch {
    return formatViDate(value) || '—'
  }
}

function daysLabel(daysLeft) {
  if (daysLeft <= 0) return 'Sắp xóa'
  if (daysLeft === 1) return 'Còn 1 ngày'
  return `Còn ${daysLeft} ngày`
}

function DeletedOrdersPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const { confirm, confirmDialog } = useConfirmModal()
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

  const expiringSoon = useMemo(() => orders.filter((order) => (order.trashDaysLeft ?? 99) <= 7).length, [orders])

  async function restoreIds(ids) {
    if (!ids.length || busy) return
    const ok = await confirm({
      title: 'Khôi phục đơn hàng',
      message: ids.length === 1 ? 'Đưa đơn này trở lại danh sách quản lý?' : `Khôi phục ${ids.length} đơn đã chọn?`,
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
        })
        if (!approved) return
        result = await restoreDeletedOrdersApi(ids, { confirmNegativeStock: true })
      }
      toast.success('Đã khôi phục', { description: result.message || 'Đơn đã trở lại danh sách.', action: { label: 'Mở Đơn hàng', onClick: () => navigate('/admin/manage') } })
      await load(page, query)
    } catch (err) {
      toast.error('Không thể khôi phục', { description: err.message })
    } finally {
      setBusy(false)
    }
  }

  async function purgeIds(ids) {
    if (!ids.length || busy) return
    const ok = await confirm({
      title: 'Xóa vĩnh viễn',
      message: ids.length === 1 ? 'Xóa vĩnh viễn đơn này? Không thể hoàn tác.' : `Xóa vĩnh viễn ${ids.length} đơn đã chọn? Không thể hoàn tác.`,
      confirmLabel: 'Xóa vĩnh viễn',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      const result = await purgeDeletedOrdersApi(ids)
      toast.success('Đã xóa vĩnh viễn', { description: result.message })
      await load(page, query)
    } catch (err) {
      toast.error('Không thể xóa', { description: err.message })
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
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      const result = await emptyOrderTrashApi()
      toast.success('Đã dọn thùng rác', { description: result.message })
      setPage(1)
      await load(1, query)
    } catch (err) {
      toast.error('Không thể dọn thùng rác', { description: err.message })
    } finally {
      setBusy(false)
    }
  }

  const hasQuery = Boolean(query.trim())

  const columns = [
    {
      key: 'code',
      header: 'Đơn',
      width: 170,
      hideable: false,
      render: (order) => (
        <div className="py-1.5">
          <p className="font-num font-semibold text-on-surface">{getInvoiceCode(order)}</p>
          <p className="mt-0.5"><MoneyText value={order.subtotal} className="text-dense text-warm-700" /></p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Khách / nhận',
      minWidth: 200,
      render: (order) => (
        <div className="py-1.5">
          <p className="font-medium text-on-surface">{order.customerName || '—'}</p>
          <p className="font-num text-dense text-warm-600">{order.customerPhone || '—'}</p>
          <p className="text-caption text-warm-500">
            Nhận: {order.deliveryRecipientName || '—'}{order.deliveryDate ? ` · ${isoToDmY(order.deliveryDate) || order.deliveryDate}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      width: 150,
      render: (order) => (
        <div className="flex flex-col items-start gap-1 py-1.5">
          <StatusBadge kind="order" value={order.status || 'pending'} />
          <StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} />
        </div>
      ),
    },
    {
      key: 'products',
      header: 'Sản phẩm',
      minWidth: 240,
      render: (order) => {
        const products = (order.items || []).map((item) => `${item.productName || 'SP'} ×${item.quantity || 1}`).join(', ')
        return (
          <div className="max-w-[18rem] py-1.5">
            <p className="line-clamp-2 text-dense text-on-surface" title={products}>{products || '—'}</p>
            {order.note ? <p className="mt-0.5 line-clamp-1 text-caption text-warm-500" title={order.note}>Ghi chú: {order.note}</p> : null}
          </div>
        )
      },
    },
    { key: 'deletedAt', header: 'Đã xóa', width: 150, sortable: true, sortValue: (order) => order.deletedAt, render: (order) => <span className="whitespace-nowrap font-num text-dense text-warm-700">{formatDeletedAt(order.deletedAt)}</span> },
    {
      key: 'daysLeft',
      header: 'Tự xóa còn',
      width: 130,
      sortable: true,
      sortValue: (order) => order.trashDaysLeft ?? 0,
      render: (order) => {
        const daysLeft = order.trashDaysLeft ?? 0
        return <Badge tone={daysLeft <= 7 ? 'warning' : 'neutral'}>{daysLabel(daysLeft)}</Badge>
      },
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      menuLabel: 'Thao tác',
      width: 96,
      hideable: false,
      render: (order) => (
        <div className="flex items-center gap-0.5">
          <IconButton icon="restore_from_trash" label={`Khôi phục đơn ${getInvoiceCode(order)}`} size="sm" disabled={busy} onClick={() => void restoreIds([order.id])} />
          <IconButton icon="delete_forever" label={`Xóa vĩnh viễn đơn ${getInvoiceCode(order)}`} size="sm" variant="danger" disabled={busy} onClick={() => void purgeIds([order.id])} />
        </div>
      ),
    },
  ]

  return (
    <div>
      <div className="space-y-4 px-4 py-5 lg:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-heading font-semibold text-on-surface">Đơn hàng đã xóa</h1>
            <p className="mt-0.5 text-dense text-warm-600">Đơn trong thùng rác tự xóa vĩnh viễn sau {retentionDays} ngày. Có thể khôi phục trước hạn.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon="delete_forever"
              disabled={busy || pagination.total === 0 || hasQuery}
              title={hasQuery ? 'Xóa bộ lọc tìm kiếm để dọn toàn bộ thùng rác' : undefined}
              onClick={() => void emptyTrash()}
              className="text-danger"
            >
              Dọn thùng rác
            </Button>
            <Button as={Link} to="/admin/manage" size="sm" icon="receipt_long">Danh sách đơn</Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Trong thùng rác" value={pagination.total} icon="delete" />
          <StatCard label="Sắp hết hạn (≤7 ngày)" value={expiringSoon} icon="schedule" tone="warning" />
          <StatCard label="Giữ tối đa" value={`${retentionDays} ngày`} icon="inventory_2" tone="info" />
        </div>

        {errorMessage ? (
          <div className="flex items-center justify-between gap-3 rounded-panel bg-danger-soft px-4 py-3 text-body text-danger" role="alert">
            <span className="flex items-center gap-2"><MaterialIcon name="error" className="text-[1.2rem]" />{errorMessage}</span>
            <Button variant="secondary" size="sm" onClick={() => void load(page, query)}>Thử lại</Button>
          </div>
        ) : null}

        <DataTable
          id="orders-trash"
          label="Đơn trong thùng rác"
          columns={columns}
          rows={orders}
          loading={isLoading}
          selectable
          selectedKeys={selectedIds}
          onSelectionChange={setSelectedIds}
          defaultDensity="comfortable"
          toolbar={
            <Input
              type="search"
              icon="search"
              aria-label="Tìm đơn đã xóa"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm mã đơn, khách, SĐT, sản phẩm…"
              className="w-full sm:w-96"
            />
          }
          bulkActions={(rows) => (
            <>
              <Button size="sm" icon="restore_from_trash" disabled={busy} onClick={() => void restoreIds(rows.map((row) => row.id))}>Khôi phục</Button>
              <Button size="sm" variant="danger" icon="delete_forever" disabled={busy} onClick={() => void purgeIds(rows.map((row) => row.id))}>Xóa vĩnh viễn</Button>
            </>
          )}
          empty={<EmptyState icon="delete" title={hasQuery ? 'Không có đơn khớp' : 'Thùng rác trống'} description={hasQuery ? 'Thử từ khóa khác.' : 'Đơn xóa từ Đơn hàng sẽ xuất hiện tại đây.'} />}
        />

        {pagination.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-body">
            <p className="text-dense text-warm-600">Trang <span className="font-num">{pagination.page}/{pagination.totalPages}</span></p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" icon="chevron_left" disabled={busy || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Trước</Button>
              <Button variant="secondary" size="sm" iconRight="chevron_right" disabled={busy || page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Sau</Button>
            </div>
          </div>
        ) : null}
      </div>
      {confirmDialog}
    </div>
  )
}

export default DeletedOrdersPage

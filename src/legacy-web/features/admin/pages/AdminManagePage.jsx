import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  bulkDeleteCustomRequestsApi,
  deleteCustomRequestApi,
  fetchCustomRequestsApi,
  restoreDeletedOrdersApi,
} from '../../../api/notificationsApi'
import { openVtpLabels } from '../../../api/vtpApi'
import { ImeInput } from '../../../components/common/ImeTextField'
import LoadingOverlay from '../../../components/common/LoadingOverlay'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { AnimatedNumber, Button, DropdownMenu, EmptyState, IconButton, Segmented, useSideSheet, useToast } from '../../../components/ui'
import { PAYMENT_STATUS_OPTIONS, SHIPPING_STATUS_LABELS, SHIPPING_STATUS_OPTIONS } from '../../../constants/customRequestDefaults'
import { ORDER_STATUS_OPTIONS } from '../../../constants/orderStatus'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { durations, easings, springs } from '../../../lib/motion'
import { buildCustomerOrderSummary } from '../../../utils/customerOrderSummary'
import { buildUnifiedManageItems } from '../../../utils/buildUnifiedManageItems'
import { copyText } from '../../../utils/copyText'
import { downloadProductionOrdersText } from '../../../utils/exportProductionOrdersText'
import { downloadVtpOrdersExcel } from '../../../utils/exportVtpOrdersExcel'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import {
  EMPTY_ORDER_FILTERS,
  countActiveOrderFilters,
  parseOrderFiltersFromSearch,
  serializeOrderFilters,
  toOrderListQuery,
} from '../../../utils/orderFilters'
import { printTransferStamps } from '../../../utils/printTransferStamps'
import ExportOrdersExcelModal from '../components/ExportOrdersExcelModal'
import OrderFilters from '../components/OrderFilters'
import VtpBookingDialog from '../components/VtpBookingDialog'
import { useConfirmModal } from '../components/orders/ConfirmModal'
import OrderKanban from '../components/orders/OrderKanban'
import OrderQuickView from '../components/orders/OrderQuickView'
import OrdersTable from '../components/orders/OrdersTable'
import OrderWeekView from '../components/orders/OrderWeekView'
import SavedViews from '../components/orders/SavedViews'
import { useOrderUpdates } from '../components/orders/useOrderUpdates'
import { QUICK_FILTERS, currentWeekStart, isoAddDays, readSavedViews, writeSavedViews } from '../components/orders/orderMeta'
import ManageUnifiedListMobile, { ManageUnifiedListMobileSkeleton } from '../mobile/ManageUnifiedListMobile'

const PAGE_SIZE = 25
const WIDE_LIMIT = 300 // Kanban / Lịch / lọc phía trình duyệt: lấy nhiều đơn một lần, không phân trang
const SEARCH_DEBOUNCE_MS = 300
const EXPORT_LIMIT = 2000
const VIEW_KEY = 'qoa.orders.view'
const VIEW_OPTIONS = [
  { value: 'table', label: 'Bảng', icon: 'table_rows' },
  { value: 'kanban', label: 'Kanban', icon: 'view_kanban' },
  { value: 'calendar', label: 'Lịch', icon: 'calendar_view_week' },
]
const VIEW_VALUES = VIEW_OPTIONS.map((option) => option.value)

function readStoredView() {
  try {
    const stored = localStorage.getItem(VIEW_KEY)
    return VIEW_VALUES.includes(stored) ? stored : 'table'
  } catch {
    return 'table'
  }
}

function buildPageButtons(totalPages, safePage) {
  const pages = Array.from({ length: totalPages }, (_, index) => index + 1).filter((page) => {
    if (totalPages <= 5) return true
    if (page === 1 || page === totalPages) return true
    return Math.abs(page - safePage) <= 1
  })
  return pages.reduce((acc, page, index, list) => {
    if (index > 0 && page - list[index - 1] > 1) acc.push('…')
    acc.push(page)
    return acc
  }, [])
}

function menuItems(options, onSelect) {
  return options.map((option) => ({ label: option.label, onSelect: () => onSelect(option.value) }))
}

function AdminManagePage() {
  const toast = useToast()
  const navigate = useNavigate()
  const isLgUp = useIsLgUp()
  const [searchParams, setSearchParams] = useSearchParams()
  const sheet = useSideSheet({ param: 'sheet' })
  const { confirm, confirmDialog } = useConfirmModal()
  const highlightId = searchParams.get('highlight')
  const filters = useMemo(() => parseOrderFiltersFromSearch(searchParams), [searchParams])

  const [storedView, setStoredView] = useState(readStoredView)
  const viewParam = searchParams.get('view')
  const view = VIEW_VALUES.includes(viewParam) ? viewParam : storedView
  const qfParam = searchParams.get('qf')
  const qf = QUICK_FILTERS[qfParam] ? qfParam : ''
  const weekParam = searchParams.get('week')
  const weekStart = /^\d{4}-\d{2}-\d{2}$/.test(weekParam || '') ? weekParam : currentWeekStart()
  const wide = view !== 'table' || Boolean(qf)

  const [orders, setOrders] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState(() => searchParams.get('q') || '')
  const [selectedIds, setSelectedIds] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadVersion, setLoadVersion] = useState(0)
  const [error, setError] = useState('')
  const [busyMessage, setBusyMessage] = useState('')
  const [updatingIds, setUpdatingIds] = useState(() => new Set())
  const [exportOpen, setExportOpen] = useState(false)
  const [exportOrders, setExportOrders] = useState([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [vtp, setVtp] = useState(null)
  const [sheetRefresh, setSheetRefresh] = useState(0)
  const [customViews, setCustomViews] = useState(readSavedViews)
  const loadSeqRef = useRef(0)

  // ── URL: giữ view / sheet / week / qf khi ghi lại bộ lọc ──
  const commit = useCallback(
    (nextFilters, nextQf = qf) => {
      const params = serializeOrderFilters(nextFilters)
      ;['view', 'sheet', 'week'].forEach((key) => {
        const value = searchParams.get(key)
        if (value) params.set(key, value)
      })
      if (nextQf) params.set('qf', nextQf)
      setSearchParams(params, { replace: true })
    },
    [qf, searchParams, setSearchParams],
  )

  function setView(next) {
    try { localStorage.setItem(VIEW_KEY, next) } catch { /* chỉ là tuỳ chọn hiển thị */ }
    setStoredView(next)
    setSelectedIds([])
    const params = new URLSearchParams(searchParams)
    params.set('view', next)
    setSearchParams(params, { replace: true })
  }

  function setWeek(iso) {
    const params = new URLSearchParams(searchParams)
    params.set('week', iso)
    setSearchParams(params, { replace: true })
  }

  // Đồng bộ ô tìm kiếm khi q đổi từ bên ngoài (Back/Forward, link); chỉ đẩy lên URL khi người dùng gõ.
  const pushedQRef = useRef(filters.q || '')
  useEffect(() => {
    const q = filters.q || ''
    if (q !== pushedQRef.current) {
      pushedQRef.current = q
      setSearch(q)
    }
  }, [filters.q])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = search.trim()
      if (next === (filters.q || '')) return
      pushedQRef.current = next
      setPage(1)
      commit({ ...filters, q: next })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search, filters, commit])

  function patchFilters(patch) {
    setPage(1)
    commit({ ...filters, ...patch })
  }

  function resetFilters() {
    pushedQRef.current = ''
    setSearch('')
    setPage(1)
    commit(EMPTY_ORDER_FILTERS, '')
  }

  function applyView({ filters: viewFilters = {}, qf: viewQf = '' }) {
    pushedQRef.current = ''
    setSearch('')
    setPage(1)
    setFiltersOpen(false)
    commit({ ...EMPTY_ORDER_FILTERS, ...viewFilters }, viewQf)
  }

  function saveCurrentView(label) {
    const next = [
      ...customViews,
      { id: `v${Date.now().toString(36)}`, label, params: serializeOrderFilters({ ...filters, q: '' }).toString(), qf },
    ]
    setCustomViews(next)
    writeSavedViews(next)
    toast.success(`Đã lưu bộ lọc “${label}”`)
  }

  function removeCustomView(id) {
    const next = customViews.filter((item) => item.id !== id)
    setCustomViews(next)
    writeSavedViews(next)
  }

  // ── tải dữ liệu ──
  const listQuery = useMemo(() => {
    if (view === 'calendar') {
      return toOrderListQuery({ ...filters, dateField: 'shipDate', from: weekStart, to: isoAddDays(weekStart, 6) }, { page: 1, limit: WIDE_LIMIT })
    }
    return toOrderListQuery(filters, { page: wide ? 1 : page, limit: wide ? WIDE_LIMIT : PAGE_SIZE })
  }, [view, filters, weekStart, wide, page])

  const loadOrders = useCallback(async () => {
    const seq = ++loadSeqRef.current
    setIsLoading(true)
    setError('')
    try {
      const result = await fetchCustomRequestsApi(listQuery)
      if (seq !== loadSeqRef.current) return
      const rows = Array.isArray(result.data) ? result.data : []
      setOrders(rows)
      const pagination = result.pagination || {}
      const nextTotal = Number(pagination.total ?? rows.length)
      const nextPages = Math.max(1, Number(pagination.totalPages ?? Math.ceil(nextTotal / PAGE_SIZE)))
      setTotal(Number.isFinite(nextTotal) ? nextTotal : rows.length)
      setTotalPages(Number.isFinite(nextPages) ? nextPages : 1)
      if (!wide && page > nextPages) setPage(nextPages)
      setLoadVersion((value) => value + 1)
    } catch (err) {
      if (seq !== loadSeqRef.current) return
      setError(err.message || 'Không thể tải danh sách đơn.')
    } finally {
      if (seq === loadSeqRef.current) setIsLoading(false)
    }
  }, [listQuery, wide, page])

  useEffect(() => {
    void loadOrders()
    const onNew = () => void loadOrders()
    window.addEventListener('qoa:request:new', onNew)
    return () => window.removeEventListener('qoa:request:new', onNew)
  }, [loadOrders])

  useEffect(() => {
    if (!exportOpen) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const result = await fetchCustomRequestsApi(toOrderListQuery(filters, { page: 1, limit: EXPORT_LIMIT }))
        if (!cancelled) setExportOrders(result.data || [])
      } catch {
        if (!cancelled) setExportOrders([])
      }
    })()
    return () => { cancelled = true }
  }, [exportOpen, filters])

  useEffect(() => {
    if (highlightId) navigate(`/admin/orders/${highlightId}`, { replace: true })
  }, [highlightId, navigate])

  // ── dữ liệu hiển thị ──
  const allItems = useMemo(() => buildUnifiedManageItems(orders), [orders])
  const items = useMemo(() => (qf ? allItems.filter(QUICK_FILTERS[qf].test) : allItems), [allItems, qf])
  const dupCodes = useMemo(() => {
    const seen = new Map()
    allItems.forEach((item) => item.trackingCode && seen.set(item.trackingCode, (seen.get(item.trackingCode) || 0) + 1))
    return new Set([...seen].filter(([, count]) => count > 1).map(([code]) => code))
  }, [allItems])
  const itemById = useMemo(() => new Map(allItems.map((item) => [item.id, item])), [allItems])

  useEffect(() => {
    setSelectedIds((previous) => previous.filter((id) => items.some((item) => item.id === id)))
  }, [items])

  const mergeOrders = useCallback((updatedList) => {
    const byId = new Map(updatedList.map((order) => [order.id, order]))
    setOrders((list) => list.map((order) => byId.get(order.id) || order))
  }, [])
  const { applyUpdate, resultDialog } = useOrderUpdates({
    labelOf: (id) => {
      const item = itemById.get(id)
      return item ? `${item.code} · ${item.primaryName}` : id
    },
    onUpdated: mergeOrders,
  })

  function markUpdating(ids, on) {
    setUpdatingIds((previous) => {
      const next = new Set(previous)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })
  }

  /** Kéo thẻ Kanban: đổi ngay trên giao diện, hoàn lại nếu server từ chối / bị huỷ xác nhận. */
  async function moveOrder(item, shippingStatus) {
    const previous = item.shippingStatus
    setOrders((list) => list.map((order) => (order.id === item.id ? { ...order, shippingStatus } : order)))
    markUpdating([item.id], true)
    const { failedIds } = await applyUpdate([item.id], { shippingStatus }, { title: `${item.code} → ${SHIPPING_STATUS_LABELS[shippingStatus]}` })
    markUpdating([item.id], false)
    if (failedIds.length) setOrders((list) => list.map((order) => (order.id === item.id ? { ...order, shippingStatus: previous } : order)))
  }

  async function setShipping(item, shippingStatus) {
    markUpdating([item.id], true)
    await applyUpdate([item.id], { shippingStatus }, { title: `${item.code} → ${SHIPPING_STATUS_LABELS[shippingStatus]}` })
    markUpdating([item.id], false)
  }

  async function bulkSet(set, title) {
    const ids = [...selectedIds]
    markUpdating(ids, true)
    const { failedIds } = await applyUpdate(ids, set, { title })
    markUpdating(ids, false)
    setSelectedIds(failedIds)
  }

  // ── xoá (thùng rác) có hoàn tác ──
  async function trashOrders(list) {
    if (!list.length) return
    const ids = list.map((item) => item.id)
    const ok = await confirm({
      title: 'Chuyển vào thùng rác',
      message: list.length === 1
        ? `Chuyển đơn ${list[0].code} — ${list[0].primaryName} vào thùng rác? Có thể khôi phục trong 30 ngày.`
        : `Chuyển ${list.length} đơn đã chọn vào thùng rác? Có thể khôi phục trong 30 ngày.`,
      confirmLabel: list.length === 1 ? 'Chuyển vào thùng rác' : `Chuyển ${list.length} đơn`,
      danger: true,
    })
    if (!ok) return
    try {
      if (ids.length === 1) await deleteCustomRequestApi(ids[0])
      else await bulkDeleteCustomRequestsApi(ids)
      setSelectedIds((previous) => previous.filter((id) => !ids.includes(id)))
      if (ids.includes(sheet.value)) sheet.close()
      setOrders((rows) => rows.filter((order) => !ids.includes(order.id)))
      toast.success(`Đã chuyển ${ids.length === 1 ? 'đơn' : `${ids.length} đơn`} vào thùng rác`, {
        action: {
          label: 'Hoàn tác',
          onClick: async () => {
            try {
              await restoreDeletedOrdersApi(ids, { confirmNegativeStock: true })
              toast.success('Đã khôi phục đơn')
              void loadOrders()
            } catch (err) {
              toast.error('Không khôi phục được', { description: err.message })
            }
          },
        },
        duration: 8000,
      })
      void loadOrders()
    } catch (err) {
      toast.error('Không thể chuyển vào thùng rác', { description: err.message })
    }
  }

  // ── xuất / in ──
  const selectedItems = () => selectedIds.map((id) => itemById.get(id)).filter(Boolean)

  async function runExport(message, task, failTitle) {
    setBusyMessage(message)
    try {
      await task()
    } catch (err) {
      toast.error(failTitle, { description: err.message || 'Thử lại sau.' })
    } finally {
      setBusyMessage('')
    }
  }

  const exportStamps = () => runExport(`Đang xuất PDF stamp (${selectedIds.length} đơn)…`, () => printTransferStamps(selectedItems()), 'Không xuất được PDF stamp')
  const exportVtpExcel = () => runExport(`Đang xuất Excel VTP (${selectedIds.length} đơn)…`, () => downloadVtpOrdersExcel(selectedItems()), 'Không xuất được Excel VTP')
  const exportProduction = () => runExport('Đang xuất danh sách sản phẩm cần làm…', async () => downloadProductionOrdersText(selectedItems()), 'Không xuất được danh sách sản phẩm')

  async function printVtp() {
    try {
      const { skipped } = await openVtpLabels(selectedIds)
      if (skipped) toast.info('In tem VTP', { description: `${skipped} đơn chưa có mã vận đơn nên bị bỏ qua.` })
    } catch (err) {
      toast.error('Không in được tem VTP', { description: err.message || 'Thử lại sau.' })
    }
  }

  async function copyConfirmation(item) {
    if (await copyText(buildCustomerOrderSummary(item))) toast.success(`Đã sao chép xác nhận đơn ${item.code}`)
    else toast.error('Không sao chép được', { description: 'Kiểm tra quyền clipboard của trình duyệt.' })
  }

  // Mọi handler đọc state mới nhất qua ref để danh sách menu / cột không phải dựng lại.
  const latest = useRef({})
  latest.current = { setShipping, trashOrders, copyConfirmation, openSheet: sheet.open, navigate }
  const menuHandlers = useMemo(
    () => ({
      open: (item) => latest.current.openSheet(item.id),
      openFull: (item) => latest.current.navigate(`/admin/orders/${item.id}`),
      copy: (item) => latest.current.copyConfirmation(item),
      setShipping: (item, status) => latest.current.setShipping(item, status),
      book: (ids, mode) => setVtp({ ids, mode }),
      delete: (item) => latest.current.trashOrders([item]),
    }),
    [],
  )

  function toggleSelect(id) {
    setSelectedIds((previous) => (previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]))
  }

  // ── thanh thao tác khi chọn nhiều ──
  function bulkActions() {
    const busy = Boolean(busyMessage)
    const dropdown = (label, icon, items) => (
      <DropdownMenu
        label={label}
        items={items}
        width="w-52"
        trigger={(props) => <Button size="sm" variant="secondary" icon={icon} iconRight="expand_more" disabled={busy} {...props}>{label}</Button>}
      />
    )
    return (
      <>
        {dropdown('Giao hàng', 'local_shipping', menuItems(SHIPPING_STATUS_OPTIONS, (value) => void bulkSet({ shippingStatus: value }, `Giao hàng: ${SHIPPING_STATUS_LABELS[value]}`)))}
        {dropdown('Làm hàng', 'flag', menuItems(ORDER_STATUS_OPTIONS, (value) => void bulkSet({ status: value }, `Làm hàng: ${ORDER_STATUS_OPTIONS.find((o) => o.value === value)?.label}`)))}
        {dropdown('Thanh toán', 'payments', menuItems(PAYMENT_STATUS_OPTIONS, (value) => void bulkSet({ paymentStatus: value }, `Thanh toán: ${PAYMENT_STATUS_OPTIONS.find((o) => o.value === value)?.label}`)))}
        {dropdown('Check tháng', 'fact_check', [
          { label: 'Đánh dấu đã check cuối tháng', icon: 'check_circle', onSelect: () => void bulkSet({ monthEndChecked: true }, 'Đã check cuối tháng') },
          { label: 'Bỏ đánh dấu check', icon: 'cancel', onSelect: () => void bulkSet({ monthEndChecked: false }, 'Bỏ check cuối tháng') },
        ])}
        {dropdown('Viettel Post', 'package_2', [
          { label: 'Lên đơn VTP', icon: 'local_shipping', onSelect: () => setVtp({ ids: selectedIds, mode: 'confirm' }) },
          { label: 'Lên đơn nháp VTP', icon: 'edit_note', onSelect: () => setVtp({ ids: selectedIds, mode: 'draft' }) },
          { label: 'In tem VTP', icon: 'print', onSelect: () => void printVtp() },
        ])}
        {dropdown('Xuất', 'download', [
          { label: 'Excel VTP', icon: 'table_view', onSelect: () => void exportVtpExcel() },
          { label: 'Stamp PDF', icon: 'picture_as_pdf', onSelect: () => void exportStamps() },
          { label: 'Sản phẩm cần làm (TXT)', icon: 'description', onSelect: () => void exportProduction() },
        ])}
        <Button size="sm" variant="danger" icon="delete" disabled={busy} onClick={() => void trashOrders(selectedItems())}>Xóa</Button>
      </>
    )
  }

  // ── hiển thị ──
  const activeCount = countActiveOrderFilters({ ...filters, q: search }) + (qf ? 1 : 0)
  const hasActiveFilter = activeCount > 0
  const safePage = Math.min(page, totalPages)
  const pageFrom = total ? (safePage - 1) * PAGE_SIZE + 1 : 0
  const pageTo = Math.min(safePage * PAGE_SIZE, total)
  const pageButtons = useMemo(() => buildPageButtons(totalPages, safePage), [totalPages, safePage])
  const truncated = wide && total > orders.length
  const empty = {
    icon: 'receipt_long',
    title: hasActiveFilter ? 'Không có đơn khớp bộ lọc' : 'Chưa có đơn',
    description: hasActiveFilter ? 'Bỏ bớt bộ lọc hoặc chọn một bộ lọc nhanh khác.' : 'Tạo đơn đầu tiên để bắt đầu theo dõi giao hàng.',
    action: hasActiveFilter ? <Button variant="secondary" size="sm" icon="filter_alt_off" onClick={resetFilters}>Xóa lọc</Button> : <Button as={Link} to="/admin/orders/new" size="sm" icon="add">Tạo đơn</Button>,
  }

  const content = (() => {
    if (error && !orders.length) {
      return <EmptyState icon="cloud_off" title="Không tải được đơn hàng" description={error} action={<Button variant="secondary" icon="refresh" onClick={() => void loadOrders()}>Thử lại</Button>} />
    }
    if (view === 'kanban') {
      return <OrderKanban items={items} loading={isLoading && !orders.length} dupCodes={dupCodes} movingIds={updatingIds} staggerKey={loadVersion} onOpen={(item) => sheet.open(item.id)} onMove={moveOrder} />
    }
    if (view === 'calendar') {
      return <OrderWeekView items={items} weekStart={weekStart} loading={isLoading && !orders.length} dupCodes={dupCodes} onWeekChange={setWeek} onOpen={(item) => sheet.open(item.id)} />
    }
    if (!isLgUp) {
      return (
        <div data-scroll-lock-scrollable className="h-full overflow-y-auto overscroll-contain pb-3 [-webkit-overflow-scrolling:touch]">
          {isLoading && !orders.length ? (
            <ManageUnifiedListMobileSkeleton />
          ) : (
            <ManageUnifiedListMobile
              items={items}
              selectedIds={selectedIds}
              dupCodes={dupCodes}
              updatingIds={updatingIds}
              menuHandlers={menuHandlers}
              empty={empty}
              onToggleSelect={toggleSelect}
              onOpen={(item) => sheet.open(item.id)}
              onSetShipping={setShipping}
            />
          )}
        </div>
      )
    }
    return (
      <OrdersTable
        items={items}
        loading={isLoading}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        bulkActions={bulkActions}
        dupCodes={dupCodes}
        menuHandlers={menuHandlers}
        onOpen={(item) => sheet.open(item.id)}
        empty={empty}
        staggerKey={loadVersion}
      />
    )
  })()

  const headerActions = (
    <>
      <div className="hidden items-center gap-2 lg:flex">
        <Button as={Link} to="/admin/orders/trash" variant="secondary" size="sm" icon="delete">Đã xóa</Button>
        <Button as={Link} to="/admin/orders/import" variant="secondary" size="sm" icon="upload_file">Import</Button>
        <Button variant="secondary" size="sm" icon="download" onClick={() => setExportOpen(true)}>Xuất Excel</Button>
      </div>
      <div className="lg:hidden">
        <DropdownMenu
          label="Thao tác khác"
          align="end"
          items={[
            { label: 'Đơn đã xóa', icon: 'delete', onSelect: () => navigate('/admin/orders/trash') },
            { label: 'Import đơn', icon: 'upload_file', onSelect: () => navigate('/admin/orders/import') },
            { label: 'Xuất Excel', icon: 'download', onSelect: () => setExportOpen(true) },
          ]}
          trigger={(props) => <IconButton icon="more_horiz" label="Thao tác khác" variant="secondary" {...props} />}
        />
      </div>
    </>
  )

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="shrink-0 space-y-3 px-4 pt-5 lg:px-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-heading font-semibold text-on-surface">Đơn hàng</h1>
            <p className="mt-0.5 text-dense text-warm-600" aria-live="polite">
              {view === 'calendar' ? 'Đơn ship trong tuần' : <><AnimatedNumber value={total} duration={0.5} className="font-medium text-on-surface" /> đơn{hasActiveFilter ? ' khớp bộ lọc' : ''}</>}
              {truncated ? <span className="text-warning"> · hiển thị {orders.length} đơn đầu, thu hẹp bộ lọc để xem đủ</span> : null}
              {qf && !truncated ? <span> · lọc nhanh trên {allItems.length} đơn đã tải</span> : null}
            </p>
          </div>
          {headerActions}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented size="md" label="Chế độ xem" value={view} onChange={setView} options={VIEW_OPTIONS} />
          <div className="relative min-w-0 flex-1 basis-56 sm:max-w-sm">
            <MaterialIcon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[1.15rem] text-outline" />
            <ImeInput
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm mã đơn, khách, SĐT, mã vận đơn…"
              aria-label="Tìm đơn"
              className="h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest pl-10 pr-3 text-sm text-on-surface outline-none transition-[border-color,box-shadow] placeholder:text-outline/75 hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12"
            />
          </div>
          <Button variant="secondary" icon="tune" aria-expanded={filtersOpen} aria-controls="order-filter-panel" onClick={() => setFiltersOpen((open) => !open)}>
            Bộ lọc
            {activeCount ? <span className="ml-0.5 rounded-full bg-primary-fixed px-1.5 font-num text-caption text-primary">{activeCount}</span> : null}
          </Button>
        </div>

        <SavedViews
          filters={filters}
          qf={qf}
          customViews={customViews}
          hasActiveFilter={hasActiveFilter}
          onApply={applyView}
          onClear={resetFilters}
          onSave={saveCurrentView}
          onRemove={removeCustomView}
        />
        <OrderFilters filters={filters} search={search} open={filtersOpen} onChange={patchFilters} onReset={resetFilters} />
        {view === 'calendar' && (filters.from || filters.to) ? (
          <p className="text-dense text-warm-600">Chế độ Lịch dùng ngày ship của tuần đang xem; khoảng ngày trong bộ lọc được bỏ qua.</p>
        ) : null}
      </div>

      {error && orders.length ? (
        <p className="mx-4 mt-3 shrink-0 rounded-field bg-danger-soft px-3 py-2 text-dense text-danger lg:mx-6" role="alert">{error}</p>
      ) : null}

      <div className="min-h-0 flex-1 px-4 pb-3 pt-3 lg:px-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${view}-${isLgUp ? 'lg' : 'sm'}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.fast, ease: easings.standard }}
            className="h-full min-h-0"
          >
            {content}
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false}>
        {!isLgUp && view === 'table' && selectedIds.length ? (
          <motion.div
            key="selection"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={springs.panel}
            className="glass-chrome shrink-0 border-t border-line px-3 py-2"
          >
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none]">
              <span className="shrink-0 text-body font-medium">Đã chọn <span className="font-num">{selectedIds.length}</span></span>
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>Bỏ chọn</Button>
              {bulkActions()}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {view === 'table' && !wide && total > 0 ? (
        <nav aria-label="Phân trang" className="flex shrink-0 items-center justify-between gap-2 border-t border-line bg-surface-container-lowest px-4 py-2 lg:px-6">
          <p className="text-dense text-warm-600"><span className="font-num">{pageFrom}–{pageTo}</span> / <span className="font-num">{total}</span> đơn</p>
          <div className="flex items-center gap-1">
            <IconButton icon="chevron_left" label="Trang trước" size="sm" disabled={safePage <= 1 || isLoading} onClick={() => setPage((current) => Math.max(1, current - 1))} />
            {pageButtons.map((entry, index) =>
              entry === '…' ? (
                <span key={`gap-${index}`} className="px-1 text-dense text-outline">…</span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  disabled={isLoading}
                  onClick={() => setPage(entry)}
                  aria-current={entry === safePage ? 'page' : undefined}
                  className={`h-8 min-w-8 rounded-item px-2 font-num text-dense font-medium transition-colors disabled:opacity-50 ${entry === safePage ? 'bg-primary text-on-primary' : 'text-on-surface hover:bg-warm-100'}`}
                >
                  {entry}
                </button>
              ),
            )}
            <IconButton icon="chevron_right" label="Trang sau" size="sm" disabled={safePage >= totalPages || isLoading} onClick={() => setPage((current) => Math.min(totalPages, current + 1))} />
          </div>
        </nav>
      ) : null}

      <OrderQuickView
        orderId={sheet.value}
        onClose={sheet.close}
        applyUpdate={applyUpdate}
        refreshKey={sheetRefresh}
        onChanged={(order) => mergeOrders([order])}
        onBook={(ids, mode) => setVtp({ ids, mode })}
        onDelete={(order) => void trashOrders([{ id: order.id, code: getInvoiceCode(order), primaryName: order.customerName || 'Khách' }])}
      />
      <VtpBookingDialog
        open={Boolean(vtp)}
        mode={vtp?.mode || 'confirm'}
        orderIds={vtp?.ids || []}
        onClose={() => setVtp(null)}
        onDone={() => {
          setSelectedIds([])
          setSheetRefresh((value) => value + 1)
          void loadOrders()
        }}
      />
      <ExportOrdersExcelModal open={exportOpen} orders={exportOrders} onClose={() => setExportOpen(false)} />
      <LoadingOverlay open={Boolean(busyMessage)} message={busyMessage || 'Đang xử lý...'} />
      {resultDialog}
      {confirmDialog}
    </div>
  )
}

export default AdminManagePage

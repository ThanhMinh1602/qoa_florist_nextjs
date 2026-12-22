import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  bulkDeleteCustomRequestsApi,
  deleteCustomRequestApi,
  fetchCustomRequestsApi,
  updateCustomRequestApi,
} from '../../../api/notificationsApi'
import LoadingOverlay from '../../../components/common/LoadingOverlay'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Button, IconButton } from '../../../components/ui'
import { openVtpLabels } from '../../../api/vtpApi'
import VtpBookingDialog from '../components/VtpBookingDialog'
import { useDialog } from '../../../context/DialogContext'
import { stockConfirmationMessage } from '../../../utils/stockConfirmation'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { buildUnifiedManageItems } from '../../../utils/buildUnifiedManageItems'
import {
  EMPTY_ORDER_FILTERS,
  parseOrderFiltersFromSearch,
  serializeOrderFilters,
  toOrderListQuery,
} from '../../../utils/orderFilters'
import { downloadVtpOrdersExcel } from '../../../utils/exportVtpOrdersExcel'
import { downloadProductionOrdersText } from '../../../utils/exportProductionOrdersText'
import { printTransferStamps } from '../../../utils/printTransferStamps'
import ManageUnifiedTable, { ManageUnifiedTableHeader, ManageUnifiedTableSkeleton } from '../components/ManageUnifiedTable'
import ManageUnifiedGrid, { ManageUnifiedGridSkeleton } from '../components/ManageUnifiedGrid'
import ExportOrdersExcelModal from '../components/ExportOrdersExcelModal'
import NotificationBell from '../components/NotificationBell'
import OrderFilters from '../components/OrderFilters'
import ManageUnifiedListMobile, {
  ManageUnifiedListMobileSkeleton,
} from '../mobile/ManageUnifiedListMobile'

const PAGE_SIZE = 25
const SEARCH_DEBOUNCE_MS = 300
const EXPORT_LIMIT = 2000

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

function AdminManagePage() {
  const { alert, confirm } = useDialog()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const highlightId = searchParams.get('highlight')
  const filters = useMemo(() => parseOrderFiltersFromSearch(searchParams), [searchParams])
  const [orders, setOrders] = useState([])
  const [exportOrders, setExportOrders] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState(() => searchParams.get('q') || '')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState([])
  const [isLoadingOrders, setIsLoadingOrders] = useState(true)
  const [busy, setBusy] = useState(false)
  const [busyMessage, setBusyMessage] = useState('Đang xử lý...')
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [vtpMode, setVtpMode] = useState(null)
  const isLgUp = useIsLgUp()
  const listScrollRef = useRef(null)
  const [listScrollbarWidth, setListScrollbarWidth] = useState(0)
  const skipScrollOnMount = useRef(true)
  const lastScrollTopRef = useRef(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [viewMode, setViewMode] = useState('table')
  const reduceMotion = useReducedMotion()
  const loadSeqRef = useRef(0)

  useEffect(() => {
    try {
      if (window.localStorage.getItem('qoa:orders:view') === 'grid') setViewMode('grid')
    } catch {
      // Trình duyệt có thể tắt lưu trữ cục bộ.
    }
  }, [])

  function toggleViewMode() {
    const nextMode = viewMode === 'table' ? 'grid' : 'table'
    setViewMode(nextMode)
    try {
      window.localStorage.setItem('qoa:orders:view', nextMode)
    } catch {
      // Vẫn chuyển chế độ xem khi không lưu được tùy chọn.
    }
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
      setSearchParams(serializeOrderFilters({ ...filters, q: next }), { replace: true })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search, filters, setSearchParams])

  const listQuery = useMemo(
    () => toOrderListQuery(filters, { page, limit: PAGE_SIZE }),
    [page, filters],
  )

  function patchFilters(patch) {
    setPage(1)
    setSearchParams(serializeOrderFilters({ ...filters, ...patch }), { replace: true })
  }

  function resetFilters() {
    pushedQRef.current = ''
    setSearch('')
    setPage(1)
    setSearchParams(serializeOrderFilters(EMPTY_ORDER_FILTERS), { replace: true })
  }

  const loadOrders = useCallback(async () => {
    const seq = ++loadSeqRef.current
    setIsLoadingOrders(true)
    setError('')
    try {
      const result = await fetchCustomRequestsApi(listQuery)
      if (seq !== loadSeqRef.current) return
      const rows = Array.isArray(result.data) ? result.data : []
      setOrders(rows)
      const pagination = result.pagination || {}
      const nextTotal =
        pagination.total != null ? Number(pagination.total) : rows.length
      const nextTotalPages =
        pagination.totalPages != null
          ? Math.max(1, Number(pagination.totalPages))
          : Math.max(1, Math.ceil(nextTotal / PAGE_SIZE))
      setTotal(Number.isFinite(nextTotal) ? nextTotal : rows.length)
      setTotalPages(Number.isFinite(nextTotalPages) ? nextTotalPages : 1)
      if (page > nextTotalPages) setPage(nextTotalPages)
    } catch (err) {
      if (seq !== loadSeqRef.current) return
      setError(err.message || 'Không thể tải danh sách.')
    } finally {
      if (seq === loadSeqRef.current) setIsLoadingOrders(false)
    }
  }, [listQuery, page])

  useEffect(() => {
    loadOrders()
    function handleNewRequest() {
      loadOrders()
    }
    window.addEventListener('qoa:request:new', handleNewRequest)
    return () => window.removeEventListener('qoa:request:new', handleNewRequest)
  }, [loadOrders])

  useEffect(() => {
    if (!exportOpen) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const result = await fetchCustomRequestsApi({
          ...toOrderListQuery(filters, { page: 1, limit: EXPORT_LIMIT }),
        })
        if (!cancelled) setExportOrders(result.data || [])
      } catch {
        if (!cancelled) setExportOrders([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [exportOpen, filters])

  const unifiedItems = useMemo(() => buildUnifiedManageItems(orders), [orders])

  useEffect(() => {
    if (!isLgUp || viewMode !== 'table' || !listScrollRef.current) return undefined
    const scrollable = listScrollRef.current
    const updateWidth = () => setListScrollbarWidth(scrollable.offsetWidth - scrollable.clientWidth)
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(scrollable)
    if (scrollable.firstElementChild) observer.observe(scrollable.firstElementChild)
    return () => observer.disconnect()
  }, [isLgUp, isLoadingOrders, unifiedItems, viewMode])
  const safePage = Math.min(page, totalPages)
  const pageFrom = total ? (safePage - 1) * PAGE_SIZE + 1 : 0
  const pageTo = Math.min(safePage * PAGE_SIZE, total)
  const pageButtons = useMemo(
    () => buildPageButtons(totalPages, safePage),
    [totalPages, safePage],
  )

  useEffect(() => {
    if (skipScrollOnMount.current) {
      skipScrollOnMount.current = false
      return
    }
    listScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' })
    lastScrollTopRef.current = 0
  }, [safePage])

  useEffect(() => {
    setSelectedIds((previous) => previous.filter((id) => unifiedItems.some((item) => item.id === id)))
  }, [unifiedItems])

  useEffect(() => {
    if (!highlightId) return
    navigate(`/admin/orders/${highlightId}`, { replace: true })
  }, [highlightId, navigate])

  function handleSelectOrder(item) {
    if (selectedIds.length > 0) {
      if (!busy) toggleSelect(item.id)
      return
    }
    window.open(`/admin/orders/${item.id}`, '_blank', 'noopener,noreferrer')
  }

  function toggleSelect(id) {
    setSelectedIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    )
  }

  function toggleSelectAll(checked) {
    if (!checked) {
      setSelectedIds((previous) => previous.filter((id) => !unifiedItems.some((item) => item.id === id)))
      return
    }
    setSelectedIds((previous) => {
      const next = new Set(previous)
      unifiedItems.forEach((item) => next.add(item.id))
      return Array.from(next)
    })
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
      setOrders((items) => items.map((item) => (item.id === id ? result.data : item)))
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
      setOrders((items) => items.map((item) => (item.id === id ? result.data : item)))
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

  async function handleDelete(item) {
    if (busy) return
    const ok = await confirm({
      title: 'Chuyển vào thùng rác',
      message: `Chuyển đơn “${item.code} — ${item.primaryName}” vào thùng rác? Có thể khôi phục trong 30 ngày.`,
      confirmLabel: 'Chuyển vào thùng rác',
      variant: 'danger',
    })
    if (!ok) return

    setBusyMessage('Đang chuyển vào thùng rác...')
    setBusy(true)
    try {
      await deleteCustomRequestApi(item.id)
      setSelectedIds((previous) => previous.filter((id) => id !== item.id))
      setBusy(false)
      await loadOrders()
    } catch (err) {
      setBusy(false)
      await alert({
        title: 'Không thể xóa',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    }
  }

  async function handleBulkDelete() {
    if (busy || selectedIds.length === 0) return
    const ok = await confirm({
      title: 'Chuyển vào thùng rác',
      message: `Chuyển ${selectedIds.length} đơn đã chọn vào thùng rác? Có thể khôi phục trong 30 ngày.`,
      confirmLabel: `Chuyển ${selectedIds.length} đơn`,
      variant: 'danger',
    })
    if (!ok) return

    const ids = [...selectedIds]
    setBusyMessage(`Đang chuyển ${ids.length} đơn vào thùng rác...`)
    setBusy(true)
    try {
      await bulkDeleteCustomRequestsApi(ids)
      setSelectedIds([])
      setBusy(false)
      await loadOrders()
    } catch (err) {
      setBusy(false)
      await alert({
        title: 'Không thể chuyển vào thùng rác',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    }
  }

  function getSelectedOrders() {
    return selectedIds
      .map((id) => unifiedItems.find((item) => item.id === id))
      .filter(Boolean)
  }

  async function handlePrintStamps() {
    if (busy || selectedIds.length === 0) return
    const selectedOrders = getSelectedOrders()
    setBusyMessage(`Đang xuất PDF stamp (${selectedOrders.length} đơn)...`)
    setBusy(true)
    try {
      await printTransferStamps(selectedOrders)
    } catch (err) {
      await alert({
        title: 'Không thể xuất PDF stamp',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleExportVtp() {
    if (busy || selectedIds.length === 0) return
    const selectedOrders = getSelectedOrders()
    setBusyMessage(`Đang xuất Excel VTP (${selectedOrders.length} đơn)...`)
    setBusy(true)
    try {
      await downloadVtpOrdersExcel(selectedOrders)
    } catch (err) {
      await alert({
        title: 'Không thể xuất Excel VTP',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleExportProduction() {
    if (busy || selectedIds.length === 0) return
    const selectedOrders = getSelectedOrders()
    setBusyMessage(`Đang xuất TXT sản phẩm cần làm (${selectedOrders.length} đơn)...`)
    setBusy(true)
    try {
      downloadProductionOrdersText(selectedOrders)
    } catch (err) {
      await alert({
        title: 'Không thể xuất sản phẩm cần làm',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handlePrintVtp() {
    try {
      const { skipped } = await openVtpLabels(selectedIds)
      if (skipped) await alert({ title: 'In tem VTP', message: `${skipped} đơn chưa có mã vận đơn nên bị bỏ qua.`, variant: 'info' })
    } catch (err) {
      await alert({ title: 'Không in được tem VTP', message: err.message || 'Thử lại sau.', variant: 'error' })
    }
  }

  const selectedCount = selectedIds.length

  function renderSelectionActions() {
    if (selectedCount === 0) return null
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-primary/6 px-3 py-2" role="toolbar" aria-label="Thao tác với đơn đã chọn">
        <span className="text-[13px] font-semibold text-primary" aria-live="polite">{selectedCount} đơn đã chọn</span>
        <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
          Bỏ chọn
        </Button>
        <Button size="sm" variant="secondary" icon="picture_as_pdf" disabled={busy} onClick={() => void handlePrintStamps()}>
          Xuất stamp PDF
        </Button>
        <Button size="sm" variant="secondary" icon="table_view" disabled={busy} onClick={() => void handleExportVtp()}>
          Xuất VTP
        </Button>
        <Button size="sm" variant="secondary" icon="local_shipping" disabled={busy} onClick={() => setVtpMode('confirm')}>
          Lên đơn VTP
        </Button>
        <Button size="sm" variant="secondary" icon="edit_note" disabled={busy} onClick={() => setVtpMode('draft')}>
          Lên đơn nháp VTP
        </Button>
        <Button size="sm" variant="secondary" icon="print" disabled={busy} onClick={() => void handlePrintVtp()}>
          In tem VTP
        </Button>
        <Button size="sm" variant="secondary" icon="description" disabled={busy} onClick={() => void handleExportProduction()}>
          Xuất SP cần làm TXT
        </Button>
        <Button size="sm" variant="danger" icon="delete" disabled={busy} onClick={() => void handleBulkDelete()}>
          Xóa
        </Button>
      </div>
    )
  }

  function renderPaginationBar() {
    if (total === 0) return null
    return (
      <nav aria-label="Phân trang" className="flex items-center justify-between gap-2 px-3 py-2 lg:px-4">
        <p className="text-[13px] tabular-nums text-on-surface-variant">
          {pageFrom}–{pageTo} / {total} đơn
        </p>
        <div className="flex items-center gap-1">
          <IconButton
            icon="chevron_left"
            label="Trang trước"
            disabled={safePage <= 1 || isLoadingOrders}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          />
          {pageButtons.map((item, index) =>
            item === '…' ? (
              <span key={`gap-${index}`} className="px-1 text-[13px] text-outline">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                disabled={isLoadingOrders}
                onClick={() => setPage(item)}
                aria-current={item === safePage ? 'page' : undefined}
                className={[
                  'h-10 min-w-10 rounded-xl px-2 text-[13px] font-medium tabular-nums transition-colors disabled:opacity-50',
                  item === safePage
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface hover:bg-surface-container',
                ].join(' ')}
              >
                {item}
              </button>
            ),
          )}
          <IconButton
            icon="chevron_right"
            label="Trang sau"
            disabled={safePage >= totalPages || isLoadingOrders}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          />
        </div>
      </nav>
    )
  }

  const showPagination = total > 0
  const emptyLabel =
    filters.q?.trim() ||
    filters.status ||
    filters.shippingStatus ||
    filters.paymentStatus ||
    filters.duplicates ||
    filters.from ||
    filters.to ||
    filters.ids
      ? 'Không có đơn khớp bộ lọc'
      : 'Chưa có đơn'

  function renderPage() {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
        <header className="shrink-0 border-b border-line bg-surface-container-lowest">
          <div className="flex items-center gap-2 px-3 py-2.5 lg:px-6">
            <h1 className="min-w-0 flex-1 truncate font-display text-lg text-primary lg:text-xl">
              Đơn hàng
            </h1>
            {isLgUp ? (
              <div className="flex shrink-0 items-center gap-2">
                <NotificationBell compact />
                <Button as={Link} to="/admin/orders/trash" variant="secondary" icon="delete">
                  Đã xóa
                </Button>
                <Button variant="secondary" icon="download" onClick={() => setExportOpen(true)}>
                  Xuất Excel
                </Button>
                <Button as={Link} to="/admin/orders/import" variant="secondary" icon="upload_file">
                  Import
                </Button>
                <Button as={Link} to="/admin/orders/new" icon="add">
                  Lên đơn
                </Button>
              </div>
            ) : (
              <>
                <IconButton icon="delete" label="Đơn đã xóa" variant="secondary" onClick={() => navigate('/admin/orders/trash')} />
                <IconButton icon="upload_file" label="Import" variant="secondary" onClick={() => navigate('/admin/orders/import')} />
                <IconButton icon="download" label="Xuất Excel" variant="secondary" onClick={() => setExportOpen(true)} />
                <IconButton icon="add" label="Lên đơn" variant="primary" onClick={() => navigate('/admin/orders/new')} />
              </>
            )}
          </div>

          <div className="bg-surface-container-low/60">
            <div className="space-y-2 px-3 pb-3 pt-2 lg:px-4">
                {!isLgUp ? renderSelectionActions() : null}

                <div className="flex min-w-0 items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <OrderFilters
                      filters={filters}
                      search={search}
                      onSearchChange={setSearch}
                      onChange={patchFilters}
                      onReset={resetFilters}
                      expanded={filtersOpen}
                      onToggleExpanded={() => setFiltersOpen((open) => !open)}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={toggleViewMode}
                    aria-pressed={viewMode === 'grid'}
                    aria-label={viewMode === 'table' ? 'Chuyển sang dạng lưới' : isLgUp ? 'Chuyển sang dạng bảng' : 'Chuyển sang dạng danh sách'}
                    title={viewMode === 'table' ? 'Chuyển sang dạng lưới' : isLgUp ? 'Chuyển sang dạng bảng' : 'Chuyển sang dạng danh sách'}
                    className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface-container-lowest text-primary shadow-card transition-[background-color,transform] duration-200 hover:bg-surface-container-low active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={viewMode}
                        initial={reduceMotion ? false : { opacity: 0, rotate: -35, scale: 0.7 }}
                        animate={{ opacity: 1, rotate: 0, scale: 1 }}
                        exit={reduceMotion ? undefined : { opacity: 0, rotate: 35, scale: 0.7 }}
                        transition={{ duration: reduceMotion ? 0 : 0.16 }}
                        className="inline-flex"
                      >
                        <MaterialIcon name={viewMode === 'table' ? 'grid_view' : 'table_rows'} className="text-lg" />
                      </motion.span>
                    </AnimatePresence>
                  </button>
                </div>

                {isLgUp ? renderSelectionActions() : null}
              </div>
            </div>
        </header>

        {error ? (
          <p className="mx-3 mt-2 shrink-0 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger lg:mx-4" role="alert">
            {error}
          </p>
        ) : null}

        <AnimatePresence initial={false}>
          {isLgUp && viewMode === 'table' && (isLoadingOrders || unifiedItems.length > 0) ? (
            <motion.div
              key="table-header"
              initial={reduceMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="shrink-0 overflow-hidden px-3 pt-3 lg:px-4"
            >
              <div style={{ marginRight: listScrollbarWidth }}>
                <ManageUnifiedTableHeader
                  items={unifiedItems}
                  selectedIds={selectedIds}
                  onToggleSelectAll={toggleSelectAll}
                  selectable={!isLoadingOrders}
                />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div
          ref={listScrollRef}
          data-scroll-lock-scrollable
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 touch-pan-y [overflow-anchor:none] [-webkit-overflow-scrolling:touch] px-3 pb-3 lg:px-4"
          aria-busy={isLoadingOrders || undefined}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={viewMode}
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, transition: { duration: 0.14 } }}
              transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
              className="w-full"
            >
              {isLoadingOrders ? (
                viewMode === 'grid' ? (
                  <ManageUnifiedGridSkeleton cards={12} />
                ) : isLgUp ? (
                  <ManageUnifiedTableSkeleton rows={8} />
                ) : (
                  <ManageUnifiedListMobileSkeleton rows={8} />
                )
              ) : viewMode === 'grid' ? (
                <ManageUnifiedGrid
                  items={unifiedItems}
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelect}
                  onSelect={handleSelectOrder}
                  onDelete={handleDelete}
                  onShippingStatusChange={handleShippingStatusChange}
                  onOrderStatusChange={handleOrderStatusChange}
                  busy={busy}
                  updatingId={updatingId}
                  emptyLabel={emptyLabel}
                />
              ) : isLgUp ? (
                <ManageUnifiedTable
                  items={unifiedItems}
                  startIndex={pageFrom}
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelect}
                  onSelect={handleSelectOrder}
                  onDelete={handleDelete}
                  onShippingStatusChange={handleShippingStatusChange}
                  onOrderStatusChange={handleOrderStatusChange}
                  busy={busy}
                  updatingId={updatingId}
                  emptyLabel={emptyLabel}
                />
              ) : (
                <ManageUnifiedListMobile
                  items={unifiedItems}
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelect}
                  onSelect={handleSelectOrder}
                  onDelete={handleDelete}
                  onShippingStatusChange={handleShippingStatusChange}
                  onOrderStatusChange={handleOrderStatusChange}
                  busy={busy}
                  updatingId={updatingId}
                  emptyLabel={emptyLabel}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {showPagination ? (
          <div className="relative z-10 mt-auto shrink-0 border-t border-line bg-surface-container-lowest">
            {renderPaginationBar()}
          </div>
        ) : null}

        <VtpBookingDialog open={Boolean(vtpMode)} mode={vtpMode || 'confirm'} orderIds={selectedIds} onClose={() => setVtpMode(null)} onDone={() => { setSelectedIds([]); loadOrders() }} />
        <ExportOrdersExcelModal open={exportOpen} orders={exportOrders} onClose={() => setExportOpen(false)} />
        <LoadingOverlay open={busy} message={busyMessage} />
      </div>
    )
  }

  return renderPage()
}

export default AdminManagePage

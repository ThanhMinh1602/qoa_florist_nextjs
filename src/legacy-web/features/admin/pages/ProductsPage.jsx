import { ImeInput } from '../../../components/common/ImeTextField'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import LoadingOverlay from '../../../components/common/LoadingOverlay'
import {
  activateProductApi,
  bulkDeleteProductsApi,
  deactivateProductApi,
  deleteProductApi,
  fetchProductsApi,
  restockProductApi,
} from '../../../api/productsApi'
import { useDialog } from '../../../context/DialogContext'
import { useProducts } from '../../../hooks/swr'
import { formatMoney } from '../../../utils/money'
import { formatProductStockLabel } from '../../../utils/productColors'
import { cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import ProductColorSwatches from '../components/ProductColorSwatches'
import AdminTablePagination from '../components/AdminTablePagination'
import AdminFloatingMenu from '../components/AdminFloatingMenu'
import AdminPageHeader from '../components/AdminPageHeader'
import { Badge, Button, Card, EmptyState, IconButton, Skeleton, Table, Td, Th, Toolbar, Tr } from '../../../components/ui'
import QuickRestockDialog from '../components/QuickRestockDialog'
import ProductsListMobile, { ProductsListMobileSkeleton } from '../mobile/ProductsListMobile'

const PAGE_SIZE = 10
const SEARCH_DEBOUNCE_MS = 300
const SCROLL_TOGGLE_DELTA = 8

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

const actionBtnClass =
  'inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong bg-surface-container-lowest text-xs font-semibold transition hover:border-primary/30 hover:bg-surface-container-low disabled:opacity-50'


function ProductMoreMenu({ product, disabled, onRestock, onHide, onShow, onDelete }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  return (
    <div className="relative shrink-0" ref={rootRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className={`${actionBtnClass} text-on-surface-variant`}
        title="Thêm"
        aria-label="Thêm thao tác"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <MaterialIcon name="more_vert" className="text-base" />
      </button>
      <AdminFloatingMenu open={open} anchorRef={rootRef} onClose={() => setOpen(false)} className="min-w-[10rem]">
          <button
            type="button"
            role="menuitem"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              onRestock?.(product)
            }}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
          >
            <MaterialIcon name="add_box" className="text-base text-primary" />
            Nhập kho
          </button>
          {product.active ? (
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setOpen(false)
                onHide(product)
              }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
            >
              <MaterialIcon name="visibility_off" className="text-base text-on-surface-variant" />
              Ẩn sản phẩm
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setOpen(false)
                onShow(product)
              }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
            >
              <MaterialIcon name="visibility" className="text-base text-success" />
              Hiện sản phẩm
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              onDelete(product)
            }}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
          >
            <MaterialIcon name="delete" className="text-base" />
            Xóa sản phẩm
          </button>
      </AdminFloatingMenu>
    </div>
  )
}

function ProductActionButtons({ product, disabled, onRestock, onToggleActive, onDelete }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onRestock?.(product)}
        className={`${actionBtnClass} text-primary`}
        title="Nhập kho"
        aria-label={`Nhập kho ${product.name}`}
      >
        <MaterialIcon name="add_box" className="text-base" />
      </button>
      <ProductMoreMenu
        product={product}
        disabled={disabled}
        onRestock={onRestock}
        onHide={(item) => onToggleActive(item, false)}
        onShow={(item) => onToggleActive(item, true)}
        onDelete={onDelete}
      />
    </div>
  )
}

function ProductThumb({ product }) {
  const src = product.mainImage || product.images?.find((image) => image.isMain)?.url || product.images?.[0]?.url
  if (!src) {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-container text-outline">
        <MaterialIcon name="image" className="text-lg" />
      </div>
    )
  }
  return (
    <img
      src={cloudinaryUrl(src, { width: 80 })}
      alt=""
      className="h-11 w-11 shrink-0 rounded-lg bg-surface-container object-cover"
      loading="lazy"
      decoding="async"
    />
  )
}

function ProductsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const lowStockOnly = new URLSearchParams(location.search).get('stock') === 'low'
  const { alert, confirm } = useDialog()
  const {
    products,
    isLoading,
    error: productsError,
    mutate: mutateProducts,
  } = useProducts()
  const [isBusy, setIsBusy] = useState(false)
  const [busyMessage, setBusyMessage] = useState('Đang xử lý...')
  const [restockProduct, setRestockProduct] = useState(null)
  const [restockBusy, setRestockBusy] = useState(false)
  const [restockError, setRestockError] = useState('')
  const [search, setSearch] = useState('')
  const [desktopPage, setDesktopPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState([])
  const isLgUp = useIsLgUp()
  const error = productsError?.message || ''

  const [page, setPage] = useState(1)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [pagedProducts, setPagedProducts] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [isLoadingPage, setIsLoadingPage] = useState(true)
  const [pageError, setPageError] = useState('')
  const [mobileReloadToken, setMobileReloadToken] = useState(0)
  const loadSeqRef = useRef(0)
  const listScrollRef = useRef(null)
  const skipScrollOnMount = useRef(true)
  const lastScrollTopRef = useRef(0)
  const [toolsOpen, setToolsOpen] = useState(true)

  useEffect(() => {
    const notice = location.state?.notice
    if (!notice) return
    navigate(location.pathname, { replace: true, state: null })
    void alert({
      title: notice.title || 'Thành công',
      message: notice.message || '',
      variant: notice.variant || 'success',
    })
  }, [alert, location.pathname, location.state, navigate])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = search.trim()
      setDebouncedSearch(next)
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadMobileProducts = useCallback(async () => {
    if (isLgUp) return
    const seq = ++loadSeqRef.current
    setIsLoadingPage(true)
    setPageError('')
    try {
      const result = await fetchProductsApi({
        page,
        limit: PAGE_SIZE,
        q: debouncedSearch,
        stock: lowStockOnly ? 'low' : undefined,
      })
      if (seq !== loadSeqRef.current) return
      const rows = Array.isArray(result.data) ? result.data : []
      setPagedProducts(rows)
      const pagination = result.pagination || {}
      const nextTotal = pagination.total != null ? Number(pagination.total) : rows.length
      const nextTotalPages =
        pagination.totalPages != null
          ? Math.max(1, Number(pagination.totalPages))
          : Math.max(1, Math.ceil(nextTotal / PAGE_SIZE))
      setTotal(Number.isFinite(nextTotal) ? nextTotal : rows.length)
      setTotalPages(Number.isFinite(nextTotalPages) ? nextTotalPages : 1)
      if (page > nextTotalPages) setPage(nextTotalPages)
    } catch (err) {
      if (seq !== loadSeqRef.current) return
      setPageError(err.message || 'Không thể tải danh sách.')
    } finally {
      if (seq === loadSeqRef.current) setIsLoadingPage(false)
    }
  }, [isLgUp, page, debouncedSearch, lowStockOnly])

  useEffect(() => {
    void loadMobileProducts()
  }, [loadMobileProducts, mobileReloadToken])

  const load = useCallback(async () => {
    await mutateProducts()
    setMobileReloadToken((token) => token + 1)
  }, [mutateProducts])

  const safePage = Math.min(page, totalPages)
  const pageFrom = total ? (safePage - 1) * PAGE_SIZE + 1 : 0
  const pageTo = Math.min(safePage * PAGE_SIZE, total)
  const pageButtons = useMemo(
    () => buildPageButtons(totalPages, safePage),
    [totalPages, safePage],
  )

  useEffect(() => {
    if (isLgUp || skipScrollOnMount.current) {
      skipScrollOnMount.current = false
      return
    }
    listScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    setToolsOpen(true)
    lastScrollTopRef.current = 0
  }, [safePage, isLgUp])

  useEffect(() => {
    if (isLgUp) {
      setToolsOpen(true)
      return undefined
    }
    const el = listScrollRef.current
    if (!el) return undefined
    const onScroll = () => {
      const top = el.scrollTop
      const delta = top - lastScrollTopRef.current
      lastScrollTopRef.current = top
      if (top <= 12) {
        setToolsOpen(true)
        return
      }
      if (delta > SCROLL_TOGGLE_DELTA) setToolsOpen(false)
      else if (delta < -SCROLL_TOGGLE_DELTA) setToolsOpen(true)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [isLgUp, isLoadingPage])

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    const inventory = lowStockOnly
      ? products.filter((item) => {
          if (!item.active) return false
          if (Number(item.stock) <= 5) return true
          return (item.colors || []).some((color) => Number(color.stock) <= 5)
        })
      : products
    if (!keyword) return inventory
    return inventory.filter((item) =>
      [item.code, item.name, item.description, ...(item.categories || []).map((c) => c.name)]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
    )
  }, [products, search, lowStockOnly])

  const desktopPageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const desktopSafePage = Math.min(desktopPage, desktopPageCount)
  const desktopProducts = filtered.slice((desktopSafePage - 1) * PAGE_SIZE, desktopSafePage * PAGE_SIZE)
  const desktopIds = desktopProducts.map((item) => item.id)

  const mobileList = isLgUp ? filtered : pagedProducts
  const mobileIds = useMemo(() => mobileList.map((item) => item.id), [mobileList])
  const allMobileSelected =
    mobileIds.length > 0 && mobileIds.every((id) => selectedIds.includes(id))

  const allFilteredSelected =
    desktopIds.length > 0 && desktopIds.every((id) => selectedIds.includes(id))
  const selectedCount = selectedIds.length

  function toggleSelect(id) {
    setSelectedIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    )
  }

  function toggleSelectAllMobile() {
    setSelectedIds((previous) => {
      if (allMobileSelected) {
        return previous.filter((id) => !mobileIds.includes(id))
      }
      return [...new Set([...previous, ...mobileIds])]
    })
  }

  function toggleSelectAllFiltered() {
    setSelectedIds((previous) => {
      if (allFilteredSelected) {
        return previous.filter((id) => !desktopIds.includes(id))
      }
      return [...new Set([...previous, ...desktopIds])]
    })
  }

  function clearSelection() {
    setSelectedIds([])
  }





  function openCreate() {
    if (isBusy) return
    navigate('/admin/products/new')
  }

  function openEdit(product) {
    if (isBusy) return
    navigate(`/admin/products/${product.id}`)
  }

  function openRestock(product) {
    if (isBusy || restockBusy) return
    setRestockError('')
    setRestockProduct(product)
  }

  function closeRestock() {
    if (restockBusy) return
    setRestockProduct(null)
    setRestockError('')
  }

  async function handleRestock(payload) {
    if (!restockProduct || restockBusy) return
    setRestockBusy(true)
    setRestockError('')
    try {
      await restockProductApi(restockProduct.id, payload)
      setRestockProduct(null)
      await load()
      await alert({
        title: 'Đã nhập kho',
        message: `Đã cộng tồn cho “${restockProduct.name}”.`,
        variant: 'success',
      })
    } catch (err) {
      setRestockError(err.message || 'Không thể nhập kho.')
    } finally {
      setRestockBusy(false)
    }
  }

  async function handleDeactivate(product) {
    if (isBusy) return
    const ok = await confirm({
      title: 'Ẩn sản phẩm',
      message: `Ẩn “${product.name}”? Sản phẩm vẫn còn trong danh sách, chỉ không hiện trên shop.`,
      confirmLabel: 'Ẩn',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await deactivateProductApi(product.id)
      await load()
    } catch (err) {
      await alert({
        title: 'Không thể cập nhật',
        message: err.message || 'Không thể cập nhật.',
        variant: 'error',
      })
    }
  }

  async function handleActivate(product) {
    if (isBusy) return
    try {
      await activateProductApi(product.id)
      await load()
    } catch (err) {
      await alert({
        title: 'Không thể cập nhật',
        message: err.message || 'Không thể cập nhật.',
        variant: 'error',
      })
    }
  }

  async function handleDelete(product) {
    if (isBusy) return
    const ok = await confirm({
      title: 'Xóa sản phẩm',
      message: `Xóa mềm “${product.name}”? Sản phẩm sẽ biến mất khỏi danh sách quản lý và shop (không xóa vĩnh viễn).`,
      confirmLabel: 'Xóa',
      variant: 'danger',
    })
    if (!ok) return


    setBusyMessage('Đang xóa sản phẩm...')
    setIsBusy(true)
    await new Promise((resolve) => setTimeout(resolve, 80))
    try {
      await deleteProductApi(product.id)
      setSelectedIds((previous) => previous.filter((id) => id !== product.id))
      await load()
      setIsBusy(false)
      await alert({
        title: 'Đã xóa',
        message: `“${product.name}” đã được xóa mềm.`,
        variant: 'success',
      })
    } catch (err) {
      setIsBusy(false)
      await alert({
        title: 'Không thể xóa',
        message: err.message || 'Không thể xóa.',
        variant: 'error',
      })
    }
  }

  async function handleBulkDelete() {
    if (isBusy || selectedIds.length === 0) return
    const ok = await confirm({
      title: 'Xóa nhiều sản phẩm',
      message: `Xóa mềm ${selectedIds.length} sản phẩm đã chọn? Chúng sẽ biến mất khỏi danh sách quản lý và shop.`,
      confirmLabel: `Xóa ${selectedIds.length} sản phẩm`,
      variant: 'danger',
    })
    if (!ok) return


    const ids = [...selectedIds]
    setBusyMessage(`Đang xóa ${ids.length} sản phẩm...`)
    setIsBusy(true)
    await new Promise((resolve) => setTimeout(resolve, 80))
    try {
      const result = await bulkDeleteProductsApi(ids)
      clearSelection()
      await load()
      setIsBusy(false)
      await alert({
        title: 'Đã xóa',
        message: result.message || `Đã xóa mềm ${ids.length} sản phẩm.`,
        variant: 'success',
      })
    } catch (err) {
      setIsBusy(false)
      await alert({
        title: 'Không thể xóa',
        message: err.message || 'Không thể xóa.',
        variant: 'error',
      })
    }
  }


  // Mobile: shell giống đơn hàng — header / list / pagination
  if (!isLgUp) {
    const iconBtn =
      'inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line-strong text-primary hover:bg-surface-container-low'
    const showTools = toolsOpen
    const listError = pageError || error

    return (
      <>
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
          <header className="shrink-0 border-b border-line bg-surface-container-lowest">
            <div className="flex items-center gap-2 px-3 py-2">
              <h2 className="min-w-0 flex-1 truncate font-display text-base text-primary">
                Sản phẩm
              </h2>
              <Link to="/admin/categories" className={iconBtn} title="Danh mục" aria-label="Danh mục">
                <MaterialIcon name="category" className="text-lg" />
              </Link>
              <Link to="/admin/accessories" className={iconBtn} title="Phụ kiện" aria-label="Phụ kiện">
                <MaterialIcon name="redeem" className="text-lg" />
              </Link>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-on-primary hover:bg-primary-container"
                title="Thêm sản phẩm"
                aria-label="Thêm sản phẩm"
              >
                <MaterialIcon name="add" className="text-lg" />
              </button>
            </div>

            <div
              className={[
                'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                showTools
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'pointer-events-none grid-rows-[0fr] opacity-0',
              ].join(' ')}
              aria-hidden={!showTools}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="space-y-1.5 border-t border-line px-2 pb-2 pt-1.5">
                  {selectedCount > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-on-surface-variant">{selectedCount} chọn</span>
                      <button
                        type="button"
                        onClick={clearSelection}
                        className="min-h-10 rounded-lg px-3 text-xs text-on-surface-variant hover:bg-surface-container-low"
                      >
                        Bỏ
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleBulkDelete()}
                        className="min-h-10 rounded-lg bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-50"
                      >
                        Xóa
                      </button>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ImeInput
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Mã / tên sản phẩm…"
                      tabIndex={showTools ? 0 : -1}
                      aria-label="Tìm mã hoặc tên sản phẩm"
                      className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
                    />
                    <Link to={lowStockOnly ? '/admin/products' : '/admin/products?stock=low'} aria-pressed={lowStockOnly}
                      className={`inline-flex h-11 items-center rounded-xl px-3 text-xs font-semibold ${lowStockOnly ? 'bg-primary text-on-primary' : 'border border-line-strong text-primary'}`}>
                      Sắp hết hàng
                    </Link>
                    {pagedProducts.length > 0 ? (
                      <label className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1.5 text-xs text-on-surface-variant">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-primary"
                          checked={allMobileSelected}
                          onChange={toggleSelectAllMobile}
                        />
                        Tất cả
                      </label>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </header>

          {listError ? (
            <p
              className="mx-2 mt-2 shrink-0 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger"
              role="alert"
            >
              {listError}
            </p>
          ) : null}

          <div
            ref={listScrollRef}
            data-scroll-lock-scrollable
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-2 touch-pan-y [-webkit-overflow-scrolling:touch]"
            aria-busy={isLoadingPage || undefined}
          >
            {isLoadingPage ? (
              <ProductsListMobileSkeleton rows={8} />
            ) : (
              <ProductsListMobile
                products={pagedProducts}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelect}
                onSelect={openEdit}
                onRestock={openRestock}
                onHide={handleDeactivate}
                onShow={handleActivate}
                onDelete={handleDelete}
                busy={isBusy || restockBusy}
              />
            )}
          </div>

          {total > 0 ? (
            <div className="relative z-10 mt-auto shrink-0 glass-chrome border-t">
              <div className="flex items-center justify-between gap-2 px-2 py-2">
                <p className="text-xs tabular-nums text-on-surface-variant">
                  {pageFrom}–{pageTo}/{total}
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1 || isLoadingPage}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    className="h-11 min-w-11 rounded-xl border border-line-strong px-3 text-sm disabled:opacity-40"
                  >
                    ‹
                  </button>
                  {pageButtons.map((item, index) =>
                    item === '…' ? (
                      <span key={`gap-${index}`} className="px-0.5 text-xs text-outline">
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        disabled={isLoadingPage}
                        onClick={() => setPage(item)}
                        className={[
                          'h-11 min-w-11 rounded-xl px-2 text-sm font-medium tabular-nums',
                          item === safePage
                            ? 'bg-primary text-on-primary'
                            : 'border border-line-strong text-on-surface',
                        ].join(' ')}
                      >
                        {item}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    disabled={safePage >= totalPages || isLoadingPage}
                    onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                    className="h-11 min-w-11 rounded-xl border border-line-strong px-3 text-sm disabled:opacity-40"
                  >
                    ›
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <QuickRestockDialog
          open={Boolean(restockProduct)}
          product={restockProduct}
          busy={restockBusy}
          error={restockError}
          onClose={closeRestock}
          onSubmit={handleRestock}
        />
        <LoadingOverlay open={isBusy} message={busyMessage} />
      </>
    )
  }

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        title="Quản lý sản phẩm"
        actions={
          <>
            <Button as={Link} to="/admin/categories" variant="secondary" icon="category">Danh mục</Button>
            <Button as={Link} to="/admin/accessories" variant="secondary" icon="redeem">Phụ kiện</Button>
            <Button icon="add" onClick={openCreate}>Thêm sản phẩm</Button>
          </>
        }
      />

      <div className="flex flex-1 flex-col gap-4 px-4 pb-4 lg:px-8 lg:pb-8">
        <Toolbar>
          <ImeInput
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setDesktopPage(1)
            }}
            aria-label="Tìm mã hoặc tên sản phẩm"
            placeholder="Tìm mã, tên..."
            className="h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none transition hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12 sm:w-72"
          />
          <Button
            as={Link}
            to={lowStockOnly ? '/admin/products' : '/admin/products?stock=low'}
            variant={lowStockOnly ? 'primary' : 'secondary'}
            icon="warning"
            aria-pressed={lowStockOnly}
          >
            Sắp hết hàng
          </Button>
          <Button as={Link} to="/admin/products/inventory" variant="secondary" icon="inventory_2">Tồn &amp; ưu tiên</Button>
          {selectedCount > 0 ? (
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <Badge tone="brand">Đã chọn {selectedCount}</Badge>
              <Button variant="ghost" onClick={clearSelection}>Bỏ chọn</Button>
              <Button variant="danger" icon="delete" onClick={handleBulkDelete}>Xóa đã chọn</Button>
            </div>
          ) : null}
        </Toolbar>

        {error ? (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}

        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="inventory_2"
            title="Chưa có sản phẩm"
            action={<Button icon="add" onClick={openCreate}>Thêm sản phẩm</Button>}
          />
        ) : isLgUp ? (
          <Table dense>
            <thead>
              <tr>
                <Th className="w-10">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    aria-label="Chọn tất cả"
                  />
                </Th>
                <Th>Ảnh</Th>
                <Th>Mã</Th>
                <Th>Tên</Th>
                <Th>Danh mục</Th>
                <Th numeric>Giá vốn</Th>
                <Th numeric>Giá bán</Th>
                <Th numeric>Lợi nhuận</Th>
                <Th numeric>Đã bán</Th>
                <Th>Tồn kho</Th>
                <Th><span className="sr-only">Thao tác</span></Th>
              </tr>
            </thead>
            <tbody>
              {desktopProducts.map((product) => {
                const checked = selectedIds.includes(product.id)
                const negative = Number(product.stock) < 0
                return (
                  <Tr
                    key={product.id}
                    tabIndex={0}
                    onClick={() => openEdit(product)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        openEdit(product)
                      }
                    }}
                    className={[!product.active ? 'opacity-55' : '', checked ? 'bg-primary/5' : ''].join(' ')}
                  >
                    <Td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={checked}
                        onChange={() => toggleSelect(product.id)}
                        aria-label={`Chọn ${product.name}`}
                      />
                    </Td>
                    <Td><ProductThumb product={product} /></Td>
                    <Td className="whitespace-nowrap font-mono text-xs font-semibold">{product.code}</Td>
                    <Td>
                      <p className="font-medium text-on-surface">
                        {product.name}
                        {!product.active ? <Badge className="ml-2">Đã ẩn</Badge> : null}
                      </p>
                      <ProductColorSwatches colors={product.colors} className="max-w-xs" />
                    </Td>
                    <Td className="max-w-[180px] text-xs text-on-surface-variant">
                      {(product.categories || []).length
                        ? product.categories.map((item) => item.name).join(', ')
                        : '—'}
                    </Td>
                    <Td numeric>{formatMoney(product.costPrice)}</Td>
                    <Td numeric className="font-medium">{formatMoney(product.sellPrice)}</Td>
                    <Td numeric className="text-success">{formatMoney(product.profit)}</Td>
                    <Td numeric>{product.soldCount || 0}</Td>
                    <Td className="max-w-[220px]" title={formatProductStockLabel(product)}>
                      {negative ? (
                        <Badge tone="danger" dot>Tồn âm</Badge>
                      ) : null}
                      <span className={`line-clamp-2 whitespace-normal text-xs font-semibold tabular-nums ${negative ? 'mt-1 block text-danger' : 'text-on-surface'}`}>
                        {formatProductStockLabel(product)}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <ProductActionButtons
                        product={product}
                        disabled={isBusy || restockBusy}
                        onRestock={openRestock}
                        onToggleActive={(item, active) =>
                          active ? handleActivate(item) : handleDeactivate(item)
                        }
                        onDelete={handleDelete}
                      />
                    </Td>
                  </Tr>
                )
              })}
            </tbody>
          </Table>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface-container-lowest px-3 text-sm text-on-surface">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={allFilteredSelected}
                  onChange={toggleSelectAllFiltered}
                />
                Chọn tất cả ({filtered.length})
              </label>
              <IconButton icon="add" label="Thêm sản phẩm" variant="primary" onClick={openCreate} />
            </div>
            {filtered.map((product) => {
              const checked = selectedIds.includes(product.id)
              const negative = Number(product.stock) < 0
              return (
                <Card
                  key={product.id}
                  padding="sm"
                  className={[!product.active ? 'opacity-60' : '', checked ? 'border-primary/40 bg-primary/5' : ''].join(' ')}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-primary"
                      checked={checked}
                      onChange={() => toggleSelect(product.id)}
                      aria-label={`Chọn ${product.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => openEdit(product)}
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <ProductThumb product={product} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-on-surface">{product.name}</p>
                        <ProductColorSwatches colors={product.colors} />
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-primary">{formatMoney(product.sellPrice)}</p>
                        <p className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${negative ? 'text-danger' : 'text-on-surface-variant'}`}>
                          {negative ? <Badge tone="danger" dot>Tồn âm</Badge> : null}
                          Tồn: {formatProductStockLabel(product)}
                        </p>
                        {!product.active ? <p className="mt-0.5 text-xs font-medium text-on-surface-variant">Đã ẩn</p> : null}
                      </div>
                    </button>
                    <ProductMoreMenu
                      product={product}
                      disabled={isBusy || restockBusy}
                      onRestock={openRestock}
                      onHide={handleDeactivate}
                      onShow={handleActivate}
                      onDelete={handleDelete}
                    />
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {isLgUp && !isLoading && filtered.length > 0 ? (
        <div className="glass-chrome sticky bottom-0 z-10 mt-auto border-t px-4 py-3 lg:px-8">
          <AdminTablePagination page={desktopSafePage} total={filtered.length} pageSize={PAGE_SIZE} onPageChange={setDesktopPage} />
        </div>
      ) : null}

      <QuickRestockDialog
        open={Boolean(restockProduct)}
        product={restockProduct}
        busy={restockBusy}
        error={restockError}
        onClose={closeRestock}
        onSubmit={handleRestock}
      />
      <LoadingOverlay open={isBusy} message={busyMessage} />
    </div>
  )
}

export default ProductsPage


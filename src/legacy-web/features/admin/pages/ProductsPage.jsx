import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useSWRConfig } from 'swr'
import MaterialIcon from '../../../components/common/MaterialIcon'
import {
  activateProductApi,
  deactivateProductApi,
  deleteProductApi,
  restockProductApi,
} from '../../../api/productsApi'
import { useAdminCategories, useProducts } from '../../../hooks/swr'
import { swrKeys } from '../../../hooks/swr/keys'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { easings, springs } from '../../../lib/motion'
import {
  Button,
  DataTable,
  DropdownMenu,
  EmptyState,
  FilterChip,
  IconButton,
  Input,
  MoneyText,
  Segmented,
  Skeleton,
  Toolbar,
  cx,
  normalizeVi,
  useToast,
} from '../../../components/ui'
import AdminPageHeader from '../components/AdminPageHeader'
import CatalogConfirmModal from '../components/CatalogConfirmModal'
import ProductBulkBar from '../components/ProductBulkBar'
import QuickRestockDialog from '../components/QuickRestockDialog'
import {
  AnimatedNumber,
  ColorStockChips,
  LOW_STOCK_SWR_KEY,
  ProductThumb,
  StockBadges,
  productImage,
  productMenuItems,
  productTotalStock,
  stockState,
} from '../components/productStock'
import ProductsListMobile, { ProductsListMobileSkeleton } from '../mobile/ProductsListMobile'
import { cloudinaryUrl } from '../../../utils/cloudinaryUrl'

const PAGE_SIZE = 48
const VIEW_KEY = 'qoa.products.view'

const STATUS_FILTERS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'active', label: 'Đang bán' },
  { value: 'hidden', label: 'Đã ẩn' },
]

const SORTS = [
  { value: 'default', label: 'Mặc định', icon: 'sort' },
  { value: 'name', label: 'Tên A → Z', icon: 'sort_by_alpha' },
  { value: 'stockAsc', label: 'Tồn ít → nhiều', icon: 'inventory' },
  { value: 'priceDesc', label: 'Giá cao → thấp', icon: 'sell' },
  { value: 'soldDesc', label: 'Bán chạy', icon: 'trending_up' },
]

const SORTERS = {
  name: (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi', { sensitivity: 'base' }),
  stockAsc: (a, b) => productTotalStock(a) - productTotalStock(b),
  priceDesc: (a, b) => (Number(b.sellPrice) || 0) - (Number(a.sellPrice) || 0),
  soldDesc: (a, b) => (Number(b.soldCount) || 0) - (Number(a.soldCount) || 0),
}

function readView() {
  try {
    return localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'grid'
  } catch {
    return 'grid'
  }
}

/* ───────── Thẻ lưới ───────── */

function ProductCard({ product, index, selected, onToggle, onRestock, onToggleActive, onDelete, onOpen, busy }) {
  const total = productTotalStock(product)
  const state = stockState(product)
  const hidden = product.active === false
  const src = productImage(product)
  const to = `/admin/products/${product.id}`

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      whileHover={{ y: -3, transition: { duration: 0.18, ease: easings.standard } }}
      transition={{
        layout: springs.layout,
        y: { duration: 0.28, ease: easings.emphasized, delay: Math.min(index, 12) * 0.03 },
        opacity: { duration: 0.28, delay: Math.min(index, 12) * 0.03 },
        default: { duration: 0.2 },
      }}
      className={cx(
        'group relative flex flex-col overflow-hidden rounded-panel border bg-surface-container-lowest shadow-e1 transition-[box-shadow,border-color] duration-(--motion-base) hover:shadow-e2',
        selected ? 'border-primary/50 ring-2 ring-primary/15' : 'border-line',
      )}
    >
      <Link to={to} className="relative block aspect-[4/5] overflow-hidden bg-warm-100" aria-label={`Mở ${product.name}`}>
        {src ? (
          <img
            src={cloudinaryUrl(src, { width: 480 })}
            alt=""
            loading="lazy"
            decoding="async"
            className={cx(
              'h-full w-full object-cover transition-transform duration-500 ease-standard group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100',
              hidden && 'opacity-55 saturate-50',
            )}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-warm-400">
            <MaterialIcon name="local_florist" className="text-[2.5rem]" />
          </span>
        )}
      </Link>

      <label
        className={cx(
          'absolute left-2 top-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white/85 shadow-e1 backdrop-blur-sm transition-opacity duration-(--motion-fast)',
          selected ? 'opacity-100' : 'opacity-0 [@media(hover:none)]:opacity-100 max-lg:opacity-100 lg:group-hover:opacity-100 lg:focus-within:opacity-100',
        )}
      >
        <input
          type="checkbox"
          className="h-4 w-4 accent-primary"
          checked={selected}
          disabled={busy}
          onChange={() => onToggle(product.id)}
          aria-label={`Chọn ${product.name}`}
        />
      </label>
      <StockBadges product={product} className="pointer-events-none absolute right-2 top-2 flex-col items-end" />

      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="min-w-0">
          <Link to={to} className="line-clamp-2 text-body font-medium leading-snug text-on-surface hover:text-primary">
            {product.name}
          </Link>
          {product.code ? <p className="mt-0.5 truncate font-num text-caption text-warm-600">{product.code}</p> : null}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <MoneyText value={product.sellPrice} className="text-body font-semibold text-on-surface" />
          <span className="whitespace-nowrap text-caption text-warm-600">
            Tồn{' '}
            <AnimatedNumber
              from={0}
              value={total}
              className={cx('text-body font-semibold', state === 'negative' ? 'text-danger' : state === 'low' ? 'text-warning' : 'text-on-surface')}
            />
          </span>
        </div>

        <ColorStockChips product={product} />

        <div className="mt-auto flex items-center gap-1.5 pt-1">
          <Button size="sm" variant="secondary" icon="add_box" className="flex-1" disabled={busy} onClick={() => onRestock(product)}>
            Nhập kho
          </Button>
          <DropdownMenu
            label={`Thao tác ${product.name}`}
            align="end"
            items={productMenuItems(product, { onOpen, onRestock, onToggleActive, onDelete })}
            trigger={(props) => <IconButton icon="more_vert" label="Thêm thao tác" size="sm" variant="secondary" disabled={busy} {...props} />}
          />
        </div>
      </div>
    </motion.article>
  )
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" aria-hidden>
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-panel border border-line bg-surface-container-lowest">
          <Skeleton className="aspect-[4/5] w-full rounded-none" />
          <div className="space-y-2 p-3">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-6 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

/* ───────── Trang ───────── */

function ProductsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const isLgUp = useIsLgUp()
  const { mutate: globalMutate } = useSWRConfig()
  const [searchParams, setSearchParams] = useSearchParams()
  const lowOnly = searchParams.get('stock') === 'low'
  const { products, isLoading, error, mutate: mutateProducts } = useProducts()
  const { categories } = useAdminCategories()

  const [view, setView] = useState(readView)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [categoryId, setCategoryId] = useState('')
  const [sort, setSort] = useState('default')
  const [shown, setShown] = useState(PAGE_SIZE)
  const [selectedIds, setSelectedIds] = useState([])
  const [busy, setBusy] = useState(false)
  const [restockProduct, setRestockProduct] = useState(null)
  const [restockBusy, setRestockBusy] = useState(false)
  const [restockError, setRestockError] = useState('')
  const [confirmState, setConfirmState] = useState(null)

  // Thông báo từ trang chi tiết (lưu xong quay lại danh sách).
  useEffect(() => {
    const notice = location.state?.notice
    if (!notice) return
    navigate(location.pathname + location.search, { replace: true, state: null })
    toast.success(notice.title || 'Đã lưu', notice.message ? { description: notice.message } : undefined)
  }, [location.pathname, location.search, location.state, navigate, toast])

  function changeView(next) {
    setView(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      // chỉ là tuỳ chọn hiển thị
    }
  }

  function toggleLow() {
    const next = new URLSearchParams(searchParams)
    if (lowOnly) next.delete('stock')
    else next.set('stock', 'low')
    setSearchParams(next, { replace: true })
  }

  const filtered = useMemo(() => {
    const q = normalizeVi(search.trim())
    const list = products.filter((item) => {
      if (status === 'active' && item.active === false) return false
      if (status === 'hidden' && item.active !== false) return false
      if (lowOnly && !(item.active !== false && stockState(item) !== 'ok')) return false
      if (categoryId && !(item.categoryIds || []).includes(categoryId)) return false
      if (!q) return true
      return normalizeVi([item.code, item.name, ...(item.categories || []).map((c) => c.name)].join(' ')).includes(q)
    })
    return SORTERS[sort] ? [...list].sort(SORTERS[sort]) : list
  }, [products, search, status, lowOnly, categoryId, sort])

  useEffect(() => setShown(PAGE_SIZE), [search, status, lowOnly, categoryId, sort])

  const visible = filtered.slice(0, shown)
  const allVisibleSelected = visible.length > 0 && visible.every((item) => selectedIds.includes(item.id))
  const activeCategory = categories.find((item) => item.id === categoryId)
  const hasFilters = Boolean(search || status !== 'all' || lowOnly || categoryId)
  const useTable = view === 'table' && isLgUp

  async function refresh() {
    await Promise.all([mutateProducts(), globalMutate(swrKeys.inventoryOverview), globalMutate(LOW_STOCK_SWR_KEY)])
  }

  function clearFilters() {
    setSearch('')
    setStatus('all')
    setCategoryId('')
    if (lowOnly) toggleLow()
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  function toggleSelectVisible() {
    const ids = visible.map((item) => item.id)
    setSelectedIds((prev) => (allVisibleSelected ? prev.filter((id) => !ids.includes(id)) : [...new Set([...prev, ...ids])]))
  }

  const openProduct = (product) => navigate(`/admin/products/${product.id}`)

  async function handleToggleActive(product, active) {
    if (busy) return
    setBusy(true)
    try {
      await (active ? activateProductApi : deactivateProductApi)(product.id)
      await refresh()
      toast.success(active ? `Đã hiện “${product.name}”` : `Đã ẩn “${product.name}”`, {
        action: { label: 'Hoàn tác', onClick: () => handleToggleActive(product, !active) },
      })
    } catch (err) {
      toast.error('Không thể cập nhật', { description: err.message || 'Thử lại sau.' })
    } finally {
      setBusy(false)
    }
  }

  function askDelete(product) {
    setConfirmState({
      title: 'Xoá sản phẩm?',
      message: `“${product.name}” sẽ biến mất khỏi danh sách quản lý và shop (xoá mềm, không xoá vĩnh viễn).`,
      confirmLabel: 'Xoá',
      onConfirm: async () => {
        setBusy(true)
        try {
          await deleteProductApi(product.id)
          setSelectedIds((prev) => prev.filter((id) => id !== product.id))
          setConfirmState(null)
          await refresh()
          toast.success(`Đã xoá “${product.name}”`)
        } catch (err) {
          toast.error('Không thể xoá', { description: err.message || 'Thử lại sau.' })
        } finally {
          setBusy(false)
        }
      },
    })
  }

  function openRestock(product) {
    if (busy || restockBusy) return
    setRestockError('')
    setRestockProduct(product)
  }

  async function handleRestock(payload) {
    if (!restockProduct || restockBusy) return
    setRestockBusy(true)
    setRestockError('')
    try {
      await restockProductApi(restockProduct.id, payload)
      const name = restockProduct.name
      setRestockProduct(null)
      await refresh()
      toast.success('Đã nhập kho', { description: `Đã cộng tồn cho “${name}”.` })
    } catch (err) {
      setRestockError(err.message || 'Không thể nhập kho.')
    } finally {
      setRestockBusy(false)
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'name',
        header: 'Sản phẩm',
        minWidth: 280,
        sortable: true,
        hideable: false,
        render: (p) => (
          <div className="flex min-w-0 items-center gap-2.5 py-1">
            <ProductThumb product={p} size={36} />
            <div className="min-w-0">
              <p className="truncate font-medium text-on-surface">{p.name}</p>
              <p className="font-num text-caption text-warm-600">{p.code || '—'}</p>
            </div>
          </div>
        ),
      },
      {
        key: 'categories',
        header: 'Danh mục',
        minWidth: 160,
        sortValue: (p) => (p.categories || []).map((c) => c.name).join(', '),
        sortable: true,
        render: (p) => <span className="line-clamp-1 text-warm-600">{(p.categories || []).map((c) => c.name).join(', ') || '—'}</span>,
      },
      { key: 'sellPrice', header: 'Giá bán', numeric: true, sortable: true, minWidth: 112, render: (p) => <MoneyText value={p.sellPrice} className="font-medium" /> },
      { key: 'costPrice', header: 'Giá vốn', numeric: true, sortable: true, defaultHidden: true, minWidth: 112, render: (p) => <MoneyText value={p.costPrice} /> },
      { key: 'profit', header: 'Lợi nhuận', numeric: true, sortable: true, defaultHidden: true, minWidth: 112, render: (p) => <MoneyText value={p.profit} className="text-success" /> },
      { key: 'soldCount', header: 'Đã bán', numeric: true, sortable: true, minWidth: 80, render: (p) => <span className="font-num">{p.soldCount || 0}</span> },
      {
        key: 'stock',
        header: 'Tồn kho',
        minWidth: 220,
        sortable: true,
        sortValue: productTotalStock,
        render: (p) => (
          <div className="flex flex-wrap items-center gap-1.5 py-1">
            <span className={cx('w-8 font-num font-semibold tabular-nums', productTotalStock(p) < 0 && 'text-danger')}>{productTotalStock(p)}</span>
            <StockBadges product={p} />
            <ColorStockChips product={p} max={3} />
          </div>
        ),
      },
      {
        key: 'actions',
        header: <span className="sr-only">Thao tác</span>,
        menuLabel: 'Thao tác',
        hideable: false,
        align: 'right',
        width: 88,
        render: (p) => (
          <div className="flex items-center justify-end gap-1">
            <IconButton icon="add_box" label={`Nhập kho ${p.name}`} size="sm" disabled={busy} onClick={() => openRestock(p)} className="text-primary" />
            <DropdownMenu
              label={`Thao tác ${p.name}`}
              align="end"
              items={productMenuItems(p, { onOpen: openProduct, onRestock: openRestock, onToggleActive: handleToggleActive, onDelete: askDelete })}
              trigger={(props) => <IconButton icon="more_vert" label="Thêm thao tác" size="sm" disabled={busy} {...props} />}
            />
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, restockBusy],
  )

  const manageMenu = [
    { label: 'Tồn kho & ưu tiên', icon: 'inventory_2', onSelect: () => navigate('/admin/products/inventory') },
    { label: 'Danh mục', icon: 'category', onSelect: () => navigate('/admin/categories') },
    { label: 'Phụ kiện', icon: 'redeem', onSelect: () => navigate('/admin/accessories') },
  ]
  const categoryMenu = [
    { label: 'Mọi danh mục', icon: categoryId ? undefined : 'check', onSelect: () => setCategoryId('') },
    ...categories.map((item) => ({ label: item.name, icon: categoryId === item.id ? 'check' : undefined, onSelect: () => setCategoryId(item.id) })),
  ]
  const sortMenu = SORTS.map((item) => ({ label: item.label, icon: sort === item.value ? 'check' : item.icon, onSelect: () => setSort(item.value) }))

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        title="Sản phẩm"
        subtitle={isLoading ? undefined : `${products.length} sản phẩm`}
        actions={
          <>
            {isLgUp ? (
              <>
                <Button as={Link} to="/admin/products/inventory" variant="secondary" icon="inventory_2">Tồn kho & ưu tiên</Button>
                <Button as={Link} to="/admin/categories" variant="secondary" icon="category">Danh mục</Button>
                <Button as={Link} to="/admin/accessories" variant="secondary" icon="redeem">Phụ kiện</Button>
              </>
            ) : (
              <DropdownMenu label="Quản lý" align="end" items={manageMenu} trigger={(props) => <IconButton icon="tune" label="Quản lý kho & danh mục" variant="secondary" {...props} />} />
            )}
            <Button icon="add" onClick={() => navigate('/admin/products/new')}>Thêm sản phẩm</Button>
          </>
        }
      />

      <div className="flex flex-1 flex-col gap-3 px-4 pb-6 lg:px-8">
        <Toolbar
          sticky
          end={
            <Segmented
              size="sm"
              label="Kiểu hiển thị"
              value={view}
              onChange={changeView}
              options={[
                { value: 'grid', icon: 'grid_view', ariaLabel: 'Lưới' , label: isLgUp ? 'Lưới' : undefined },
                { value: 'table', icon: isLgUp ? 'table_rows' : 'view_agenda', ariaLabel: isLgUp ? 'Bảng' : 'Danh sách', label: isLgUp ? 'Bảng' : undefined },
              ]}
            />
          }
        >
          <Input
            icon="search"
            type="search"
            aria-label="Tìm mã hoặc tên sản phẩm"
            placeholder="Tìm mã, tên, danh mục…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full sm:w-72"
          />
          <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
            {STATUS_FILTERS.map((item) => (
              <FilterChip key={item.value} selected={status === item.value} onClick={() => setStatus(item.value)}>{item.label}</FilterChip>
            ))}
            <FilterChip selected={lowOnly} icon="warning" onClick={toggleLow}>Sắp hết</FilterChip>
            <DropdownMenu
              label="Lọc theo danh mục"
              items={categoryMenu}
              trigger={(props) => <FilterChip menu selected={Boolean(categoryId)} {...props}>{activeCategory ? activeCategory.name : 'Danh mục'}</FilterChip>}
            />
            <DropdownMenu
              label="Sắp xếp"
              items={sortMenu}
              trigger={(props) => <FilterChip menu icon="swap_vert" {...props}>{SORTS.find((item) => item.value === sort)?.label}</FilterChip>}
            />
          </div>
        </Toolbar>

        {error ? (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error.message || 'Không tải được sản phẩm.'}</p>
        ) : null}

        {isLoading ? (
          useTable ? <Skeleton className="h-64 w-full rounded-panel" /> : isLgUp || view === 'grid' ? <GridSkeleton /> : <ProductsListMobileSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={hasFilters ? 'search_off' : 'inventory_2'}
            title={hasFilters ? 'Không có sản phẩm khớp bộ lọc' : 'Chưa có sản phẩm'}
            description={hasFilters ? 'Bỏ bớt bộ lọc hoặc đổi từ khoá để xem thêm.' : 'Thêm sản phẩm đầu tiên để bắt đầu bán.'}
            action={hasFilters ? <Button variant="secondary" onClick={clearFilters}>Xoá bộ lọc</Button> : <Button icon="add" onClick={() => navigate('/admin/products/new')}>Thêm sản phẩm</Button>}
          />
        ) : useTable ? (
          <DataTable
            id="products"
            label="Danh sách sản phẩm"
            columns={columns}
            rows={filtered}
            selectable
            selectedKeys={selectedIds}
            onSelectionChange={setSelectedIds}
            stickyFirstColumn
            maxHeight="calc(100dvh - 15rem)"
            onRowOpen={openProduct}
            rowClassName={(p) => (p.active === false ? 'opacity-60' : '')}
            toolbar={<span className="text-body text-warm-600">{filtered.length} sản phẩm</span>}
            bulkActions={(rows) => (
              <ProductBulkBar variant="inline" ids={rows.map((r) => r.id)} categories={categories} onClear={() => setSelectedIds([])} onDone={refresh} />
            )}
            empty={{ title: 'Không có sản phẩm khớp bộ lọc' }}
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-dense text-warm-700">
                <input type="checkbox" className="h-4 w-4 accent-primary" checked={allVisibleSelected} onChange={toggleSelectVisible} />
                Chọn {visible.length} sản phẩm đang hiện
              </label>
              <span className="text-dense text-warm-600">{filtered.length} sản phẩm</span>
            </div>
            {view === 'grid' || isLgUp ? (
              <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                <AnimatePresence mode="popLayout" initial>
                  {visible.map((product, index) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      index={index}
                      selected={selectedIds.includes(product.id)}
                      onToggle={toggleSelect}
                      onRestock={openRestock}
                      onToggleActive={handleToggleActive}
                      onDelete={askDelete}
                      onOpen={openProduct}
                      busy={busy || restockBusy}
                    />
                  ))}
                </AnimatePresence>
              </div>
            ) : (
              <ProductsListMobile
                products={visible}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelect}
                onRestock={openRestock}
                onToggleActive={handleToggleActive}
                onDelete={askDelete}
                onOpen={openProduct}
                busy={busy || restockBusy}
              />
            )}
            {filtered.length > visible.length ? (
              <div className="flex justify-center pt-1">
                <Button variant="secondary" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                  Hiện thêm {Math.min(PAGE_SIZE, filtered.length - visible.length)} sản phẩm
                </Button>
              </div>
            ) : null}
          </>
        )}

        {!useTable ? <ProductBulkBar ids={selectedIds} categories={categories} onClear={() => setSelectedIds([])} onDone={refresh} /> : null}
      </div>

      <QuickRestockDialog
        open={Boolean(restockProduct)}
        product={restockProduct}
        busy={restockBusy}
        error={restockError}
        onClose={() => !restockBusy && setRestockProduct(null)}
        onSubmit={handleRestock}
      />
      <CatalogConfirmModal state={confirmState} busy={busy} onClose={() => !busy && setConfirmState(null)} />
    </div>
  )
}

export default ProductsPage

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import useSWR from 'swr'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, Button, Card, CardHeader, EmptyState, Input, Skeleton, StatCard, Tabs, cx, useToast } from '../../../components/ui'
import AdminPageHeader from '../components/AdminPageHeader'
import { fetchInventoryOverviewApi, fetchLowStockProductsApi, restockProductApi } from '../../../api/productsApi'
import { useProducts } from '../../../hooks/swr'
import { easings, springs } from '../../../lib/motion'
import QuickRestockDialog from '../components/QuickRestockDialog'
import { AnimatedNumber, ColorStockChips, LOW_STOCK_SWR_KEY, ProductThumb as CatalogThumb, productTotalStock } from '../components/productStock'
import { swrKeys } from '../../../hooks/swr/keys'
import { isoToDmY } from '../../../utils/dateFormat'
import { cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { manageOrdersByIdsHref } from '../../../utils/orderFilters'

const FILTERS = [
  { id: 'priority', label: 'Ưu tiên làm' },
  { id: 'all', label: 'Tất cả' },
  { id: 'ok', label: 'Đủ hàng' },
  { id: 'idle', label: 'Chưa có đơn' },
]

const MAX_ORDER_IDS_LINK = 50

const PRIORITY_STYLE = {
  critical: { tone: 'danger', bar: 'bg-danger', card: 'border-danger/30' },
  high: { tone: 'warning', bar: 'bg-warning', card: 'border-warning/30' },
  medium: { tone: 'rose', bar: 'bg-rose', card: 'border-rose/25' },
  ok: { tone: 'success', bar: 'bg-success', card: 'border-line' },
  idle: { tone: 'neutral', bar: 'bg-outline', card: 'border-line' },
}

function ProductThumb({ row }) {
  if (!row.mainImage) {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-surface-container text-outline">
        <MaterialIcon name="local_florist" className="text-xl" />
      </div>
    )
  }
  return (
    <img
      src={cloudinaryUrl(row.mainImage, { width: 112 })}
      alt=""
      className="h-14 w-14 shrink-0 rounded-xl bg-surface-container object-cover"
      loading="lazy"
      decoding="async"
    />
  )
}

function ColorCallout({ row }) {
  const colorName = String(row.color || '').trim() || 'Không chỉ định màu'
  const need = Math.max(0, Number(row.needToMake) || 0)
  const demand = Math.max(0, Number(row.demand) || 0)
  const stock = Number.isFinite(Number(row.stock)) ? Number(row.stock) : 0
  const hasNeed = need > 0

  return (
    <div
      className={cx(
        'mt-2 flex items-center gap-2.5 rounded-xl px-2.5 py-2',
        hasNeed ? 'bg-danger-soft' : demand > 0 ? 'bg-success-soft' : 'bg-surface-container-low',
      )}
    >
      {row.color ? (
        <span
          role="img"
          className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-line-strong"
          style={{ backgroundColor: row.hex || '#d4d4d8' }}
          title={colorName}
          aria-label={`Màu ${colorName}`}
        />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container text-outline ring-1 ring-line">
          <MaterialIcon name="palette" className="text-base" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-on-surface">{colorName}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums text-on-surface-variant">
          <span>Nhu cầu {demand}</span>
          <span aria-hidden>·</span>
          {stock < 0 ? (
            <Badge tone="danger" className="!py-0">Kho âm {stock}</Badge>
          ) : (
            <span>Kho {stock}</span>
          )}
        </p>
      </div>
      <div className="shrink-0 text-right">
        {hasNeed ? (
          <>
            <p className="text-xs font-medium text-danger">Cần làm</p>
            <p className="text-lg font-semibold tabular-nums leading-none text-danger">×{need}</p>
          </>
        ) : demand > 0 ? (
          <>
            <p className="text-xs font-medium text-success">Đủ</p>
            <p className="text-sm font-semibold tabular-nums text-success">0</p>
          </>
        ) : (
          <>
            <p className="text-xs font-medium text-outline">Cần làm</p>
            <p className="text-sm font-semibold tabular-nums text-on-surface-variant">—</p>
          </>
        )}
      </div>
    </div>
  )
}

function StockBars({ row }) {
  const demand = Math.max(row.demand, 1)
  const stockPct = Math.min(100, Math.round((Math.max(0, row.stock) / demand) * 100))
  const needPct = Math.min(100, Math.round((row.needToMake / demand) * 100))
  const style = PRIORITY_STYLE[row.priority] || PRIORITY_STYLE.idle

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-on-surface-variant">
          Kho{' '}
          <strong className={cx('tabular-nums', row.stock < 0 ? 'text-danger' : 'text-on-surface')}>{row.stock}</strong>
          {row.demand > 0 ? (
            <>
              {' · '}Nhu cầu <strong className="tabular-nums text-on-surface">{row.demand}</strong>
            </>
          ) : null}
        </span>
        {row.needToMake > 0 ? (
          <span className="font-semibold tabular-nums text-danger">Cần làm +{row.needToMake}</span>
        ) : row.demand > 0 ? (
          <span className="font-semibold text-success">Đủ ship</span>
        ) : null}
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-surface-container"
        role="img"
        aria-label={`Tồn phủ ${stockPct}% nhu cầu, còn thiếu ${needPct}%`}
      >
        <div className="flex h-full w-full">
          <motion.div className={`h-full ${style.bar}`} initial={{ width: 0 }} animate={{ width: `${stockPct}%` }} transition={{ duration: 0.6, ease: easings.emphasized }} />
          {needPct > 0 ? <motion.div className="h-full bg-danger/30" initial={{ width: 0 }} animate={{ width: `${needPct}%` }} transition={{ duration: 0.6, delay: 0.08, ease: easings.emphasized }} /> : null}
        </div>
      </div>
    </div>
  )
}

const LOW_PREVIEW = 6

function LowStockSection({ items, loading, error, onRestock }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? items : items.slice(0, LOW_PREVIEW)

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-4 pt-4 lg:px-5">
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              Sắp hết hàng
              {!loading ? <Badge tone={items.length ? 'warning' : 'success'}>{items.length}</Badge> : null}
            </span>
          }
          subtitle="Tồn tổng bằng hoặc dưới ngưỡng báo, hoặc đang âm kho. Đặt ngưỡng “Báo khi còn ≤” ở trang chi tiết sản phẩm."
        />
      </div>
      {error ? (
        <p className="mx-4 mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error.message || 'Không tải được danh sách sắp hết.'}</p>
      ) : loading ? (
        <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-3 lg:px-5" aria-hidden>
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
      ) : items.length === 0 ? (
        <p className="flex items-center gap-2 px-4 pb-4 text-sm text-on-surface-variant lg:px-5">
          <MaterialIcon name="check_circle" className="text-success" />
          Không có sản phẩm nào sắp hết.
        </p>
      ) : (
        <>
          <ul className="grid gap-2 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-3 lg:px-5">
            <AnimatePresence initial mode="popLayout">
              {shown.map((product, index) => {
                const total = productTotalStock(product)
                const negative = total < 0
                return (
                  <motion.li
                    key={product.id}
                    layout="position"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    whileHover={{ y: -2, transition: { duration: 0.16 } }}
                    transition={{ layout: springs.layout, default: { duration: 0.24, ease: easings.emphasized, delay: Math.min(index, 8) * 0.04 } }}
                    className={cx('flex items-center gap-3 rounded-xl border p-2.5', negative ? 'border-danger-line bg-danger-soft/40' : 'border-warning-line bg-warning-soft/40')}
                  >
                    <CatalogThumb product={product} size={48} />
                    <div className="min-w-0 flex-1">
                      <Link to={`/admin/products/${product.id}`} className="block truncate text-sm font-medium text-on-surface hover:text-primary">
                        {product.name}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-on-surface-variant">
                        <span>
                          Tồn <AnimatedNumber from={0} value={total} className={cx('text-sm font-semibold', negative ? 'text-danger' : 'text-warning')} />
                        </span>
                        {Number(product.minStock) > 0 ? <span>Báo khi ≤ <span className="font-num">{product.minStock}</span></span> : null}
                      </p>
                      <ColorStockChips product={product} max={3} className="mt-1" />
                    </div>
                    <Button size="sm" variant="secondary" icon="add_box" onClick={() => onRestock(product)}>
                      Nhập
                    </Button>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
          {items.length > LOW_PREVIEW ? (
            <div className="border-t border-line px-4 py-2 lg:px-5">
              <Button variant="ghost" size="sm" iconRight={expanded ? 'expand_less' : 'expand_more'} onClick={() => setExpanded((v) => !v)}>
                {expanded ? 'Thu gọn' : `Xem tất cả ${items.length} sản phẩm`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Card>
  )
}

function InventoryOverviewPage() {
  const toast = useToast()
  const { data, error, isLoading, mutate } = useSWR(
    swrKeys.inventoryOverview,
    () => fetchInventoryOverviewApi().then((res) => res.data),
    { refreshInterval: 60_000 },
  )
  const {
    data: lowData,
    error: lowError,
    isLoading: lowLoading,
    mutate: mutateLow,
  } = useSWR(LOW_STOCK_SWR_KEY, () => fetchLowStockProductsApi().then((res) => res.data || []), { refreshInterval: 60_000 })
  const { products, mutate: mutateProducts } = useProducts()
  const productById = useMemo(() => new Map(products.map((item) => [item.id, item])), [products])
  const lowItems = lowData || []

  const [filter, setFilter] = useState('priority')
  const [query, setQuery] = useState('')
  const [restockProduct, setRestockProduct] = useState(null)
  const [restockBusy, setRestockBusy] = useState(false)
  const [restockError, setRestockError] = useState('')

  const rows = data?.rows || []
  const summary = data?.summary || {
    skuCount: 0,
    priorityCount: 0,
    criticalCount: 0,
    highCount: 0,
    totalStock: 0,
    totalDemand: 0,
    totalNeedToMake: 0,
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = rows.filter((row) => {
      if (filter === 'priority' && row.needToMake <= 0) return false
      if (filter === 'ok' && row.priority !== 'ok') return false
      if (filter === 'idle' && row.priority !== 'idle') return false
      if (!q) return true
      return [row.productName, row.code, row.color]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
    // Negative stock first (data error), stable otherwise.
    return list
      .map((row, index) => ({ row, index }))
      .sort((x, y) => (Number(y.row.stock < 0) - Number(x.row.stock < 0)) || x.index - y.index)
      .map((item) => item.row)
  }, [rows, filter, query])

  async function refreshAll() {
    await Promise.all([mutate(), mutateLow(), mutateProducts()])
  }

  function openRestock(product) {
    if (!product || restockBusy) return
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
      await refreshAll()
      toast.success('Đã nhập kho', { description: `Đã cộng tồn cho “${name}”.` })
    } catch (err) {
      setRestockError(err.message || 'Không thể nhập kho.')
    } finally {
      setRestockBusy(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <AdminPageHeader
        title="Tồn kho & ưu tiên làm"
        subtitle="So sánh kho hiện tại với đơn Chưa giao / Đang lên đơn — biết thiếu bao nhiêu và làm gì trước."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={() => refreshAll()}>Làm mới</Button>
            <Button variant="secondary" as={Link} to="/admin/products">Danh sách SP</Button>
          </>
        }
      />

      <div
        data-scroll-lock-scrollable
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-[calc(var(--admin-bottom-nav-offset)+1rem)] lg:px-8 lg:pb-8"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Cần làm thêm" value={<AnimatedNumber from={0} value={summary.totalNeedToMake} />} icon="build" tone="danger" />
          <StatCard label="Món ưu tiên" value={<AnimatedNumber from={0} value={summary.priorityCount} />} icon="priority_high" tone="warning" />
          <StatCard label="Tổng tồn" value={<AnimatedNumber from={0} value={summary.totalStock} />} icon="inventory_2" tone="brand" />
          <StatCard label="Nhu cầu đơn" value={<AnimatedNumber from={0} value={summary.totalDemand} />} icon="receipt_long" tone="info" />
        </div>

        <LowStockSection items={lowItems} loading={lowLoading && !lowData} error={lowError} onRestock={openRestock} />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="max-w-full overflow-x-auto">
            <Tabs
              variant="segmented"
              items={FILTERS.map((item) => ({
                value: item.id,
                label: item.id === 'priority' && summary.priorityCount ? `${item.label} (${summary.priorityCount})` : item.label,
              }))}
              value={filter}
              onChange={setFilter}
            />
          </div>
          <Input
            type="search"
            icon="search"
            aria-label="Tìm tên, mã hoặc màu"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm tên / mã / màu…"
            className="w-full sm:max-w-xs"
          />
        </div>

        {error ? (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
            {error.message || 'Không tải được tồn kho.'}
          </p>
        ) : null}

        {isLoading && !data ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}
          </div>
        ) : null}

        {!isLoading && filtered.length === 0 ? (
          <EmptyState
            icon="check_circle"
            title={filter === 'priority' ? 'Không còn món nào thiếu hàng để làm.' : 'Không có dòng khớp bộ lọc.'}
          />
        ) : null}

        <div className="relative grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence initial mode="popLayout">
            {filtered.map((row, index) => {
              const style = PRIORITY_STYLE[row.priority] || PRIORITY_STYLE.idle
              const negative = row.stock < 0
              const orderIds = Array.isArray(row.orderIds) ? row.orderIds : []
              const cappedIds = orderIds.length > MAX_ORDER_IDS_LINK
              const catalogProduct = row.productId && !row.custom ? productById.get(row.productId) : null
              return (
                <motion.div
                  key={row.key}
                  layout="position"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  whileHover={{ y: -2, transition: { duration: 0.16 } }}
                  transition={{ layout: springs.layout, default: { duration: 0.28, ease: easings.emphasized, delay: Math.min(index, 9) * 0.035 } }}
                >
                  <Card
                    as="article"
                    padding="none"
                    className={cx('h-full p-3.5 transition-shadow duration-(--motion-base) hover:shadow-e2', negative ? 'border-danger' : style.card)}
                  >
                    <div className="flex items-start gap-3">
                      <ProductThumb row={row} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-on-surface">{row.productName}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-on-surface-variant">
                              {row.code ? <span className="font-mono">{row.code}</span> : null}
                              {row.custom ? <span className="text-warning">Ngoài catalog</span> : null}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-wrap justify-end gap-1">
                            {negative ? <Badge tone="danger" dot>Tồn âm</Badge> : null}
                            <Badge tone={style.tone}>{row.priorityLabel}</Badge>
                          </div>
                        </div>

                        <ColorCallout row={row} />

                        <StockBars row={row} />

                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
                          {row.orderCount > 0 ? <span>{row.orderCount} đơn chờ</span> : null}
                          {row.earliestShipDate ? (
                            <span>
                              Ship sớm nhất <strong className="text-on-surface">{isoToDmY(row.earliestShipDate)}</strong>
                            </span>
                          ) : null}
                          {row.lateQuantity > 0 ? <span className="font-semibold text-danger">Trễ ×{row.lateQuantity}</span> : null}
                          {row.todayQuantity > 0 ? <span className="font-semibold text-danger">Hôm nay ×{row.todayQuantity}</span> : null}
                          {row.tomorrowQuantity > 0 ? <span className="font-semibold text-warning">Mai ×{row.tomorrowQuantity}</span> : null}
                        </div>

                        {catalogProduct && (catalogProduct.colors || []).length > 1 ? (
                          <div className="mt-2 flex items-center gap-2 text-xs text-on-surface-variant">
                            Các màu: <ColorStockChips product={catalogProduct} max={5} />
                          </div>
                        ) : null}

                        {(orderIds.length || (row.productId && !row.custom)) ? (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {catalogProduct ? (
                              <Button size="sm" variant="secondary" icon="add_box" onClick={() => openRestock(catalogProduct)}>
                                Nhập kho
                              </Button>
                            ) : null}
                            {orderIds.length ? (
                              <Button
                                as={Link}
                                size="sm"
                                variant="secondary"
                                iconRight="arrow_forward"
                                // orderFilters has no product filter; cap ids so the URL stays short.
                                to={manageOrdersByIdsHref(cappedIds ? orderIds.slice(0, MAX_ORDER_IDS_LINK) : orderIds)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Xem đơn cần làm ({cappedIds ? MAX_ORDER_IDS_LINK : row.orderCount || orderIds.length})
                              </Button>
                            ) : null}
                            {row.productId && !row.custom ? (
                              <Button as={Link} size="sm" variant="ghost" iconRight="arrow_forward" to={`/admin/products/${row.productId}`}>
                                Chi tiết SP
                              </Button>
                            ) : null}
                            {cappedIds ? (
                              <p className="w-full text-xs text-outline">
                                Chỉ mở {MAX_ORDER_IDS_LINK}/{orderIds.length} đơn đầu tiên (giới hạn độ dài liên kết).
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </Card>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      </div>

      <QuickRestockDialog
        open={Boolean(restockProduct)}
        product={restockProduct}
        busy={restockBusy}
        error={restockError}
        onClose={() => !restockBusy && setRestockProduct(null)}
        onSubmit={handleRestock}
      />
    </div>
  )
}

export default InventoryOverviewPage

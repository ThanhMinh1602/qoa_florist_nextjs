import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigationType, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { CATALOG_PAGE_SIZE, CATALOG_PRICE_FILTERS } from '../../../constants/catalogFilters'
import { getOccasionById } from '../../../constants/occasions'
import { useCatalogInfinite, usePublicCategories } from '../../../hooks/swr'
import { Container, DisplayHeading, PrimaryCTA, SecondaryCTA } from '../../../components/public'
import { atelierEase as easeOut } from '../../../components/public/motion'
import { CatalogFilterBar, FilterSheet } from '../components/CatalogFilterBar'
import { DEFAULT_SORT, PRICE_CHIP_LABELS, SORT_OPTIONS } from '../components/catalogOptions'
import OccasionBanner from '../components/OccasionBanner'
import ProductCard from '../components/ProductCard'
import { useWishlist } from '../hooks/useWishlist'
import { SHOP_DISPLAY, suggestCategoriesForOccasion } from '../shopUtils'

const loadedPagesByQuery = new Map()

const GRID = 'grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-5 sm:gap-y-12 md:grid-cols-3 lg:gap-x-6 xl:grid-cols-4'

function ProductSkeleton() {
  return (
    <li aria-hidden="true">
      <div className="img-shimmer aspect-[4/5] rounded-md" />
      <div className="img-shimmer mt-3.5 h-4 w-4/5 rounded-full" />
      <div className="img-shimmer mt-2.5 h-4 w-1/3 rounded-full" />
    </li>
  )
}

function SkeletonGrid({ count = 8 }) {
  return (
    <ul className={GRID}>
      {Array.from({ length: count }).map((_, index) => (
        <ProductSkeleton key={index} />
      ))}
    </ul>
  )
}

function RemovableChip({ children, onRemove }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="inline-flex h-11 items-center gap-1.5 rounded-full bg-linen px-3.5 text-sm text-ink transition hover:bg-linen-deep"
      aria-label={`Bỏ lọc ${children}`}
    >
      {children}
      <MaterialIcon name="close" className="text-[16px] text-ink-muted" />
    </button>
  )
}

function ShopCatalogPage() {
  // URL là nguồn sự thật (q, cat, price, sort, occasion) → Back từ trang sản phẩm vẫn giữ bộ lọc.
  const [searchParams, setSearchParams] = useSearchParams()
  const navType = useNavigationType()
  const urlSearch = searchParams.get('q') || ''
  const categoryId = searchParams.get('cat') || ''
  const priceFilterId = CATALOG_PRICE_FILTERS.some((item) => item.id === searchParams.get('price'))
    ? searchParams.get('price')
    : ''
  const sort = SORT_OPTIONS.some((item) => item.id === searchParams.get('sort'))
    ? searchParams.get('sort')
    : DEFAULT_SORT
  const occasion = getOccasionById(searchParams.get('occasion'))

  const updateParams = useCallback(
    (patch) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          Object.entries(patch).forEach(([key, value]) => {
            if (value && !(key === 'sort' && value === DEFAULT_SORT)) next.set(key, value)
            else next.delete(key)
          })
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const { categories } = usePublicCategories()
  const { count: wishlistCount, open: openWishlist } = useWishlist()

  // Ô tìm kiếm: gõ → đợi 300ms rồi mới ghi URL (gọi API). Đổi URL từ bên ngoài (Back) → kéo ô về theo.
  const [search, setSearch] = useState(urlSearch)
  const pushedSearch = useRef(urlSearch.trim())
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const value = search.trim()
      if (value !== urlSearch.trim()) {
        pushedSearch.current = value
        updateParams({ q: value })
      }
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, urlSearch, updateParams])
  useEffect(() => {
    if (urlSearch.trim() !== pushedSearch.current) {
      pushedSearch.current = urlSearch.trim()
      setSearch(urlSearch)
    }
  }, [urlSearch])

  const priceFilter = useMemo(
    () => CATALOG_PRICE_FILTERS.find((item) => item.id === priceFilterId) || null,
    [priceFilterId],
  )
  const debouncedSearch = urlSearch.trim()

  const queryParams = useMemo(() => {
    const params = { limit: CATALOG_PAGE_SIZE, sort }
    if (debouncedSearch) params.q = debouncedSearch
    if (categoryId) params.categoryId = categoryId
    if (priceFilter?.minPrice != null) params.minPrice = priceFilter.minPrice
    if (priceFilter?.maxPrice != null) params.maxPrice = priceFilter.maxPrice
    return params
  }, [categoryId, debouncedSearch, priceFilter, sort])
  const queryKey = JSON.stringify(queryParams)

  const { products, total, hasMore, isLoading, isValidating, isLoadingMore, error, loadMore, size, setSize } =
    useCatalogInfinite(queryParams)

  // Back từ trang sản phẩm: mở lại đúng số trang đã tải để vị trí cuộn còn khớp (ShopLayout khôi phục scrollY).
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    const saved = navType === 'POP' ? loadedPagesByQuery.get(queryKey) : 0
    if (saved > 1) setSize(saved)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    loadedPagesByQuery.set(queryKey, size)
  }, [queryKey, size])

  // Đổi bộ lọc: giữ lưới cũ mờ đi cho tới khi dữ liệu mới về, tránh nhấp nháy.
  const [settledKey, setSettledKey] = useState(queryKey)
  useEffect(() => {
    if (!isValidating) setSettledKey(queryKey)
  }, [isValidating, queryKey])
  const switching = settledKey !== queryKey

  // Cuộn gần tới cuối thì tự tải trang kế (nút "Xem thêm" vẫn có làm dự phòng).
  const sentinelRef = useRef(null)
  const loadMoreRef = useRef(loadMore)
  loadMoreRef.current = loadMore
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore || isValidating || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      (entries) => entries[0]?.isIntersecting && loadMoreRef.current(),
      { rootMargin: '0px 0px 700px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, isValidating, products.length])

  // Quay lại bằng Back: tắt layoutId một nhịp để thẻ không "bay" từ ảnh sản phẩm vừa xem.
  const [sharedReady, setSharedReady] = useState(navType !== 'POP')
  useEffect(() => {
    if (sharedReady) return undefined
    const timer = window.setTimeout(() => setSharedReady(true), 700)
    return () => window.clearTimeout(timer)
  }, [sharedReady])

  const suggestions = useMemo(
    () => (occasion ? suggestCategoriesForOccasion(occasion.id, categories) : []),
    [occasion, categories],
  )

  // Sheet lọc (màn nhỏ)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [draft, setDraft] = useState({ categoryId: '', priceFilterId: '', sort: DEFAULT_SORT })
  const sheetBadge =
    Number(Boolean(categoryId)) + Number(Boolean(priceFilterId)) + Number(sort !== DEFAULT_SORT)

  function openSheet() {
    setDraft({ categoryId, priceFilterId, sort })
    setSheetOpen(true)
  }
  function applySheet() {
    updateParams({ cat: draft.categoryId, price: draft.priceFilterId, sort: draft.sort })
    setSheetOpen(false)
  }

  const hasActiveFilters = Boolean(debouncedSearch || categoryId || priceFilterId)
  function clearAll() {
    setSearch('')
    pushedSearch.current = ''
    updateParams({ q: '', cat: '', price: '' })
  }

  return (
    <div className="pb-24">
      <Container as="header" className="pt-8 pb-7 sm:pt-12 sm:pb-10 lg:pt-14">
        <DisplayHeading as="h1" size="hero" text="Bộ sưu tập hoa" onMount />
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: easeOut, delay: 0.25 }}
          className="mt-4 max-w-xl text-lede text-ink-muted"
        >
          Mỗi bó được làm theo đơn. Chọn mẫu, chốt màu và giờ giao qua Messenger hoặc Zalo.
        </motion.p>
        {occasion ? (
          <div className="mt-7 sm:mt-9">
            <OccasionBanner
              occasion={occasion}
              suggestions={suggestions}
              categoryId={categoryId}
              onPickCategory={(id) => updateParams({ cat: categoryId === id ? '' : id })}
              onDismiss={() => updateParams({ occasion: '' })}
            />
          </div>
        ) : null}
      </Container>

      <CatalogFilterBar
        search={search}
        onSearchChange={setSearch}
        categories={categories}
        categoryId={categoryId}
        onCategoryChange={(value) => updateParams({ cat: value })}
        priceFilterId={priceFilterId}
        onPriceChange={(value) => updateParams({ price: value })}
        sort={sort}
        onSortChange={(value) => updateParams({ sort: value })}
        sheetBadge={sheetBadge}
        onOpenSheet={openSheet}
        wishlistCount={wishlistCount}
        onOpenWishlist={openWishlist}
      />

      <FilterSheet
        open={sheetOpen}
        categories={categories}
        draft={draft}
        onDraftChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        onClose={() => setSheetOpen(false)}
        onApply={applySheet}
        onClear={() => setDraft({ categoryId: '', priceFilterId: '', sort: DEFAULT_SORT })}
      />

      <Container className="pt-5 sm:pt-7">
        <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 sm:mb-7" aria-live="polite">
          <p className="text-sm text-ink-muted tabular-nums">
            {isLoading ? 'Đang tải...' : `${total} mẫu hoa`}
          </p>
          {debouncedSearch ? (
            <RemovableChip onRemove={() => { setSearch(''); pushedSearch.current = ''; updateParams({ q: '' }) }}>
              “{debouncedSearch}”
            </RemovableChip>
          ) : null}
          {priceFilterId ? (
            <RemovableChip onRemove={() => updateParams({ price: '' })}>
              {PRICE_CHIP_LABELS[priceFilterId]}
            </RemovableChip>
          ) : null}
          {hasActiveFilters ? (
            <button type="button" onClick={clearAll} className="min-h-11 px-1 text-sm font-semibold text-petal hover:underline">
              Xóa lọc
            </button>
          ) : null}
        </div>

        {error ? (
          <p className="mb-6 rounded-xl bg-petal-soft px-4 py-3 text-sm text-petal-deep" role="alert">
            {error.message || 'Không tải được sản phẩm. Kiểm tra mạng rồi thử lại.'}
          </p>
        ) : null}

        {isLoading ? (
          <SkeletonGrid />
        ) : products.length === 0 && !error ? (
          <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center sm:py-24">
            <MaterialIcon name="local_florist" className="text-5xl text-ink/25" />
            <h2 className={[SHOP_DISPLAY, 'mt-4 text-2xl text-ink'].join(' ')}>Chưa có mẫu nào khớp</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Thử bỏ bớt bộ lọc hoặc tìm bằng từ ngắn hơn như “hồng” hay “tulip”. Bạn cũng có thể nhắn shop để đặt bó theo ý riêng.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {hasActiveFilters ? (
                <PrimaryCTA onClick={clearAll}>Xóa bộ lọc</PrimaryCTA>
              ) : null}
              <SecondaryCTA to="/shop/card">Xem thiệp QR 3D</SecondaryCTA>
            </div>
          </div>
        ) : (
          <>
            <motion.ul
              aria-busy={switching}
              animate={{ opacity: switching ? 0.45 : 1 }}
              transition={{ duration: 0.2 }}
              className={GRID}
            >
              {products.map((product, index) => (
                <motion.li
                  key={product.id}
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '0px 0px -6% 0px' }}
                  transition={{ duration: 0.6, ease: easeOut, delay: (index % 4) * 0.06 }}
                >
                  <ProductCard product={product} shared={sharedReady} priority={index < 2} />
                </motion.li>
              ))}
              {isLoadingMore ? Array.from({ length: 4 }).map((_, index) => <ProductSkeleton key={`s${index}`} />) : null}
            </motion.ul>

            <div ref={sentinelRef} className="h-px" aria-hidden="true" />
            {products.length ? (
              <div className="mt-10 flex flex-col items-center gap-3 sm:mt-14">
                <p className="text-sm text-ink-muted tabular-nums">
                  Đã xem {products.length} / {total} mẫu
                </p>
                <div className="h-0.5 w-40 overflow-hidden rounded-full bg-linen-deep" aria-hidden="true">
                  <motion.div
                    className="h-full origin-left rounded-full bg-ink"
                    animate={{ scaleX: total ? products.length / total : 1 }}
                    initial={false}
                    transition={{ duration: 0.4, ease: easeOut }}
                  />
                </div>
                {hasMore ? (
                  <SecondaryCTA
                    onClick={loadMore}
                    disabled={isLoadingMore || isValidating}
                    className="mt-2 min-w-[200px] disabled:opacity-60"
                  >
                    {isLoadingMore ? 'Đang tải...' : 'Xem thêm mẫu'}
                  </SecondaryCTA>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </Container>
    </div>
  )
}

export default ShopCatalogPage

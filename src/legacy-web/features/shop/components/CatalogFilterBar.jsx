import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { CATALOG_PRICE_FILTERS } from '../../../constants/catalogFilters'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { overlayFade } from '../../../lib/motion'
import { Container, PrimaryCTA, SecondaryCTA } from '../../../components/public'
import { SHOP_DISPLAY } from '../shopUtils'
import { DEFAULT_SORT, PRICE_CHIP_LABELS, SORT_OPTIONS } from './catalogOptions'

const MASK =
  '[mask-image:linear-gradient(to_right,transparent,#000_14px,#000_calc(100%-22px),transparent)]'
const NO_SCROLLBAR = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden'

/** Chip chọn lọc. `pillId` bật pill nền trượt giữa các chip cùng nhóm (framer layoutId). */
function Chip({ selected, onClick, children, pillId, className = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-selected={selected ? 'true' : undefined}
      className={[
        'relative inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors lg:h-10',
        selected
          ? 'border-ink text-paper'
          : 'border-ink/20 bg-paper text-ink-muted hover:border-ink/40 hover:text-ink',
        pillId ? '' : selected ? 'bg-ink' : '',
        className,
      ].join(' ')}
    >
      {pillId && selected ? (
        <motion.span
          layoutId={pillId}
          className="absolute inset-0 rounded-full bg-ink"
          transition={{ type: 'spring', stiffness: 520, damping: 38 }}
        />
      ) : null}
      <span className="relative">{children}</span>
    </button>
  )
}

/** Hàng chip cuộn ngang; chip đang chọn tự cuộn vào giữa. */
function ChipScroller({ children, className = '', selectedKey }) {
  const ref = useRef(null)
  useEffect(() => {
    const box = ref.current
    const el = box?.querySelector('[data-selected="true"]')
    if (!box || !el) return
    box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' })
  }, [selectedKey])
  return (
    <div ref={ref} className={['-mx-[var(--public-gutter)] overflow-x-auto px-(--public-gutter) lg:mx-0 lg:px-0', NO_SCROLLBAR, MASK, className].join(' ')}>
      <div className="flex w-max items-center gap-2 pr-6">{children}</div>
    </div>
  )
}

function SortSelect({ sort, onSortChange, className = '' }) {
  return (
    <label className={['relative block', className].join(' ')}>
      <span className="sr-only">Sắp xếp</span>
      <select
        value={sort}
        onChange={(event) => onSortChange(event.target.value)}
        className="h-11 w-full appearance-none rounded-full border border-ink/20 bg-paper pr-9 pl-4 text-sm text-ink outline-none focus:border-ink focus:ring-2 focus:ring-ink/15 lg:h-10"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <MaterialIcon name="expand_more" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-lg text-ink-muted" />
    </label>
  )
}

/**
 * Thanh lọc dính dưới header. Điện thoại/iPad dọc: tìm kiếm + nút "Bộ lọc" (mở sheet) + chip danh mục.
 * Từ 1024px: thêm chip giá và ô sắp xếp ngay trên thanh.
 */
export function CatalogFilterBar({
  search,
  onSearchChange,
  categories,
  categoryId,
  onCategoryChange,
  priceFilterId,
  onPriceChange,
  sort,
  onSortChange,
  sheetBadge,
  onOpenSheet,
  wishlistCount,
  onOpenWishlist,
}) {
  return (
    <div className="sticky top-[calc(var(--site-header-h)+env(safe-area-inset-top))] z-30 border-b border-hairline bg-paper/90 backdrop-blur-md">
      <Container>
        <div className="flex items-center gap-2 pt-2.5 pb-2">
          <div className="relative min-w-0 flex-1 lg:max-w-xs lg:flex-none lg:basis-64">
            <MaterialIcon name="search" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[20px] text-ink-muted" />
            <ImeInput
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Tìm hoa, tên mẫu, mã..."
              aria-label="Tìm sản phẩm"
              className="input-glass with-leading-icon h-11 !rounded-full !border-ink/20 !bg-paper !pr-10 text-[16px] focus:!border-ink lg:h-10"
            />
            {search ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute top-1/2 right-0 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-ink-muted hover:text-ink"
                aria-label="Xóa nội dung tìm kiếm"
              >
                <MaterialIcon name="close" className="text-[18px]" />
              </button>
            ) : null}
          </div>

          <LayoutGroup id="price-chips">
            <ChipScroller className="hidden min-w-0 flex-1 lg:block" selectedKey={priceFilterId}>
              <Chip selected={!priceFilterId} onClick={() => onPriceChange('')} pillId="price-pill">
                Mọi giá
              </Chip>
              {CATALOG_PRICE_FILTERS.map((filter) => (
                <Chip
                  key={filter.id}
                  selected={priceFilterId === filter.id}
                  onClick={() => onPriceChange(priceFilterId === filter.id ? '' : filter.id)}
                  pillId="price-pill"
                >
                  {PRICE_CHIP_LABELS[filter.id] || filter.label}
                </Chip>
              ))}
            </ChipScroller>
          </LayoutGroup>

          <SortSelect sort={sort} onSortChange={onSortChange} className="hidden w-44 shrink-0 lg:block" />

          <button
            type="button"
            onClick={onOpenSheet}
            className="relative flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-ink/20 bg-paper px-3.5 text-sm font-medium text-ink transition active:scale-95 lg:hidden"
            aria-label="Mở bộ lọc"
          >
            <MaterialIcon name="tune" className="text-[20px]" />
            <span className="hidden md:inline">Bộ lọc</span>
            {sheetBadge ? (
              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-petal px-1 text-[11px] font-bold text-white">
                {sheetBadge}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={onOpenWishlist}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/20 bg-paper text-ink transition active:scale-95 lg:h-10 lg:w-10"
            aria-label={wishlistCount ? `Đã thích, ${wishlistCount} mẫu` : 'Đã thích'}
          >
            <MaterialIcon name="favorite" filled={wishlistCount > 0} className={wishlistCount ? 'text-[20px] text-petal' : 'text-[20px]'} />
            {wishlistCount ? (
              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-bold text-paper tabular-nums">
                {wishlistCount}
              </span>
            ) : null}
          </button>
        </div>

        <LayoutGroup id="category-chips">
          <ChipScroller className="pb-2.5" selectedKey={categoryId}>
            <Chip selected={!categoryId} onClick={() => onCategoryChange('')} pillId="category-pill">
              Tất cả
            </Chip>
            {categories.map((category) => (
              <Chip
                key={category.id}
                selected={categoryId === category.id}
                onClick={() => onCategoryChange(categoryId === category.id ? '' : category.id)}
                pillId="category-pill"
              >
                {category.name}
              </Chip>
            ))}
          </ChipScroller>
        </LayoutGroup>
      </Container>
    </div>
  )
}

function SheetSection({ title, children }) {
  return (
    <section className="border-t border-hairline pt-4 first:border-t-0 first:pt-0">
      <h3 className="mb-3 text-sm font-semibold text-ink">{title}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  )
}

/** Sheet lọc cho màn nhỏ: chọn nháp rồi bấm Áp dụng. Từ md trở lên hiện giữa màn hình. */
export function FilterSheet({
  open,
  categories,
  draft,
  onDraftChange,
  onClose,
  onApply,
  onClear,
}) {
  useScrollLock(open)
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (typeof document === 'undefined') return null
  const dirty = Boolean(draft.categoryId || draft.priceFilterId || draft.sort !== DEFAULT_SORT)

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center md:items-center md:p-6 " {...overlayFade}>
          <button type="button" className="absolute inset-0 bg-ink/45" aria-label="Đóng bộ lọc" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="filter-sheet-title"
            initial={{ y: '100%' }}
            animate={{ y: 0, transition: { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 } }}
            exit={{ y: '100%', transition: { duration: 0.2 } }}
            className="public-ui relative z-10 flex max-h-[min(88dvh,680px)] w-full flex-col rounded-t-3xl shadow-2xl md:max-w-lg md:rounded-3xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3 pb-2 sm:px-5">
              <h2 id="filter-sheet-title" className={[SHOP_DISPLAY, 'text-xl text-ink'].join(' ')}>
                Bộ lọc
              </h2>
              <button type="button" onClick={onClose} className="-mr-1 flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-linen" aria-label="Đóng">
                <MaterialIcon name="close" className="text-[22px]" />
              </button>
            </div>

            <div data-scroll-lock-scrollable className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-2 pb-4 sm:px-5">
              <SheetSection title="Sắp xếp">
                {SORT_OPTIONS.map((option) => (
                  <Chip key={option.id} selected={draft.sort === option.id} onClick={() => onDraftChange({ sort: option.id })}>
                    {option.label}
                  </Chip>
                ))}
              </SheetSection>
              <SheetSection title="Khoảng giá">
                <Chip selected={!draft.priceFilterId} onClick={() => onDraftChange({ priceFilterId: '' })}>
                  Mọi mức giá
                </Chip>
                {CATALOG_PRICE_FILTERS.map((filter) => (
                  <Chip
                    key={filter.id}
                    selected={draft.priceFilterId === filter.id}
                    onClick={() => onDraftChange({ priceFilterId: draft.priceFilterId === filter.id ? '' : filter.id })}
                  >
                    {filter.label}
                  </Chip>
                ))}
              </SheetSection>
              <SheetSection title="Danh mục">
                <Chip selected={!draft.categoryId} onClick={() => onDraftChange({ categoryId: '' })}>
                  Tất cả
                </Chip>
                {categories.map((category) => (
                  <Chip
                    key={category.id}
                    selected={draft.categoryId === category.id}
                    onClick={() => onDraftChange({ categoryId: draft.categoryId === category.id ? '' : category.id })}
                  >
                    {category.name}
                  </Chip>
                ))}
              </SheetSection>
            </div>

            <div className="flex shrink-0 gap-2 border-t border-hairline bg-paper px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 md:rounded-b-3xl">
              <SecondaryCTA magnetic={false} onClick={onClear} disabled={!dirty} className="flex-1 disabled:opacity-40">
                Đặt lại
              </SecondaryCTA>
              <PrimaryCTA magnetic={false} onClick={onApply} className="flex-[1.4]">
                Áp dụng
              </PrimaryCTA>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

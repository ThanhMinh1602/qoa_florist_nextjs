import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, useParams } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import MessengerOrderSheet from '../../../components/common/MessengerOrderSheet'
import RichTextContent from '../../../components/common/RichTextContent'
import ShopImage from '../../../components/common/ShopImage'
import { useCatalog, useCatalogProduct } from '../../../hooks/swr'
import { Container, PrimaryCTA, SecondaryCTA } from '../../../components/public'
import { atelierEase as easeOut, revealGroup, revealItem } from '../../../components/public/motion'
import { cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { copyText } from '../../../utils/copyText'
import { formatMoney } from '../../../utils/money'
import CardUpsell from '../components/CardUpsell'
import ImageLightbox from '../components/ImageLightbox'
import ProductImagePager from '../components/ProductImagePager'
import ProductRail from '../components/ProductRail'
import WishlistButton from '../components/WishlistButton'
import { useRecentlyViewed } from '../hooks/useRecentlyViewed'
import { recallCardImage } from '../sharedImage'
import { SHOP_DISPLAY, clampQuantity, isProductInStock, priceLabel } from '../shopUtils'

const fadeUp = revealItem(18)
const stagger = revealGroup(0.08, 0.05)

const FRAME = 'aspect-[4/5] sm:aspect-[5/6] lg:max-h-[calc(100dvh-9rem)]'
const GALLERY_WRAP = '-mx-[var(--public-gutter)] sm:mx-0 sm:overflow-hidden sm:rounded-md'

function Breadcrumb({ product }) {
  const category = product?.categories?.[0]
  return (
    <nav aria-label="Đường dẫn" className="mb-3 flex flex-wrap items-center gap-x-2 text-sm text-ink-muted sm:mb-6">
      <Link to="/shop" className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 transition hover:text-petal">
        <MaterialIcon name="arrow_back" className="text-base" />
        Sản phẩm
      </Link>
      {category ? (
        <>
          <span className="text-ink-muted/50" aria-hidden="true">/</span>
          <Link to={`/shop?cat=${encodeURIComponent(category.id)}`} className="inline-flex min-h-11 items-center hover:text-petal">
            {category.name}
          </Link>
        </>
      ) : null}
    </nav>
  )
}

function QuantityStepper({ value, onChange }) {
  const btn = 'flex h-11 w-11 items-center justify-center rounded-full text-ink transition hover:bg-linen disabled:opacity-30 active:scale-90'
  return (
    <div className="inline-flex items-center rounded-full border border-ink/20 bg-paper" role="group" aria-label="Số lượng">
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="Giảm số lượng">
        <MaterialIcon name="remove" className="text-[20px]" />
      </button>
      <span className="min-w-10 text-center text-base font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= 99} aria-label="Tăng số lượng">
        <MaterialIcon name="add" className="text-[20px]" />
      </button>
    </div>
  )
}

function ColorSwatches({ colors, selected, onSelect }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-2" role="radiogroup" aria-label="Màu hoa">
      {colors.map((color) => {
        const isSelected = selected?.id === color.id
        const out = color.inStock === false
        const label = color.name || color.hex || 'Màu hoa'
        return (
          <button
            key={color.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={out ? `${label}, hết hàng` : label}
            title={label}
            onClick={() => onSelect(color.id)}
            className="relative flex h-11 w-11 items-center justify-center rounded-full"
          >
            {isSelected ? (
              <motion.span
                layoutId="swatch-ring"
                className="absolute inset-0 rounded-full border-2 border-ink"
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
              />
            ) : null}
            <span
              className={['relative h-8 w-8 overflow-hidden rounded-full border border-black/10 shadow-sm', out ? 'opacity-60' : ''].join(' ')}
              style={{ backgroundColor: color.hex || '#C4A484' }}
            >
              {out ? <span className="absolute top-1/2 left-[-10%] h-px w-[120%] -rotate-45 bg-ink/70" /> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function LoadingGallery({ id }) {
  const remembered = recallCardImage(id)
  return (
    <div className={GALLERY_WRAP}>
      <motion.div
        layoutId={`shop-img-${id}`}
        transition={{ type: 'spring', stiffness: 260, damping: 32 }}
        className={['relative overflow-hidden bg-linen', FRAME].join(' ')}
      >
        {remembered ? (
          <img src={cloudinaryUrl(remembered.url, { width: 800 })} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
        ) : (
          <div className="img-shimmer absolute inset-0" />
        )}
      </motion.div>
    </div>
  )
}

function ShopProductPage() {
  const { id } = useParams()
  const { product, isLoading, error } = useCatalogProduct(id)
  const { items: recent, record } = useRecentlyViewed()
  const [activeIndex, setActiveIndex] = useState(0)
  const [selectedColorId, setSelectedColorId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [withCard, setWithCard] = useState(false)
  const [order, setOrder] = useState({ open: false, channel: 'messenger' })
  const [lightbox, setLightbox] = useState(false)
  const [shareMsg, setShareMsg] = useState('')
  const [ctaVisible, setCtaVisible] = useState(true)
  const ctaRef = useRef(null)

  const colors = useMemo(() => {
    if (!Array.isArray(product?.colors)) return []
    return product.colors.filter((color) => Array.isArray(color.images) && color.images.length > 0)
  }, [product])

  const selectedColor = useMemo(() => {
    if (!colors.length) return null
    return colors.find((color) => color.id === selectedColorId) || colors[0]
  }, [colors, selectedColorId])

  const images = useMemo(() => {
    if (selectedColor?.images?.length) return selectedColor.images
    if (product?.images?.length) return product.images
    if (product?.mainImage) return [{ id: 'main', url: product.mainImage }]
    return []
  }, [selectedColor, product])

  // Đổi sản phẩm (từ rail gợi ý) → đặt lại lựa chọn.
  useEffect(() => {
    setSelectedColorId('')
    setActiveIndex(0)
    setQuantity(1)
    setWithCard(false)
    setShareMsg('')
  }, [id])

  useEffect(() => {
    setActiveIndex(0)
  }, [selectedColorId])

  useEffect(() => {
    if (product) record(product)
  }, [product, record])

  useEffect(() => {
    if (!product) return undefined
    const previous = document.title
    document.title = `${product.name} · QOA Florist`
    return () => {
      document.title = previous
    }
  }, [product])

  const goImage = useCallback(
    (direction) => {
      if (images.length < 2) return
      setActiveIndex((current) => (current + direction + images.length) % images.length)
    },
    [images.length],
  )

  useEffect(() => {
    if (images.length < 2 || lightbox) return undefined
    function onKey(event) {
      if (event.target instanceof HTMLElement && /input|textarea|select/i.test(event.target.tagName)) return
      if (event.key === 'ArrowRight') goImage(1)
      if (event.key === 'ArrowLeft') goImage(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goImage, images.length, lightbox])

  // Thanh CTA dưới màn hình chỉ hiện khi nút đặt hàng chính đã cuộn ra khỏi tầm nhìn.
  useEffect(() => {
    const el = ctaRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(([entry]) => setCtaVisible(entry.isIntersecting), { threshold: 0.2 })
    observer.observe(el)
    return () => observer.disconnect()
  }, [product?.id])

  const categoryId = product?.categories?.[0]?.id
  const { products: relatedSource } = useCatalog(
    { limit: 9, sort: categoryId ? 'newest' : 'popular', ...(categoryId ? { categoryId } : {}) },
    { isPaused: () => !product },
  )
  const related = (relatedSource || []).filter((item) => item.id !== product?.id).slice(0, 8)
  const recentOthers = recent.filter((item) => item.id !== product?.id)

  async function handleShare() {
    const url = window.location.href
    const data = { title: product.name, text: `${product.name} · QOA Florist`, url }
    if (navigator.share) {
      try {
        await navigator.share(data)
        return
      } catch (shareError) {
        if (shareError?.name === 'AbortError') return
      }
    }
    setShareMsg((await copyText(url)) ? 'Đã sao chép liên kết' : 'Không sao chép được')
    window.setTimeout(() => setShareMsg(''), 2200)
  }

  if (error || (!isLoading && !product)) {
    return (
      <Container size="narrow" className="py-16 text-center sm:py-24">
        <MaterialIcon name="local_florist" className="text-5xl text-ink/25" />
        <h1 className={[SHOP_DISPLAY, 'mt-4 text-3xl text-ink'].join(' ')}>Không tìm thấy sản phẩm</h1>
        <p className="mt-2 text-sm text-ink-muted">{error?.message || 'Bó hoa này có thể đã được ẩn hoặc đổi mã.'}</p>
        <PrimaryCTA to="/shop" className="mt-6">Về danh sách sản phẩm</PrimaryCTA>
      </Container>
    )
  }

  const inStock = product ? isProductInStock(product) : true
  const colorOut = selectedColor?.inStock === false
  const hasDiscount = product && Number(product.listPrice) > Number(product.price) && Number(product.price) > 0
  const discountPercent = hasDiscount ? Math.round((1 - Number(product.price) / Number(product.listPrice)) * 100) : 0
  const unit = Number(product?.price) || 0
  const askLabel = inStock && !colorOut ? 'Đặt' : 'Hỏi hàng'
  const openOrder = (channel) => setOrder({ open: true, channel })

  return (
    <Container className="pt-4 pb-28 sm:pt-8 lg:pb-24">
      <Breadcrumb product={product} />

      <div className="grid items-start gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14">
        <div className="space-y-3 lg:sticky lg:top-[calc(var(--site-header-h)+env(safe-area-inset-top)+1.5rem)]">
          {isLoading || !product ? (
            <LoadingGallery id={id} />
          ) : (
            <>
              <div className={['group relative', GALLERY_WRAP].join(' ')}>
                <ProductImagePager
                  images={images}
                  activeIndex={activeIndex}
                  onIndexChange={setActiveIndex}
                  alt={product.name}
                  layoutId={`shop-img-${product.id}`}
                  placeholderUrl={recallCardImage(product.id)?.url}
                  frameClassName={FRAME}
                  onOpen={images.length ? (index) => { setActiveIndex(index); setLightbox(true) } : undefined}
                />
                {images.length > 1 ? (
                  <>
                    <button type="button" onClick={() => goImage(-1)} className="absolute top-1/2 left-3 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-paper/90 text-ink shadow-card backdrop-blur-sm transition hover:bg-paper active:scale-90 sm:flex" aria-label="Ảnh trước">
                      <MaterialIcon name="chevron_left" className="text-2xl" />
                    </button>
                    <button type="button" onClick={() => goImage(1)} className="absolute top-1/2 right-3 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-paper/90 text-ink shadow-card backdrop-blur-sm transition hover:bg-paper active:scale-90 sm:flex" aria-label="Ảnh sau">
                      <MaterialIcon name="chevron_right" className="text-2xl" />
                    </button>
                    <span className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-ink/70 px-3 py-1 text-xs font-semibold text-white tabular-nums">
                      {activeIndex + 1} / {images.length}
                    </span>
                  </>
                ) : null}
              </div>

              {images.length > 1 ? (
                <ul className="-mx-[var(--public-gutter)] flex gap-2 overflow-x-auto px-(--public-gutter) pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {images.map((image, index) => {
                    const selected = index === activeIndex
                    return (
                      <li key={image.id || image.url} className="shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveIndex(index)}
                          aria-label={`Xem ảnh ${index + 1}`}
                          aria-current={selected}
                          className={[
                            'relative block h-16 w-12 overflow-hidden rounded-md border-2 transition sm:h-20 sm:w-16',
                            selected ? 'border-ink' : 'border-transparent opacity-65 hover:opacity-100',
                          ].join(' ')}
                        >
                          <ShopImage src={cloudinaryUrl(image.url, { width: 240 })} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </>
          )}
        </div>

        {isLoading || !product ? (
          <div className="space-y-4" aria-hidden="true">
            <div className="img-shimmer h-10 w-4/5 rounded-xl" />
            <div className="img-shimmer h-7 w-1/3 rounded-lg" />
            <div className="img-shimmer h-24 rounded-2xl" />
            <div className="img-shimmer h-14 rounded-full" />
          </div>
        ) : (
          <motion.div key={product.id} initial="hidden" animate="show" variants={stagger} className="min-w-0 space-y-6 sm:space-y-7">
            <motion.header variants={fadeUp}>
              {product.code ? <p className="mb-2 font-num text-sm text-ink-muted">Mã {product.code}</p> : null}
              <h1 className={[SHOP_DISPLAY, 'text-balance text-headline text-ink'].join(' ')}>
                {product.name}
              </h1>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="flex items-baseline gap-3 tabular-nums">
                  <span className="text-2xl font-semibold text-ink sm:text-3xl">{priceLabel(product.price)}</span>
                  {hasDiscount ? <span className="text-sm text-ink-muted line-through">{formatMoney(product.listPrice)}</span> : null}
                  {discountPercent >= 5 ? <span className="rounded-full bg-petal px-2.5 py-0.5 text-xs font-semibold text-white">Giảm {discountPercent}%</span> : null}
                </p>
                <p className={['inline-flex items-center gap-1.5 text-sm font-medium', inStock ? 'text-success' : 'text-error'].join(' ')}>
                  <span className={['h-2 w-2 rounded-full', inStock ? 'bg-success' : 'bg-error'].join(' ')} aria-hidden="true" />
                  {inStock ? 'Còn hàng' : 'Tạm hết hàng'}
                </p>
              </div>
            </motion.header>

            {colors.length ? (
              <motion.div variants={fadeUp}>
                <p className="mb-1 text-sm text-ink-muted">
                  Màu hoa: <span className="font-semibold text-ink">{selectedColor?.name || selectedColor?.hex || 'Mặc định'}</span>
                </p>
                <ColorSwatches colors={colors} selected={selectedColor} onSelect={setSelectedColorId} />
                {colorOut ? (
                  <p className="mt-2 text-sm text-error" role="status">
                    Màu này đang tạm hết. Bạn vẫn có thể nhắn shop để hỏi ngày có hàng.
                  </p>
                ) : null}
              </motion.div>
            ) : null}

            <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <QuantityStepper value={quantity} onChange={(next) => setQuantity(clampQuantity(next))} />
              {unit > 0 && quantity > 1 ? (
                <p className="text-sm text-ink-muted tabular-nums">
                  Tạm tính <span className="font-semibold text-ink">{formatMoney(unit * quantity)}</span>
                </p>
              ) : null}
            </motion.div>

            <motion.div variants={fadeUp} className="space-y-3">
              <div ref={ctaRef} className="grid gap-3 sm:grid-cols-2">
                <PrimaryCTA size="lg" block icon="chat_bubble" onClick={() => openOrder('messenger')}>
                  {askLabel} qua Messenger
                </PrimaryCTA>
                <SecondaryCTA size="lg" block icon="forum" onClick={() => openOrder('zalo')}>
                  {askLabel} qua Zalo
                </SecondaryCTA>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <WishlistButton product={product} variant="chip" />
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-ink/20 bg-paper px-4 text-sm font-medium text-ink transition hover:border-ink/40"
                >
                  <MaterialIcon name="ios_share" className="text-[19px]" />
                  <span aria-live="polite">{shareMsg || 'Chia sẻ'}</span>
                </button>
              </div>
              <p className="text-sm leading-relaxed text-ink-muted">
                Mỗi bó được làm theo đơn. Shop xác nhận màu, lời thiệp và giờ giao qua chat trước khi làm.
              </p>
            </motion.div>

            <motion.div variants={fadeUp}>
              <CardUpsell checked={withCard} onChange={setWithCard} />
            </motion.div>

            {product.description || product.materials ? (
              <motion.section variants={fadeUp} className="border-t border-hairline pt-6">
                <h2 className={[SHOP_DISPLAY, 'text-xl text-ink sm:text-2xl'].join(' ')}>Về bó hoa này</h2>
                {product.description ? (
                  <RichTextContent className="mt-3 max-w-prose text-[15px] leading-relaxed sm:text-base" html={product.description} />
                ) : null}
                {product.materials ? (
                  <p className="mt-4 max-w-prose text-sm leading-relaxed text-ink-muted">
                    <span className="font-semibold text-ink">Gồm: </span>
                    {product.materials}
                  </p>
                ) : null}
              </motion.section>
            ) : null}
          </motion.div>
        )}
      </div>

      {product ? (
        <>
          <ProductRail title="Có thể bạn cũng thích" products={related} linkTo={categoryId ? `/shop?cat=${encodeURIComponent(categoryId)}` : '/shop'} />
          <ProductRail title="Bạn vừa xem" products={recentOthers} />
        </>
      ) : null}

      <AnimatePresence>
        {product && !ctaVisible ? (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0, transition: { duration: 0.32, ease: easeOut } }}
            exit={{ y: '100%', transition: { duration: 0.2 } }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-paper/95 px-(--public-gutter) pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
          >
            <div className="mx-auto flex max-w-7xl items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-ink-muted">
                  {product.name}{selectedColor?.name ? ` · ${selectedColor.name}` : ''}{quantity > 1 ? ` · x${quantity}` : ''}
                </p>
                <p className="text-base font-semibold text-ink tabular-nums">
                  {unit > 0 ? formatMoney(unit * quantity) : 'Liên hệ'}
                </p>
              </div>
              <SecondaryCTA size="sm" magnetic={false} onClick={() => openOrder('zalo')} aria-label={`${askLabel} qua Zalo`}>
                Zalo
              </SecondaryCTA>
              <PrimaryCTA size="sm" magnetic={false} onClick={() => openOrder('messenger')}>
                {askLabel} hoa
              </PrimaryCTA>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <ImageLightbox
        open={lightbox}
        images={images}
        index={activeIndex}
        onIndexChange={setActiveIndex}
        onClose={() => setLightbox(false)}
        alt={product?.name || ''}
      />

      <MessengerOrderSheet
        open={order.open}
        channel={order.channel}
        product={product}
        selectedColor={selectedColor}
        quantity={quantity}
        withCard={withCard}
        onClose={() => setOrder((current) => ({ ...current, open: false }))}
      />
    </Container>
  )
}

export default ShopProductPage

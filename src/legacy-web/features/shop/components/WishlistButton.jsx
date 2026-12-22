import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { useWishlist } from '../hooks/useWishlist'

/** Nút tim (vùng chạm 44px). `variant="chip"` có chữ, dùng ở trang sản phẩm. */
function WishlistButton({ product, variant = 'icon', className = '' }) {
  const { has, toggle } = useWishlist()
  const liked = has(product.id)
  const label = liked ? 'Bỏ khỏi danh sách yêu thích' : 'Thêm vào yêu thích'

  function handle(event) {
    event.preventDefault()
    event.stopPropagation()
    toggle(product)
  }

  if (variant === 'chip') {
    return (
      <button
        type="button"
        onClick={handle}
        aria-pressed={liked}
        aria-label={label}
        className={[
          'inline-flex h-11 items-center gap-2 rounded-full border border-ink/20 bg-paper px-4 text-sm font-medium text-ink transition hover:border-ink/40',
          className,
        ].join(' ')}
      >
        <motion.span key={String(liked)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 14 }} className="inline-flex">
          <MaterialIcon name="favorite" filled={liked} className={liked ? 'text-[20px] text-petal' : 'text-[20px]'} />
        </motion.span>
        {liked ? 'Đã thích' : 'Yêu thích'}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handle}
      aria-pressed={liked}
      aria-label={label}
      className={['flex h-11 w-11 items-center justify-center', className].join(' ')}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-paper/90 text-ink shadow-card backdrop-blur-sm transition active:scale-90">
        <motion.span key={String(liked)} initial={{ scale: 0.55 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 14 }} className="inline-flex">
          <MaterialIcon name="favorite" filled={liked} className={liked ? 'text-[19px] text-petal' : 'text-[19px]'} />
        </motion.span>
      </span>
    </button>
  )
}

export default WishlistButton

import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { easeOut } from '../../../lib/motion'
import { SHOP_DISPLAY } from '../shopUtils'

/** Banner dịp tặng (?occasion=): giới thiệu dịp, gợi ý danh mục có thật, dẫn sang mẫu thiệp QR 3D. */
function OccasionBanner({ occasion, suggestions = [], categoryId, onPickCategory, onDismiss }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: easeOut }}
      className="mb-6 flex overflow-hidden rounded-2xl border border-hairline bg-paper sm:mb-8"
      aria-label={`Hoa cho dịp ${occasion.name}`}
    >
      <div className="min-w-0 flex-1 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm text-ink-muted">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: occasion.accent }} aria-hidden="true" />
              Đang xem theo dịp
            </p>
            <h2 className={[SHOP_DISPLAY, 'mt-1 text-2xl leading-tight text-ink sm:text-3xl'].join(' ')}>
              Hoa cho dịp {occasion.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="-mt-1 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-linen"
            aria-label="Bỏ chọn dịp"
          >
            <MaterialIcon name="close" className="text-[20px]" />
          </button>
        </div>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-muted">{occasion.description}</p>

        {suggestions.length ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-muted">Gợi ý danh mục:</span>
            {suggestions.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => onPickCategory(category.id)}
                aria-pressed={categoryId === category.id}
                className={[
                  'inline-flex h-11 items-center rounded-full border px-4 text-sm font-medium transition',
                  categoryId === category.id
                    ? 'border-ink bg-ink text-paper'
                    : 'border-ink/20 text-ink hover:border-ink/40',
                ].join(' ')}
              >
                {category.name}
              </button>
            ))}
          </div>
        ) : null}

        <Link to="/shop/card" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-petal hover:underline">
          <MaterialIcon name="auto_awesome" className="text-[18px]" />
          Xem mẫu thiệp QR 3D cho dịp này
        </Link>
      </div>
      <div className="hidden w-32 shrink-0 sm:block md:w-44" style={{ background: occasion.thumb }} aria-hidden="true" />
    </motion.section>
  )
}

export default OccasionBanner

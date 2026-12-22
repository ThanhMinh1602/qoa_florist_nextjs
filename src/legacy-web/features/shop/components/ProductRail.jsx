import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { revealGroup, revealItem } from '../../../components/public/motion'

const fadeUp = revealItem(18)
const stagger = revealGroup(0.08)
import { SHOP_DISPLAY } from '../shopUtils'
import ProductCard from './ProductCard'

/** Hàng sản phẩm cuộn ngang có snap: vuốt trên cảm ứng, thanh cuộn/shift+lăn trên desktop. */
function ProductRail({ title, products, linkTo, linkLabel = 'Xem tất cả' }) {
  if (!products?.length) return null
  return (
    <motion.section
      className="mt-14 sm:mt-20"
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.15 }}
      variants={stagger}
    >
      <motion.div variants={fadeUp} className="mb-5 flex items-end justify-between gap-4 sm:mb-7">
        <h2 className={[SHOP_DISPLAY, 'text-title-ed text-ink sm:text-headline'].join(' ')}>{title}</h2>
        {linkTo ? (
          <Link to={linkTo} className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-petal hover:underline">
            {linkLabel}
          </Link>
        ) : null}
      </motion.div>
      <motion.ul
        variants={fadeUp}
        className="-mx-[var(--public-gutter)] flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-pl-(--public-gutter) px-(--public-gutter) pb-3 sm:gap-5 lg:mx-0 lg:scroll-pl-0 lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {products.map((item) => (
          <li key={item.id} className="w-[44vw] max-w-[15rem] shrink-0 snap-start sm:w-[30vw] sm:max-w-[17rem] lg:w-[16rem]">
            <ProductCard product={item} sizes="(min-width: 1024px) 256px, 44vw" />
          </li>
        ))}
      </motion.ul>
    </motion.section>
  )
}

export default ProductRail

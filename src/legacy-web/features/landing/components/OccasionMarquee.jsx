import { Marquee } from '../../../components/public/Marquee'
import { OCCASIONS } from '../../../constants/occasions'

function Bloom({ className = '' }) {
  return (
    <svg viewBox="0 0 12 12" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M6 0c.9 2.4.9 3.6 0 6-.9-2.4-.9-3.6 0-6Zm0 12c-.9-2.4-.9-3.6 0-6 .9 2.4.9 3.6 0 6ZM0 6c2.4-.9 3.6-.9 6 0-2.4.9-3.6.9-6 0Zm12 0c-2.4.9-3.6.9-6 0 2.4-.9 3.6-.9 6 0Z"
      />
    </svg>
  )
}

/** Dải tên các dịp tặng chạy ngang (trang trí — danh sách bấm được nằm ở section Dịp tặng ngay dưới). */
function OccasionMarquee() {
  return (
    <div className="grain border-b border-hairline bg-linen py-4 sm:py-5">
      <Marquee speed={70}>
        {OCCASIONS.map((occasion) => (
          <span key={occasion.id} className="flex items-center">
            <span className="font-editorial px-5 text-[clamp(1.5rem,1.15rem+1.5vw,2.5rem)] leading-none whitespace-nowrap text-ink italic sm:px-8">
              {occasion.name}
            </span>
            <Bloom className="h-3 w-3 text-petal sm:h-3.5 sm:w-3.5" />
          </span>
        ))}
      </Marquee>
    </div>
  )
}

export default OccasionMarquee

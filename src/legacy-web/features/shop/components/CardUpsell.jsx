import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { getOccasionById } from '../../../constants/occasions'
import { SHOP_DISPLAY } from '../shopUtils'

const SAMPLE_OCCASIONS = ['tinh_yeu', 'sinh_nhat', 'ky_niem']

/** Gợi ý kèm thiệp QR 3D: công tắc "kèm thiệp" đi vào tin đặt hàng + link xem mẫu thiệp. */
function CardUpsell({ checked, onChange }) {
  return (
    <section className="overflow-hidden rounded-lg border border-hairline bg-paper">
      <div className="flex items-stretch gap-4 p-4 sm:p-5">
        <div className="relative hidden w-24 shrink-0 sm:block" aria-hidden="true">
          {SAMPLE_OCCASIONS.map((id, index) => (
            <span
              key={id}
              className="absolute h-24 w-[4.5rem] rounded-lg border-2 border-paper shadow-card"
              style={{
                background: getOccasionById(id)?.thumb,
                left: index * 14,
                top: index * 8,
                transform: `rotate(${(index - 1) * 5}deg)`,
                zIndex: index,
              }}
            />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className={[SHOP_DISPLAY, 'text-lg leading-snug text-ink'].join(' ')}>Kèm thiệp QR 3D</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
            Người nhận quét mã QR trên bó hoa để mở một tấm thiệp 3D có nhạc và lời chúc của bạn.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            <button
              type="button"
              role="switch"
              aria-checked={checked}
              onClick={() => onChange(!checked)}
              className="-ml-1 inline-flex min-h-11 items-center gap-3 rounded-full pr-2 pl-1 text-sm font-medium text-ink"
            >
              <span
                className={['relative h-7 w-12 rounded-full transition-colors duration-200', checked ? 'bg-ink' : 'bg-linen-deep'].join(' ')}
              >
                <span
                  className={['absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-200', checked ? 'translate-x-5' : ''].join(' ')}
                />
              </span>
              {checked ? 'Đã chọn kèm thiệp' : 'Kèm thiệp cho bó hoa này'}
            </button>
            <Link
              to="/shop/card"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-petal hover:underline"
            >
              Xem các mẫu thiệp
              <MaterialIcon name="arrow_forward" className="text-base" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export default CardUpsell

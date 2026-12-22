import { useEffect, useRef } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { OccasionChip } from '../../../components/public'
import { getEffectById } from '../../../constants/effects'
import { OCCASIONS, getOccasionById } from '../../../constants/occasions'

/** Cuộn ngang để mục đang chọn vào giữa — không đụng cuộn dọc của trang (khác scrollIntoView). */
function centerSelected(container) {
  const item = container?.querySelector('[aria-pressed="true"]')
  if (!item || container.scrollWidth <= container.clientWidth) return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  container.scrollTo({ left: item.offsetLeft - (container.clientWidth - item.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' })
}

/**
 * Chip dịp tặng (OccasionChip của components/public). layout="scroll": một hàng cuộn ngang (bottom sheet); "wrap": xuống dòng.
 */
export function OccasionChips({ value, onChange, layout = 'wrap' }) {
  const listRef = useRef(null)

  // Hàng cuộn ngang: giữ chip đang chọn trong tầm nhìn (vd mở từ ?occasion=).
  useEffect(() => {
    if (layout === 'scroll') centerSelected(listRef.current)
  }, [value, layout])

  return (
    <div ref={listRef} className={`qc-chips qc-chips--${layout}`} role="group" aria-label="Dịp tặng">
      {OCCASIONS.map((occasion) => (
        <OccasionChip
          key={occasion.id}
          occasion={occasion}
          active={occasion.id === value}
          onClick={() => onChange(occasion.id)}
          title={occasion.description}
        />
      ))}
    </div>
  )
}

/**
 * Hiệu ứng của dịp đang chọn. layout="grid" (thẻ có mô tả) | "rail" (hàng ngang gọn cho bottom sheet).
 * key theo dịp → danh sách mới chạy lại animation vào (CSS, tắt khi reduced-motion).
 */
export function EffectGrid({ occasionId, value, onChange, layout = 'grid' }) {
  const occasion = getOccasionById(occasionId)
  const railRef = useRef(null)

  useEffect(() => {
    if (layout === 'rail') centerSelected(railRef.current)
  }, [value, layout])

  if (!occasion) return null

  return (
    <div
      ref={railRef}
      key={occasion.id}
      className={`qc-effects qc-effects--${layout}`}
      role="group"
      aria-label={`Hiệu ứng cho ${occasion.name.toLocaleLowerCase('vi')}`}
    >
      {occasion.effects.map((id, index) => {
        const effect = getEffectById(id)
        if (!effect) return null
        const selected = id === value
        return (
          <button
            key={id}
            type="button"
            className={`qc-effect ${selected ? 'is-on' : ''}`}
            aria-pressed={selected}
            onClick={() => onChange(id)}
            style={{ '--i': index, '--thumb': effect.thumb, '--fx-accent': effect.accent }}
          >
            <span className="qc-effect__thumb" aria-hidden>
              <MaterialIcon name={effect.icon} className="qc-effect__icon" />
            </span>
            <span className="qc-effect__text">
              <span className="qc-effect__name">{effect.name}</span>
              {layout === 'grid' ? <span className="qc-effect__desc">{effect.description}</span> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

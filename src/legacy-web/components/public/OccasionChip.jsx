import { Link } from 'react-router-dom'
import { getOccasionById } from '../../constants/occasions'

/** Chấm màu của dịp (gradient `thumb` trong constants/occasions.js). */
export function OccasionSwatch({ occasion, size = 32, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={['inline-block shrink-0 rounded-full ring-1 ring-ink/10 ring-inset', className].join(' ')}
      style={{ width: size, height: size, background: occasion?.thumb }}
    />
  )
}

/**
 * Chip dịp tặng (lọc shop, chọn dịp thiệp). `occasion`: object hoặc id.
 * `to` → Link (aria-current khi active); không có `to` → <button aria-pressed> gọi onClick(occasion).
 * Cao 44px (vùng chạm). tone="paper" khi nằm trên nền ink.
 */
export function OccasionChip({ occasion: occasionOrId, to, onClick, active = false, tone = 'ink', className = '', ...rest }) {
  const occasion = typeof occasionOrId === 'string' ? getOccasionById(occasionOrId) : occasionOrId
  if (!occasion) return null

  const look = active
    ? tone === 'paper'
      ? 'border-paper bg-paper text-ink'
      : 'border-ink bg-ink text-paper'
    : tone === 'paper'
      ? 'border-paper/25 text-paper hover:border-paper/60'
      : 'border-hairline bg-paper/60 text-ink hover:border-ink/40'
  const cls = [
    'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border py-1 pr-4 pl-1.5 text-sm font-medium transition-colors duration-300',
    look,
    className,
  ].join(' ')
  const content = (
    <>
      <OccasionSwatch occasion={occasion} size={30} />
      <span>{occasion.name}</span>
    </>
  )

  if (to) {
    return (
      <Link to={to} className={cls} aria-current={active ? 'true' : undefined} {...rest}>
        {content}
      </Link>
    )
  }
  return (
    <button type="button" className={cls} aria-pressed={active} onClick={() => onClick?.(occasion)} {...rest}>
      {content}
    </button>
  )
}

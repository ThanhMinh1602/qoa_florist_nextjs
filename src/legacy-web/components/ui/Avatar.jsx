import { cx } from './cx'

/** Tông nền theo tên (ổn định) — chỉ dùng các tông mềm, chữ đậm cùng họ để đạt AA */
const TONES = [
  'bg-clay-100 text-clay-800',
  'bg-success-soft text-success',
  'bg-info-soft text-info',
  'bg-warning-soft text-warning',
  'bg-rose-soft text-rose',
  'bg-warm-200 text-warm-800',
]

const SIZES = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-6 w-6 text-[11px]',
  md: 'h-8 w-8 text-caption',
  lg: 'h-10 w-10 text-body',
}

/** "Nguyễn Thanh Minh" → "NM"; "hoa" → "H" */
export function initialsOf(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  const first = words[0][0]
  const last = words.length > 1 ? words[words.length - 1][0] : ''
  return (first + last).toLocaleUpperCase('vi')
}

function toneOf(name = '') {
  let hash = 0
  for (const char of String(name)) hash = (hash * 31 + char.codePointAt(0)) >>> 0
  return TONES[hash % TONES.length]
}

/** <Avatar name="Nguyễn Thanh Minh" size="md" src={url?} /> — ảnh nếu có, không thì chữ cái đầu */
function Avatar({ name, src, size = 'md', className }) {
  const sizeClass = SIZES[size] || SIZES.md
  if (src) {
    return <img src={src} alt={name || ''} className={cx('shrink-0 rounded-full object-cover ring-1 ring-line', sizeClass, className)} />
  }
  return (
    <span
      role="img"
      aria-label={name || undefined}
      className={cx('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold', sizeClass, toneOf(name), className)}
    >
      {initialsOf(name)}
    </span>
  )
}

export default Avatar

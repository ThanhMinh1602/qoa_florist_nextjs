import { useId } from 'react'
import { motion } from 'framer-motion'
import { easings } from '../../lib/motion'
import { cx } from './cx'

/** 1.250.000 → "1,25tr"; 1,2 tỷ; 850k. Dùng cho nhãn trục/cột gọn. */
export function formatCompactVnd(value) {
  const n = Number(value) || 0
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  const fmt = (x, digits) => x.toLocaleString('vi-VN', { maximumFractionDigits: digits })
  if (abs >= 1e9) return `${sign}${fmt(abs / 1e9, 2)} tỷ`
  if (abs >= 1e6) return `${sign}${fmt(abs / 1e6, 1)}tr`
  if (abs >= 1e3) return `${sign}${fmt(abs / 1e3, 0)}k`
  return `${sign}${fmt(abs, 0)}`
}

const SERIES_FILL = ['fill-primary', 'fill-accent/80']
const SERIES_SWATCH = ['bg-primary', 'bg-accent/80']
const H = 160
const PAD_TOP = 18
const PAD_BOTTOM = 22

/**
 * Biểu đồ cột SVG, 1–2 chuỗi, không phụ thuộc thư viện.
 *   <MiniBarChart title="Doanh thu 6 tháng" description="…" series={['Doanh thu', 'Lãi gộp']}
 *     data={[{ label: 'T12', values: [12000000, 4500000] }]} />
 * Mỗi cột có <title> (tooltip gốc) + aria-label; cột tăng từ đáy khi vào trang (tắt khi giảm chuyển động).
 * highlightLast: cột cuối (tháng hiện tại) đậm hơn, các cột trước nhạt.
 */
function MiniBarChart({ data = [], series = [], title, description, format = formatCompactVnd, formatFull, highlightLast = false, className }) {
  const uid = useId()
  const n = data.length
  const seriesCount = Math.max(1, ...data.map((d) => d.values?.length || 1))
  const W = Math.min(Math.max(n * 56, 280), 640)
  const slotW = W / Math.max(n, 1)
  const max = Math.max(1, ...data.flatMap((d) => d.values || []))
  const plotH = H - PAD_TOP - PAD_BOTTOM
  const groupW = Math.min(slotW - Math.min(14, slotW * 0.3), seriesCount * 26)
  const barW = groupW / seriesCount
  const showValues = n <= 8
  const labelEvery = n > 18 ? 3 : n > 10 ? 2 : 1
  const full = formatFull || format
  const summary = description || data.map((d) => `${d.label}: ${(d.values || []).map((v) => full(v)).join(' / ')}`).join('; ')

  return (
    <figure className={cx('m-0', className)}>
      {series.length > 1 ? (
        <figcaption className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-warm-600">
          {series.map((name, index) => (
            <span key={name} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cx('h-2.5 w-2.5 rounded-[3px]', SERIES_SWATCH[index % 2])} />
              {name}
            </span>
          ))}
        </figcaption>
      ) : null}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`} className="block h-auto w-full overflow-visible">
        <title id={`${uid}-t`}>{title}</title>
        <desc id={`${uid}-d`}>{summary}</desc>
        <line x1="0" x2={W} y1={H - PAD_BOTTOM} y2={H - PAD_BOTTOM} className="stroke-line-strong" strokeWidth="1" />
        {data.map((d, i) => {
          const cx0 = i * slotW + slotW / 2
          const x0 = cx0 - groupW / 2
          const isLast = i === n - 1
          const dim = highlightLast && !isLast
          return (
            <g key={d.key ?? d.label} tabIndex={0} role="img" aria-label={`${d.label}: ${(d.values || []).map((v, k) => `${series[k] ? `${series[k]} ` : ''}${full(v)}`).join(', ')}`} className="group outline-none">
              <title>{`${d.label} — ${(d.values || []).map((v, k) => `${series[k] ? `${series[k]}: ` : ''}${full(v)}`).join(' · ')}`}</title>
              <rect x={cx0 - slotW / 2 + 1} y={PAD_TOP - 6} width={slotW - 2} height={plotH + 6} rx="6" className="fill-transparent transition-colors group-hover:fill-warm-100 group-focus-visible:fill-warm-100" />
              {(d.values || []).map((v, k) => {
                const h = Math.max(v > 0 ? 3 : 0, (Math.max(v, 0) / max) * plotH)
                return (
                  <g key={k}>
                    <motion.rect
                      x={x0 + k * barW + (seriesCount > 1 ? 1.5 : 0)}
                      y={H - PAD_BOTTOM - h}
                      width={barW - (seriesCount > 1 ? 3 : 0)}
                      height={h}
                      rx="4"
                      className={cx(SERIES_FILL[k % 2], dim && 'opacity-45', 'transition-opacity group-hover:opacity-100')}
                      style={{ transformBox: 'fill-box', transformOrigin: 'bottom' }}
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.6, delay: 0.06 + i * 0.045, ease: easings.emphasized }}
                    />
                    {showValues && seriesCount === 1 ? (
                      <text x={x0 + k * barW + barW / 2} y={H - PAD_BOTTOM - h - 5} textAnchor="middle" className="fill-warm-700 font-num text-[11px]">{format(v)}</text>
                    ) : null}
                  </g>
                )
              })}
              {i % labelEvery === 0 ? (
                <text x={cx0} y={H - 6} textAnchor="middle" className={cx('text-[11px]', isLast ? 'fill-on-surface font-semibold' : 'fill-warm-600')}>{d.label}</text>
              ) : null}
            </g>
          )
        })}
      </svg>
    </figure>
  )
}

export default MiniBarChart

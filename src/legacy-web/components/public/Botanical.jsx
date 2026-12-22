import { motion } from 'framer-motion'
import { atelierEase, revealViewport } from './motion'

// Nét vẽ tay bằng code: cành lá (sprig) và bông hoa năm cánh. Chỉ trang trí — luôn aria-hidden.
const SPRIG = [
  'M60 236 C 58 190, 64 150, 58 104 C 54 70, 60 40, 70 8',
  'M59 196 C 40 188, 26 172, 22 150 C 40 154, 54 170, 59 196',
  'M60 168 C 78 158, 92 140, 96 118 C 78 124, 64 142, 60 168',
  'M58 132 C 40 124, 30 106, 28 86 C 44 92, 56 110, 58 132',
  'M58 100 C 74 90, 84 72, 86 52 C 70 60, 60 78, 58 100',
  'M64 58 C 52 48, 48 34, 50 20 C 60 28, 64 42, 64 58',
]

const BLOOM = [
  'M60 60 C 48 42, 50 22, 60 12 C 70 22, 72 42, 60 60',
  'M60 60 C 80 52, 98 58, 104 72 C 90 80, 72 74, 60 60',
  'M60 60 C 74 76, 76 96, 66 108 C 54 100, 52 80, 60 60',
  'M60 60 C 46 76, 28 82, 16 74 C 20 60, 40 54, 60 60',
  'M60 60 C 40 56, 24 44, 22 28 C 38 26, 54 40, 60 60',
  'M60 60 m -5 0 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0',
]

const SHAPES = {
  sprig: { viewBox: '0 0 120 240', paths: SPRIG },
  bloom: { viewBox: '0 0 120 120', paths: BLOOM },
}

/** Nét hoa lá mảnh, tự vẽ khi cuộn tới (pathLength). Màu theo currentColor. */
export function Botanical({ shape = 'sprig', className = '', strokeWidth = 1.1, draw = true }) {
  const { viewBox, paths } = SHAPES[shape] ?? SHAPES.sprig
  return (
    <svg
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={['pointer-events-none', className].join(' ')}
    >
      {paths.map((d, i) =>
        draw ? (
          <motion.path
            key={d}
            d={d}
            initial={{ pathLength: 0, opacity: 0 }}
            whileInView={{ pathLength: 1, opacity: 1 }}
            viewport={revealViewport}
            transition={{ duration: 1.6, ease: atelierEase, delay: 0.15 + i * 0.12 }}
          />
        ) : (
          <path key={d} d={d} />
        ),
      )}
    </svg>
  )
}

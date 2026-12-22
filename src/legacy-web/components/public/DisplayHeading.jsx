import { motion } from 'framer-motion'
import { splitLines } from '../../constants/landingCopy'
import { atelierEase, revealViewport } from './motion'

const SIZE = {
  hero: 'text-hero',
  headline: 'text-headline',
  title: 'text-title-ed',
}

/**
 * Tiêu đề serif (Fraunces). `text` (chuỗi có \n hoặc mảng dòng) → mỗi dòng trồi lên sau mặt nạ khi vào màn hình.
 * `onMount`: chạy ngay khi mount (hero) thay vì chờ cuộn tới. Không có `text` → render `children` tĩnh.
 */
export function DisplayHeading({
  as = 'h2',
  size = 'headline',
  text,
  reveal = true,
  onMount = false,
  delay = 0,
  tone = 'ink',
  className = '',
  children,
}) {
  const cls = ['font-editorial text-balance', tone === 'paper' ? 'text-paper' : 'text-ink', SIZE[size] ?? '', className].join(' ')
  const lines = text == null ? null : Array.isArray(text) ? text.filter(Boolean) : splitLines(text)
  const Tag = as

  if (!lines) return <Tag className={cls}>{children}</Tag>
  if (!reveal) {
    return (
      <Tag className={cls}>
        {lines.map((line, i) => (
          <span key={`${line}-${i}`} className="block">
            {line}
          </span>
        ))}
      </Tag>
    )
  }

  const M = motion[as] ?? motion.h2
  const trigger = onMount ? { animate: 'show' } : { whileInView: 'show', viewport: revealViewport }
  return (
    <M
      className={cls}
      initial="hidden"
      {...trigger}
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: delay } } }}
    >
      {lines.map((line, i) => (
        // padding/margin âm: mặt nạ cao hơn dòng chữ để dấu tiếng Việt và chân chữ g/y không bị cắt
        <span key={`${line}-${i}`} className="-mt-[0.14em] -mb-[0.18em] block overflow-hidden pt-[0.14em] pb-[0.18em]">
          <motion.span
            className="block"
            variants={{ hidden: { y: '108%' }, show: { y: '0%', transition: { duration: 1, ease: atelierEase } } }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </M>
  )
}

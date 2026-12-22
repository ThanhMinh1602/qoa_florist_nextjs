import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import MaterialIcon from '../common/MaterialIcon'
import { Marquee } from './Marquee'

const STORAGE_KEY = 'qoa-announcement-dismissed'
// Dài hơn mức này thì chạy chữ (điện thoại không đủ chỗ cho một dòng)
const MARQUEE_MIN_CHARS = 56

function readDismissed() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

/**
 * Dải thông báo trên header (Cài đặt > Banner / Hero). Khách đóng → nhớ theo nội dung: đổi chữ thì hiện lại.
 * `collapsed`: thu gọn khi trang đã cuộn (header cố định nên không giật bố cục). `preview` (admin): luôn hiện, không nhớ.
 */
function AnnouncementBar({ announcement, collapsed = false, preview = false }) {
  const { text, link } = announcement
  const [dismissed, setDismissed] = useState(!preview)

  // Đọc localStorage sau khi mount (tránh lệch SSR/CSR). Preview admin: luôn hiện.
  useEffect(() => {
    if (!preview) setDismissed(readDismissed() === text)
  }, [text, preview])

  function dismiss() {
    if (preview) return
    setDismissed(true)
    try {
      window.localStorage.setItem(STORAGE_KEY, text)
    } catch {
      /* chế độ riêng tư: chỉ ẩn trong phiên */
    }
  }

  const long = text.length > MARQUEE_MIN_CHARS
  const label = (
    <span className="inline-flex items-center gap-2 whitespace-nowrap px-6">
      <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-petal-soft" aria-hidden="true">
        <path
          fill="currentColor"
          d="M6 0c.9 2.4.9 3.6 0 6-.9-2.4-.9-3.6 0-6Zm0 12c-.9-2.4-.9-3.6 0-6 .9 2.4.9 3.6 0 6ZM0 6c2.4-.9 3.6-.9 6 0-2.4.9-3.6.9-6 0Zm12 0c-2.4.9-3.6.9-6 0 2.4-.9 3.6-.9 6 0Z"
        />
      </svg>
      {text}
    </span>
  )
  const content = long ? (
    <Marquee speed={Math.max(18, Math.round(text.length / 3))} label={text}>
      {label}
      {label}
    </Marquee>
  ) : (
    <span className="block truncate text-center">{text}</span>
  )
  const internal = link.startsWith('/') && !link.startsWith('//')
  const linkCls = 'block min-w-0 flex-1 underline-offset-4 hover:underline'

  return (
    <div className="announce-collapse" data-hidden={collapsed || dismissed || undefined} aria-hidden={collapsed || dismissed || undefined}>
      <div className="overflow-hidden">
        <div className="grain relative flex h-9 items-center bg-petal-deep text-[0.8125rem] font-medium text-paper sm:h-10">
          {link ? (
            internal ? (
              <Link to={link} className={linkCls} tabIndex={collapsed ? -1 : undefined}>
                {content}
              </Link>
            ) : (
              <a href={link} className={linkCls} tabIndex={collapsed ? -1 : undefined} {...(link.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}>
                {content}
              </a>
            )
          ) : (
            <div className="min-w-0 flex-1">{content}</div>
          )}
          <button
            type="button"
            onClick={dismiss}
            tabIndex={collapsed ? -1 : undefined}
            aria-label="Đóng thông báo"
            className="mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper"
          >
            <MaterialIcon name="close" className="text-lg" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default AnnouncementBar

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from './MaterialIcon'
import { PrimaryCTA, SecondaryCTA } from '../public'
import { overlayFade, sheetEnter } from '../../lib/motion'
import { useScrollLock } from '../../hooks/useScrollLock'
import { getPublicBaseUrl } from '../../constants/app'
import { copyText } from '../../utils/copyText'
import { buildFacebookMessengerUrl } from '../../utils/facebook'
import { buildZaloChatUrlTo, getZaloShopPhone } from '../../utils/zalo'
import { buildOrderMessage, buildOrderMessageShort } from '../../features/shop/shopUtils'

const CHANNELS = [
  { id: 'messenger', label: 'Messenger', icon: 'chat_bubble' },
  { id: 'zalo', label: 'Zalo', icon: 'forum' },
]

function isMobileClient() {
  return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
}

/**
 * Đặt hoa qua Messenger / Zalo. App chat trên iPhone thường bỏ ?text= → luôn hiện tin sẵn, copy vào clipboard,
 * rồi mở chat để khách dán. Tin gồm sản phẩm, màu, số lượng và link trang sản phẩm.
 */
function MessengerOrderSheet({
  open,
  product,
  selectedColor = null,
  quantity = 1,
  withCard = false,
  channel: initialChannel = 'messenger',
  onClose,
}) {
  useScrollLock(open)
  const [channel, setChannel] = useState(initialChannel)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  const url = product?.id ? `${getPublicBaseUrl()}/shop/product/${product.id}` : ''
  const message = useMemo(
    () => (product ? buildOrderMessage({ product, color: selectedColor, quantity, url, withCard }) : ''),
    [product, selectedColor, quantity, url, withCard],
  )
  const shortMessage = useMemo(
    () => (product ? buildOrderMessageShort({ product, color: selectedColor, quantity, url, withCard }) : ''),
    [product, selectedColor, quantity, url, withCard],
  )

  useEffect(() => {
    if (open) setChannel(initialChannel)
  }, [open, initialChannel])

  useEffect(() => {
    if (!open || !message) return undefined
    let cancelled = false
    ;(async () => {
      const ok = await copyText(message)
      if (cancelled) return
      setCopied(ok)
      setCopyFailed(!ok)
    })()
    return () => {
      cancelled = true
    }
  }, [open, message])

  async function handleCopyAgain() {
    const ok = await copyText(message)
    setCopied(ok)
    setCopyFailed(!ok)
  }

  function handleOpenChat() {
    // Copy lại ngay trước khi mở (iOS đôi khi làm hết hạn clipboard)
    void copyText(message)
    const target =
      channel === 'zalo'
        ? buildZaloChatUrlTo(getZaloShopPhone(), shortMessage)
        : buildFacebookMessengerUrl(shortMessage) || 'https://m.me/'
    if (isMobileClient()) window.location.href = target
    else window.open(target, '_blank', 'noopener,noreferrer')
  }

  if (typeof document === 'undefined') return null
  const channelLabel = channel === 'zalo' ? 'Zalo' : 'Messenger'

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[95] flex items-end justify-center md:items-center md:p-4"
          {...overlayFade}
        >
          <button
            type="button"
            className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
            aria-label="Đóng"
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="messenger-order-title"
            {...sheetEnter}
            className="public-ui relative z-10 flex max-h-[min(90dvh,680px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl shadow-2xl md:rounded-3xl"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
              <div className="min-w-0">
                <p
                  id="messenger-order-title"
                  className="font-editorial text-xl text-ink"
                >
                  Đặt hoa qua {channelLabel}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Tin nhắn đã được soạn sẵn. Nếu app không tự điền, hãy dán vào ô chat.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="-mt-1 -mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-linen"
                aria-label="Đóng"
              >
                <MaterialIcon name="close" className="text-xl" />
              </button>
            </div>

            <div className="shrink-0 px-4 sm:px-5">
              <div role="tablist" aria-label="Kênh đặt hoa" className="grid grid-cols-2 gap-1 rounded-full bg-linen p-1">
                {CHANNELS.map((item) => {
                  const selected = channel === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setChannel(item.id)}
                      className={[
                        'relative flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors',
                        selected ? 'text-paper' : 'text-ink-muted hover:text-ink',
                      ].join(' ')}
                    >
                      {selected ? (
                        <motion.span
                          layoutId="order-channel-pill"
                          className="absolute inset-0 rounded-full bg-ink"
                          transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                        />
                      ) : null}
                      <MaterialIcon name={item.icon} className="relative text-[18px]" />
                      <span className="relative">{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div
              data-scroll-lock-scrollable
              className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5"
            >
              <div className="rounded-2xl border border-hairline bg-linen/70 px-3.5 py-3">
                <pre className="font-sans text-sm leading-relaxed break-words whitespace-pre-wrap text-ink">
                  {message}
                </pre>
              </div>

              {copied ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-success" role="status">
                  <MaterialIcon name="check_circle" className="text-base" />
                  Đã sao chép tin nhắn
                </p>
              ) : null}
              {copyFailed ? (
                <p className="text-xs text-error" role="status">
                  Không sao chép được tự động. Bấm “Sao chép lại” rồi dán vào {channelLabel}.
                </p>
              ) : null}

              <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-ink-muted">
                <li>Bấm “Mở {channelLabel}” bên dưới</li>
                <li>Trong ô chat: giữ ngón tay rồi chọn Dán (nếu chưa thấy tin nhắn)</li>
                <li>Gửi cho shop để chốt màu, lời thiệp và giờ giao</li>
              </ol>
            </div>

            <div className="flex shrink-0 flex-col gap-2 border-t border-hairline px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
              <PrimaryCTA block magnetic={false} icon={channel === 'zalo' ? 'forum' : 'chat_bubble'} onClick={handleOpenChat}>
                Mở {channelLabel}
              </PrimaryCTA>
              <SecondaryCTA block magnetic={false} size="sm" onClick={handleCopyAgain}>
                Sao chép lại tin nhắn
              </SecondaryCTA>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

export default MessengerOrderSheet

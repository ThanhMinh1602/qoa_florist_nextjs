import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import BrandLogo, { logoSrc } from '../../../components/common/BrandLogo'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { PrimaryCTA, SecondaryCTA } from '../../../components/public'
import { getEffectById } from '../../../constants/effects'
import { resolveCardTheme } from '../../../constants/occasions'
import { useCard } from '../../../hooks/swr'
import TopicGreetingScreen from '../TopicGreetingScreen'

/** Nền tối ấm chung cho tải / lỗi — cùng tông với màn thiệp để không loé trắng. */
function StatusScreen({ children, live = false }) {
  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center bg-[#160d09] px-6 pt-[env(safe-area-inset-top)] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-[#faf7f2]"
      aria-live={live ? 'polite' : undefined}
      aria-busy={live || undefined}
    >
      {children}
    </main>
  )
}

function StatusActions({ onRetry }) {
  return (
    <div className="mt-8 flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
      <PrimaryCTA tone="paper" icon="refresh" onClick={onRetry} magnetic={false}>
        Thử lại
      </PrimaryCTA>
      <SecondaryCTA tone="paper" to="/" magnetic={false}>
        Về trang chủ
      </SecondaryCTA>
    </div>
  )
}

/**
 * Góc trên trái: "Tạo bởi QOA Florist" → trang chủ (+ nút chia sẻ cho thiệp không qua stage).
 * Đặt trên cùng vì đáy màn hình là chỗ của thẻ lời chúc / gợi ý chạm; vùng bấm 44px, phần nhìn thấy nhỏ.
 */
function BrandCorner({ showShare, title }) {
  const [note, setNote] = useState('')

  async function handleShare() {
    const url = window.location.href
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setNote('Đã sao chép liên kết thiệp')
    } catch (error) {
      // Người xem tự huỷ bảng chia sẻ → im lặng; lỗi thật (clipboard bị chặn) → chỉ cách tự sao chép.
      if (error?.name !== 'AbortError') setNote('Hãy sao chép địa chỉ trên thanh trình duyệt')
    }
    window.setTimeout(() => setNote(''), 2600)
  }

  return (
    <div className="pointer-events-none fixed left-[max(0.5rem,env(safe-area-inset-left))] top-[max(0.5rem,env(safe-area-inset-top))] z-50 flex items-center gap-1">
      <Link
        to="/"
        className="pointer-events-auto flex min-h-11 items-center rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#f3e2e5]"
      >
        <span className="flex items-center gap-1.5 rounded-full bg-black/35 py-1 pl-1 pr-2.5 text-[11px] font-medium text-white/75 backdrop-blur-md transition-colors hover:text-white">
          <img src={logoSrc} alt="" className="h-5 w-5 rounded-full object-cover" />
          Tạo bởi QOA Florist
        </span>
      </Link>
      {showShare ? (
        <button
          type="button"
          onClick={handleShare}
          aria-label="Chia sẻ thiệp"
          className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#f3e2e5]"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-black/35 text-white/80 backdrop-blur-md">
            <MaterialIcon name="ios_share" className="text-[1rem]" />
          </span>
        </button>
      ) : null}
      {note ? (
        <span role="status" className="rounded-full bg-black/55 px-3 py-1 text-[11px] text-white/90 backdrop-blur-md">
          {note}
        </span>
      ) : null}
    </div>
  )
}

function GreetingPage() {
  const { uuid } = useParams()
  const { card, isLoading, isValidating, notFound, error, mutate } = useCard(uuid)

  if (isLoading) {
    return (
      <StatusScreen live>
        <BrandLogo size="lg" className="motion-safe:animate-pulse" />
        <p className="mt-8 text-sm text-[#faf7f2]/70">Đang mở thiệp…</p>
      </StatusScreen>
    )
  }

  if (!card) {
    // Lỗi mạng / 5xx khác 404: nói rõ là do kết nối, vẫn cho thử lại cả hai trường hợp.
    const offline = Boolean(error) && !notFound
    return (
      <StatusScreen>
        <BrandLogo size="md" />
        <h1 className="mt-6 font-editorial text-title-ed text-[#faf7f2]">
          {offline ? 'Không tải được thiệp' : 'Không tìm thấy thiệp'}
        </h1>
        <p className="mt-3 max-w-sm text-sm leading-6 text-[#faf7f2]/70">
          {offline
            ? 'Kết nối mạng đang chập chờn. Kiểm tra mạng rồi bấm thử lại.'
            : 'Mã QR này không tồn tại hoặc đã bị xoá. Nếu bạn vừa nhận hoa, hãy nhắn QOA Florist để được hỗ trợ.'}
        </p>
        <StatusActions onRetry={() => mutate()} />
        {isValidating ? <p className="mt-4 text-xs text-[#faf7f2]/60" role="status">Đang thử lại…</p> : null}
      </StatusScreen>
    )
  }

  const { effectId } = resolveCardTheme(card)

  return (
    <>
      <TopicGreetingScreen
        topicId={card.topicId}
        effectId={card.effectId}
        headline={card.headline}
        senderName={card.senderName}
        recipientName={card.recipientName}
        message={card.message}
        keywords={card.keywords}
        messages={card.messages}
        music={card.music}
      />
      {/* Thiệp 3D (stage) đã có nút chia sẻ trong thẻ lời chúc; ngân hà / chữ hạt thì chưa. */}
      <BrandCorner
        showShare={getEffectById(effectId)?.renderer !== 'stage'}
        title={`Thiệp gửi ${card.recipientName || 'bạn'}`}
      />
    </>
  )
}

export default GreetingPage

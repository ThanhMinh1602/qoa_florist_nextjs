import { useLandingSettings } from '../../hooks/swr'
import { buildFacebookMessengerUrl, getFacebookPageUrl, openFacebookMessenger } from '../../utils/facebook'
import { getZaloShopPhone } from '../../utils/zalo'

/** 0798334803 → "0798 334 803" (chỉ để hiển thị) */
export function formatPhone(phone = '') {
  const digits = String(phone).replace(/\D/g, '')
  if (digits.length === 10) return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  return phone
}

/**
 * Kênh liên hệ shop cho mọi trang public (header, footer, CTA). Lấy từ Cài đặt > Footer, thiếu thì dùng env.
 * messengerHref dùng làm href dự phòng; onMessengerClick mở Messenger đúng cách trên mobile (same-tab) + copy tin.
 */
export function useShopContact() {
  const { copy } = useLandingSettings()
  const brand = copy.footerBrand || 'QOA Florist'
  const zaloPhone = (copy.footerZaloPhone || getZaloShopPhone()).replace(/\s/g, '')
  const orderMessage = `Xin chào ${brand}, mình muốn đặt hoa ạ.`

  return {
    brand,
    tagline: copy.footerTagline,
    copyright: copy.footerCopyright,
    email: copy.footerEmail,
    zaloPhone,
    zaloLabel: formatPhone(zaloPhone),
    zaloHref: zaloPhone ? `https://zalo.me/${zaloPhone}` : '',
    messengerHref: buildFacebookMessengerUrl(orderMessage),
    facebookUrl: getFacebookPageUrl(),
    onMessengerClick(event, text = orderMessage) {
      event?.preventDefault?.()
      openFacebookMessenger(text)
    },
  }
}

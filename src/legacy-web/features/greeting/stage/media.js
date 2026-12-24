/**
 * Ảnh/video/lời nhắn thoại của thiệp (card.media). Không import three — dùng được cả trong
 * GreetingStage (bundle admin) lẫn scene.
 */

/** Cloudinary URL → bản thu nhỏ (chèn transformation sau /upload/). URL khác trả nguyên. */
export function mediaUrl(url, { w = 900 } = {}) {
  const s = String(url || '')
  if (!s.includes('res.cloudinary.com') || !s.includes('/upload/')) return s
  return s.replace('/upload/', `/upload/c_limit,w_${w},q_auto,f_auto/`)
}

/** card.media (có thể thiếu / sai dạng) → { photos ≤ 6, video, voice } đã lọc URL rỗng. */
export function normalizeMedia(media) {
  const photos = (Array.isArray(media?.photos) ? media.photos : [])
    .filter((p) => p && typeof p.url === 'string' && p.url)
    .slice(0, 6)
    .map((p) => ({ url: p.url, width: Number(p.width) || 0, height: Number(p.height) || 0 }))
  const video = media?.video?.url ? { url: media.video.url, poster: media.video.poster || '', duration: Number(media.video.duration) || 0 } : null
  const voice = media?.voice?.url ? { url: media.voice.url, duration: Number(media.voice.duration) || 0 } : null
  return { photos, video, voice }
}

export const hasMedia = (m) => Boolean(m && (m.photos.length || m.video || m.voice))

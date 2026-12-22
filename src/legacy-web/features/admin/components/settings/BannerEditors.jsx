import { useEffect, useRef, useState } from 'react'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Badge, Button, IconButton, Segmented } from '../../../../components/ui'
import { cx } from '../../../../components/ui/cx'
import { ImeField } from '../ImeField'
import { MAX_BANNERS, MAX_PROMO_BANNERS, bannerStatus } from '../../../landing/banners'
import { createLocalId, moveInList, reorderList, revokePreviewUrl, toLocalDateTimeInput } from './settingsHelpers'

// ─── State form ────────────────────────────────────────────────────────────────

const toEditorImage = (image) => (image?.url ? { url: image.url, publicId: image.publicId || '', file: null, previewUrl: null } : null)

/** Banner đã lưu / mặc định → state form (chuỗi, không null; lịch dạng datetime-local). */
export function toBannerState(banner = {}) {
  return {
    id: banner.id && !String(banner.id).startsWith('default-') ? banner.id : createLocalId(),
    image: toEditorImage(banner.image),
    mobileImage: toEditorImage(banner.mobileImage),
    eyebrow: banner.eyebrow || '',
    title: banner.title || '',
    subtitle: banner.subtitle || '',
    ctaText: banner.ctaText || '',
    ctaLink: banner.ctaLink || '',
    ctaText2: banner.ctaText2 || '',
    ctaLink2: banner.ctaLink2 || '',
    align: banner.align || 'left',
    theme: banner.theme || 'dark',
    active: banner.active !== false,
    startAt: toLocalDateTimeInput(banner.startAt),
    endAt: toLocalDateTimeInput(banner.endAt),
  }
}

export function toPromoState(promo = {}) {
  return {
    id: promo.id && !String(promo.id).startsWith('default-') ? promo.id : createLocalId(),
    image: toEditorImage(promo.image),
    title: promo.title || '',
    subtitle: promo.subtitle || '',
    ctaText: promo.ctaText || '',
    ctaLink: promo.ctaLink || '',
    active: promo.active !== false,
  }
}

/** Link nút: rỗng, /đường-dẫn, #id hoặc http(s) — khớp kiểm tra phía server. */
export function linkError(link) {
  const value = String(link || '').trim()
  if (!value || value.startsWith('#') || (value.startsWith('/') && !value.startsWith('//')) || /^https?:\/\/\S+$/i.test(value)) return ''
  return 'Dùng đường dẫn bắt đầu bằng / (vd. /shop), #id hoặc https://…'
}

// ─── Mảnh dùng chung ───────────────────────────────────────────────────────────

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:shadow-focus focus-visible:outline-none',
        checked ? 'bg-success' : 'bg-warm-300',
      )}
    >
      <span className={cx('h-5 w-5 rounded-full bg-white shadow-e1 transition-transform duration-200', checked ? 'translate-x-[1.375rem]' : 'translate-x-0.5')} />
    </button>
  )
}

/** Ô ảnh: chọn file (preview blob ngay), đổi, gỡ. Upload thật khi bấm Lưu. */
function ImagePicker({ image, onChange, label, hint, aspect = 'aspect-[16/9]', optional = false }) {
  const inputRef = useRef(null)
  function pick(event) {
    const file = Array.from(event.target.files || []).find((item) => item.type.startsWith('image/'))
    event.target.value = ''
    if (!file) return
    revokePreviewUrl(image)
    const previewUrl = URL.createObjectURL(file)
    onChange({ url: previewUrl, previewUrl, publicId: '', file })
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-on-surface-variant">{label}</span>
      <div className={cx('group relative overflow-hidden rounded-field border border-dashed border-line-strong bg-warm-50', aspect)}>
        {image?.url ? <img src={image.url} alt="" className="h-full w-full object-cover" /> : null}
        <div className={cx('absolute inset-0 flex items-center justify-center gap-2', image?.url ? 'bg-ink/0 opacity-0 transition group-focus-within:bg-ink/35 group-focus-within:opacity-100 group-hover:bg-ink/35 group-hover:opacity-100' : '')}>
          <Button size="sm" variant="secondary" icon={image?.url ? 'swap_horiz' : 'upload'} onClick={() => inputRef.current?.click()}>
            {image?.url ? 'Đổi ảnh' : 'Chọn ảnh'}
          </Button>
          {image?.url && optional ? (
            <Button
              size="sm"
              variant="secondary"
              icon="delete"
              onClick={() => {
                revokePreviewUrl(image)
                onChange(null)
              }}
            >
              Gỡ
            </Button>
          ) : null}
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={pick} />
      </div>
      {hint ? <p className="text-xs text-outline">{hint}</p> : null}
    </div>
  )
}

const STATUS = {
  live: { tone: 'success', label: 'Đang hiện' },
  off: { tone: 'neutral', label: 'Đang tắt' },
  scheduled: { tone: 'info', label: 'Hẹn giờ' },
  expired: { tone: 'warning', label: 'Hết hạn' },
}

/** Hàng danh sách có kéo-thả + lên/xuống + bật/tắt + mở rộng để sửa. */
function ListRow({ item, index, total, dragId, setDragId, onReorder, onMove, onRemove, onToggle, open, onOpen, thumb, title, meta, badge, children }) {
  return (
    <li
      draggable={!open}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', item.id)
        event.dataTransfer.effectAllowed = 'move'
        setDragId(item.id)
      }}
      onDragOver={(event) => {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
      }}
      onDrop={(event) => {
        event.preventDefault()
        onReorder(event.dataTransfer.getData('text/plain') || dragId, item.id)
        setDragId('')
      }}
      onDragEnd={() => setDragId('')}
      className={cx(
        'rounded-panel border bg-surface-container-lowest transition-[border-color,opacity]',
        dragId === item.id ? 'border-primary/50 opacity-60' : open ? 'border-primary/30 shadow-e2' : 'border-line',
      )}
    >
      <div className="flex items-center gap-2.5 p-2 sm:gap-3">
        <span className="hidden cursor-grab items-center text-outline active:cursor-grabbing sm:flex" title="Kéo để sắp xếp" aria-hidden="true">
          <MaterialIcon name="drag_indicator" className="text-xl" />
        </span>
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-item text-left" aria-expanded={open}>
          <span className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-warm-100">
            {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : <MaterialIcon name="image" className="absolute inset-0 m-auto h-fit w-fit text-2xl text-outline" />}
            <span className="absolute top-1 left-1 flex h-5 min-w-5 items-center justify-center rounded-md bg-ink/70 px-1 font-num text-[11px] font-semibold text-paper">{index + 1}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-on-surface">{title}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
              {badge}
              {meta ? <span className="truncate text-xs text-outline">{meta}</span> : null}
            </span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <Switch checked={item.active} onChange={onToggle} label={item.active ? 'Đang bật — bấm để tắt' : 'Đang tắt — bấm để bật'} />
          <IconButton icon="keyboard_arrow_up" label="Đưa lên" size="sm" onClick={() => onMove(item.id, -1)} disabled={index === 0} className="max-sm:hidden" />
          <IconButton icon="keyboard_arrow_down" label="Đưa xuống" size="sm" onClick={() => onMove(item.id, 1)} disabled={index === total - 1} className="max-sm:hidden" />
          <IconButton icon={open ? 'expand_less' : 'edit'} label={open ? 'Thu gọn' : 'Sửa'} size="sm" onClick={onOpen} />
          <IconButton icon="delete" label="Xóa" size="sm" variant="danger" onClick={onRemove} />
        </div>
      </div>
      {open ? (
        <div className="border-t border-line p-3 sm:p-4">
          {children}
          <div className="mt-4 flex gap-2 sm:hidden">
            <Button size="sm" variant="secondary" icon="arrow_upward" onClick={() => onMove(item.id, -1)} disabled={index === 0}>Lên</Button>
            <Button size="sm" variant="secondary" icon="arrow_downward" onClick={() => onMove(item.id, 1)} disabled={index === total - 1}>Xuống</Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

function useListOps(setList, onRemoveItem) {
  const [dragId, setDragId] = useState('')
  return {
    dragId,
    setDragId,
    update: (id, patch) => setList((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item))),
    move: (id, direction) => setList((list) => moveInList(list, id, direction)),
    reorder: (fromId, toId) => setList((list) => reorderList(list, fromId, toId)),
    remove: (item) => {
      onRemoveItem?.(item)
      setList((list) => list.filter((entry) => entry.id !== item.id))
    },
  }
}

// ─── Banner slider ─────────────────────────────────────────────────────────────

/**
 * Danh sách banner slider (tối đa 8). `defaultSlides`: slide trang chủ đang tự dựng khi danh sách rỗng — cho phép chép về để sửa.
 * `onFocus(index)`: báo slide đang mở để preview nhảy tới.
 */
export function BannerListEditor({ banners, setBanners, defaultSlides = [], onFocus }) {
  const [openId, setOpenId] = useState('')
  const ops = useListOps(setBanners, (banner) => [banner.image, banner.mobileImage].forEach(revokePreviewUrl))
  const now = new Date()

  useEffect(() => {
    const index = banners.findIndex((banner) => banner.id === openId)
    if (index >= 0) onFocus?.(index)
  }, [openId, banners, onFocus])

  function addBanner() {
    const banner = toBannerState({ ctaText: 'Xem bộ sưu tập', ctaLink: '/shop' })
    setBanners((list) => [...list, banner])
    setOpenId(banner.id)
  }

  return (
    <div className="space-y-3">
      {banners.length === 0 ? (
        <div className="rounded-panel border border-dashed border-line-strong bg-warm-50 px-4 py-6 text-center">
          <MaterialIcon name="view_carousel" className="text-3xl text-outline" />
          <p className="mt-2 text-body font-medium text-on-surface">Chưa có banner riêng</p>
          <p className="mx-auto mt-1 max-w-md text-dense text-warm-600">
            Trang chủ đang tự dựng {defaultSlides.length} slide mặc định từ ảnh hero và ảnh sản phẩm. Chép về để sửa chữ, ảnh, link — hoặc thêm banner mới.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {defaultSlides.length ? (
              <Button variant="secondary" icon="content_copy" onClick={() => setBanners(defaultSlides.map(toBannerState))}>
                Chép {defaultSlides.length} slide mặc định
              </Button>
            ) : null}
            <Button icon="add" onClick={addBanner}>Thêm banner</Button>
          </div>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {banners.map((banner, index) => {
            const status = STATUS[bannerStatus(banner, now)]
            const open = openId === banner.id
            return (
              <ListRow
                key={banner.id}
                item={banner}
                index={index}
                total={banners.length}
                dragId={ops.dragId}
                setDragId={ops.setDragId}
                onReorder={ops.reorder}
                onMove={ops.move}
                onRemove={() => ops.remove(banner)}
                onToggle={(active) => ops.update(banner.id, { active })}
                open={open}
                onOpen={() => setOpenId(open ? '' : banner.id)}
                thumb={banner.image?.url}
                title={banner.title.split('\n')[0] || 'Banner chưa có tiêu đề'}
                badge={<Badge tone={status.tone} dot>{status.label}</Badge>}
                meta={!banner.image ? 'Thiếu ảnh — sẽ không lưu' : banner.image.file ? 'Ảnh mới, chưa lưu' : ''}
              >
                <BannerFields banner={banner} update={(patch) => ops.update(banner.id, patch)} />
              </ListRow>
            )
          })}
        </ul>
      )}
      {banners.length ? (
        <Button variant="secondary" icon="add" onClick={addBanner} disabled={banners.length >= MAX_BANNERS}>
          {banners.length >= MAX_BANNERS ? `Tối đa ${MAX_BANNERS} banner` : 'Thêm banner'}
        </Button>
      ) : null}
    </div>
  )
}

function BannerFields({ banner, update }) {
  const scheduleError = banner.startAt && banner.endAt && banner.endAt <= banner.startAt ? 'Giờ kết thúc phải sau giờ bắt đầu' : ''
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <ImagePicker
          label="Ảnh banner (máy tính)"
          hint="Ảnh ngang, nên ≥ 1920×1080. Chữ nằm góc dưới nên tránh để chủ thể ở đó."
          image={banner.image}
          onChange={(image) => update({ image })}
        />
        <ImagePicker
          label="Ảnh điện thoại"
          hint="Tuỳ chọn, ảnh dọc 4:5."
          aspect="aspect-[4/5]"
          optional
          image={banner.mobileImage}
          onChange={(mobileImage) => update({ mobileImage })}
        />
      </div>
      <ImeField label="Dòng nhỏ trên tiêu đề" value={banner.eyebrow} onChange={(event) => update({ eyebrow: event.target.value })} placeholder="vd. Bộ sưu tập Tết" maxLength={80} />
      <ImeField multiline rows={2} label="Tiêu đề" hint="Xuống dòng = xuống dòng trên banner." value={banner.title} onChange={(event) => update({ title: event.target.value })} maxLength={160} />
      <ImeField multiline rows={2} label="Mô tả ngắn" value={banner.subtitle} onChange={(event) => update({ subtitle: event.target.value })} maxLength={320} />
      <div className="grid gap-3 sm:grid-cols-2">
        <ImeField label="Nút chính" value={banner.ctaText} onChange={(event) => update({ ctaText: event.target.value })} placeholder="Xem bộ sưu tập" maxLength={40} />
        <ImeField label="Link nút chính" value={banner.ctaLink} onChange={(event) => update({ ctaLink: event.target.value })} placeholder="/shop" error={linkError(banner.ctaLink)} />
        <ImeField label="Nút phụ (tuỳ chọn)" value={banner.ctaText2} onChange={(event) => update({ ctaText2: event.target.value })} maxLength={40} />
        <ImeField label="Link nút phụ" value={banner.ctaLink2} onChange={(event) => update({ ctaLink2: event.target.value })} placeholder="/shop/card" error={linkError(banner.ctaLink2)} />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-on-surface-variant">Vị trí chữ</span>
          <Segmented
            label="Vị trí chữ"
            size="sm"
            value={banner.align}
            onChange={(align) => update({ align })}
            options={[
              { value: 'left', label: 'Trái', icon: 'format_align_left' },
              { value: 'center', label: 'Giữa', icon: 'format_align_center' },
              { value: 'right', label: 'Phải', icon: 'format_align_right' },
            ]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-on-surface-variant">Màu chữ</span>
          <Segmented
            label="Màu chữ"
            size="sm"
            value={banner.theme}
            onChange={(theme) => update({ theme })}
            options={[
              { value: 'dark', label: 'Chữ trắng (ảnh tối)' },
              { value: 'light', label: 'Chữ nâu (ảnh sáng)' },
            ]}
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-on-surface-variant">Hiện từ (tuỳ chọn)</span>
          <input type="datetime-local" value={banner.startAt} onChange={(event) => update({ startAt: event.target.value })} className="h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/12" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-on-surface-variant">Ẩn sau (tuỳ chọn)</span>
          <input type="datetime-local" value={banner.endAt} onChange={(event) => update({ endAt: event.target.value })} aria-invalid={scheduleError ? true : undefined} className="h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/12 aria-[invalid=true]:border-danger" />
          {scheduleError ? <span className="text-[13px] text-danger">{scheduleError}</span> : <span className="text-xs text-outline">Để trống = hiện mãi.</span>}
        </label>
      </div>
    </div>
  )
}

// ─── Banner khuyến mãi ─────────────────────────────────────────────────────────

export function PromoListEditor({ promos, setPromos }) {
  const [openId, setOpenId] = useState('')
  const ops = useListOps(setPromos, (promo) => revokePreviewUrl(promo.image))

  function addPromo() {
    const promo = toPromoState({ ctaText: 'Xem ngay', ctaLink: '/shop' })
    setPromos((list) => [...list, promo])
    setOpenId(promo.id)
  }

  return (
    <div className="space-y-3">
      {promos.length === 0 ? (
        <p className="rounded-panel border border-dashed border-line-strong bg-warm-50 px-4 py-4 text-dense text-warm-600">
          Chưa có banner khuyến mãi — trang chủ hiện 2 ô gợi ý mặc định (“Quà nhỏ dưới 100k”, “Bó theo ý bạn”).
        </p>
      ) : (
        <ul className="space-y-2.5">
          {promos.map((promo, index) => {
            const open = openId === promo.id
            return (
              <ListRow
                key={promo.id}
                item={promo}
                index={index}
                total={promos.length}
                dragId={ops.dragId}
                setDragId={ops.setDragId}
                onReorder={ops.reorder}
                onMove={ops.move}
                onRemove={() => ops.remove(promo)}
                onToggle={(active) => ops.update(promo.id, { active })}
                open={open}
                onOpen={() => setOpenId(open ? '' : promo.id)}
                thumb={promo.image?.url}
                title={promo.title || 'Banner chưa có tiêu đề'}
                badge={<Badge tone={promo.active ? 'success' : 'neutral'} dot>{promo.active ? 'Đang hiện' : 'Đang tắt'}</Badge>}
                meta={!promo.image ? 'Thiếu ảnh — sẽ không lưu' : ''}
              >
                <div className="grid gap-4">
                  <ImagePicker label="Ảnh" hint="Ảnh ngang 3:2. Chữ nằm bên trái." aspect="aspect-[3/2]" image={promo.image} onChange={(image) => ops.update(promo.id, { image })} />
                  <ImeField label="Tiêu đề" value={promo.title} onChange={(event) => ops.update(promo.id, { title: event.target.value })} maxLength={120} />
                  <ImeField multiline rows={2} label="Mô tả" value={promo.subtitle} onChange={(event) => ops.update(promo.id, { subtitle: event.target.value })} maxLength={240} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ImeField label="Chữ nút" value={promo.ctaText} onChange={(event) => ops.update(promo.id, { ctaText: event.target.value })} maxLength={40} />
                    <ImeField label="Link" value={promo.ctaLink} onChange={(event) => ops.update(promo.id, { ctaLink: event.target.value })} placeholder="/shop?sort=popular" error={linkError(promo.ctaLink)} />
                  </div>
                </div>
              </ListRow>
            )
          })}
        </ul>
      )}
      <Button variant="secondary" icon="add" onClick={addPromo} disabled={promos.length >= MAX_PROMO_BANNERS}>
        {promos.length >= MAX_PROMO_BANNERS ? `Tối đa ${MAX_PROMO_BANNERS} banner` : 'Thêm banner khuyến mãi'}
      </Button>
    </div>
  )
}

// ─── Thanh thông báo ───────────────────────────────────────────────────────────

export function AnnouncementEditor({ announcement, setAnnouncement }) {
  const update = (patch) => setAnnouncement((value) => ({ ...value, ...patch }))
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3 rounded-field bg-warm-50 px-3 py-2.5">
        <span className="text-body text-on-surface">{announcement.active ? 'Đang hiện trên đầu trang chủ' : 'Đang tắt'}</span>
        <Switch checked={announcement.active} onChange={(active) => update({ active })} label="Bật thanh thông báo" />
      </div>
      <ImeField
        label="Nội dung"
        hint="Câu dài hơn ~56 ký tự sẽ tự chạy chữ. Khách đóng thì lần sau chỉ hiện lại khi bạn đổi nội dung."
        value={announcement.text}
        onChange={(event) => update({ text: event.target.value })}
        placeholder="vd. Nhận đặt hoa Tết từ hôm nay"
        maxLength={200}
        error={announcement.active && !announcement.text.trim() ? 'Nhập nội dung để bật thanh thông báo' : ''}
      />
      <ImeField label="Link khi bấm (tuỳ chọn)" value={announcement.link} onChange={(event) => update({ link: event.target.value })} placeholder="/shop" error={linkError(announcement.link)} />
    </div>
  )
}

// ─── Khung xem trước theo cỡ thật ─────────────────────────────────────────────

/** Dựng nội dung ở đúng cỡ màn (vd. 1280×720) rồi thu nhỏ vừa khung — container query/khoảng cách giống trang thật. */
export function ScaledFrame({ width, height, maxWidth, className, style, children }) {
  const outerRef = useRef(null)
  const [scale, setScale] = useState(0.4)
  useEffect(() => {
    const el = outerRef.current
    if (!el) return undefined
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [width])
  return (
    <div ref={outerRef} className={cx('mx-auto w-full', className)} style={{ maxWidth }}>
      <div className="relative overflow-hidden" style={{ height: height * scale }}>
        <div className="public-ui absolute top-0 left-0 origin-top-left" style={{ width, height, transform: `scale(${scale})`, ...style }}>
          {children}
        </div>
      </div>
    </div>
  )
}

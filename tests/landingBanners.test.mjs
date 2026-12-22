import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_BANNERS,
  MAX_PROMO_BANNERS,
  bannerPublicIds,
  mergeBannerSettings,
  normalizeAnnouncement,
  normalizeBanners,
  normalizePromoBanners,
  safeLink,
} from '../src/legacy-api/utils/landingBanners.js'
import {
  bannerStatus,
  buildDefaultBanners,
  buildDefaultPromos,
  isBannerLive,
  linkKind,
  resolveHeroBanners,
  resolvePromoBanners,
} from '../src/legacy-web/features/landing/banners.js'

const img = (n) => ({ url: `https://res.cloudinary.com/x/image/upload/v1/a${n}.jpg`, publicId: `p${n}` })

test('safeLink: chỉ nhận /đường-dẫn, #id, http(s)', () => {
  assert.equal(safeLink('/shop?sort=popular'), '/shop?sort=popular')
  assert.equal(safeLink('#cach-dat'), '#cach-dat')
  assert.equal(safeLink('https://m.me/qoa'), 'https://m.me/qoa')
  assert.equal(safeLink('javascript:alert(1)'), '')
  assert.equal(safeLink('//evil.com'), '')
  assert.equal(safeLink('data:text/html,x'), '')
  assert.equal(safeLink(42), '')
})

test('normalizeBanners: bỏ banner thiếu ảnh, chuẩn hoá enum, cắt tối đa 8', () => {
  const list = normalizeBanners([
    { id: 'a', image: img(1), title: '  Xin chào  ', align: 'weird', theme: 'neon', ctaLink: 'javascript:x' },
    { id: 'b', image: { url: 'not-a-url' } },
    { id: 'c' },
    { id: 'a', image: img(2), active: false, mobileImage: img(3) },
  ])
  assert.equal(list.length, 2)
  assert.equal(list[0].title, 'Xin chào')
  assert.equal(list[0].align, 'left')
  assert.equal(list[0].theme, 'dark')
  assert.equal(list[0].ctaLink, '')
  assert.equal(list[0].active, true)
  assert.equal(list[0].mobileImage, null)
  assert.notEqual(list[1].id, 'a', 'id trùng được cấp id mới')
  assert.equal(list[1].active, false)
  assert.deepEqual(list[1].mobileImage, img(3))

  const many = normalizeBanners(Array.from({ length: 12 }, (_, i) => ({ image: img(i) })))
  assert.equal(many.length, MAX_BANNERS)
  assert.ok(many.every((banner) => banner.id))
  assert.equal(normalizeBanners('x').length, 0)
})

test('normalizeBanners: lịch hiển thị — ngày lỗi bỏ, endAt trước startAt bỏ endAt', () => {
  const [a, b] = normalizeBanners([
    { image: img(1), startAt: '2026-12-01T00:00:00Z', endAt: '2026-11-01T00:00:00Z' },
    { image: img(2), startAt: 'hôm qua', endAt: '2027-01-01T00:00:00Z' },
  ])
  assert.equal(a.startAt.toISOString(), '2026-12-01T00:00:00.000Z')
  assert.equal(a.endAt, null)
  assert.equal(b.startAt, null)
  assert.equal(b.endAt.toISOString(), '2027-01-01T00:00:00.000Z')
})

test('normalizePromoBanners: tối đa 4, thiếu ảnh bỏ', () => {
  const list = normalizePromoBanners([...Array.from({ length: 6 }, (_, i) => ({ image: img(i), title: `T${i}` })), { title: 'no image' }])
  assert.equal(list.length, MAX_PROMO_BANNERS)
  assert.equal(list[0].title, 'T0')
})

test('normalizeAnnouncement: không có chữ thì không bật', () => {
  assert.deepEqual(normalizeAnnouncement({ text: '  ', active: true }), { text: '', link: '', active: false })
  assert.deepEqual(normalizeAnnouncement({ text: 'Freeship', link: '/shop', active: true }), {
    text: 'Freeship',
    link: '/shop',
    active: true,
  })
  assert.equal(normalizeAnnouncement(undefined).active, false)
})

test('mergeBannerSettings: chỉ thay trường có mặt trong body', () => {
  const existing = {
    banners: [{ id: 'keep', image: img(1) }],
    promoBanners: [{ id: 'promo', image: img(2) }],
    announcement: { text: 'Cũ', link: '', active: true },
  }
  const untouched = mergeBannerSettings({ heroTitle: 'x' }, existing)
  assert.equal(untouched.banners, existing.banners)
  assert.equal(untouched.promoBanners, existing.promoBanners)
  assert.deepEqual(untouched.announcement, { text: 'Cũ', link: '', active: true })

  const changed = mergeBannerSettings({ banners: [], announcement: { text: 'Mới', active: false } }, existing)
  assert.deepEqual(changed.banners, [])
  assert.equal(changed.promoBanners, existing.promoBanners)
  assert.deepEqual(changed.announcement, { text: 'Mới', link: '', active: false })
})

test('bannerPublicIds: ảnh banner/mobile/promo bị gỡ mới ra khỏi tập id', () => {
  const before = bannerPublicIds([{ image: img(1), mobileImage: img(2) }], [{ image: img(3) }])
  assert.deepEqual(before, ['p1', 'p2', 'p3'])
  const after = new Set(bannerPublicIds([{ image: img(1), mobileImage: null }], [{ image: img(3) }]))
  assert.deepEqual(before.filter((id) => !after.has(id)), ['p2'])
  // ảnh mặc định (publicId rỗng) không bao giờ bị xóa
  assert.deepEqual(bannerPublicIds([{ image: { url: 'https://a/b.jpg', publicId: '' } }]), [])
})

test('isBannerLive: tắt / chưa tới giờ / hết hạn', () => {
  const now = new Date('2026-12-23T10:00:00Z')
  assert.equal(isBannerLive({ image: img(1) }, now), true)
  assert.equal(isBannerLive({ image: img(1), active: false }, now), false)
  assert.equal(isBannerLive({ image: img(1), startAt: '2026-12-24T00:00:00Z' }, now), false)
  assert.equal(isBannerLive({ image: img(1), endAt: '2026-12-23T10:00:00Z' }, now), false)
  assert.equal(isBannerLive({ image: img(1), startAt: '2026-12-01', endAt: '2027-01-01' }, now), true)
  assert.equal(isBannerLive({ image: { url: '' } }, now), false)
})

test('buildDefaultBanners: 3 slide từ ảnh hero + ảnh sản phẩm, không trùng ảnh, publicId rỗng', () => {
  const slides = buildDefaultBanners({
    heroImages: [img(1)],
    products: [{ mainImage: img(1).url }, { mainImage: img(2).url }, { mainImage: '' }, { mainImage: img(3).url }],
  })
  assert.equal(slides.length, 3)
  assert.deepEqual(
    slides.map((slide) => slide.image.url),
    [img(1).url, img(2).url, img(3).url],
  )
  assert.ok(slides.every((slide) => slide.image.publicId === '' && slide.title && slide.ctaLink))
  assert.equal(slides[0].title, 'Hoa handmade\ncho mọi dịp')
  assert.equal(buildDefaultBanners({}).length, 0)
  assert.equal(buildDefaultBanners({ heroImages: [img(1)] }).length, 1)
})

test('buildDefaultBanners: tiêu đề hero chủ shop đã đổi được giữ cho slide đầu', () => {
  const [first] = buildDefaultBanners({ heroImages: [img(1)], copy: { heroTitle: 'Hoa Tết', heroSubtitle: 'Sub' } })
  assert.equal(first.title, 'Hoa Tết')
  assert.equal(first.subtitle, 'Sub')
})

test('resolveHeroBanners: có banner đang hiển thị thì dùng, không thì mặc định', () => {
  const now = new Date('2026-12-23T10:00:00Z')
  const banners = [
    { id: 'off', image: img(1), active: false },
    { id: 'on', image: img(2) },
  ]
  assert.deepEqual(resolveHeroBanners({ banners, heroImages: [img(5)], now }).map((b) => b.id), ['on'])
  assert.equal(resolveHeroBanners({ banners: [banners[0]], heroImages: [img(5)], now })[0].id, 'default-handmade')
})

test('resolvePromoBanners + defaults', () => {
  const products = Array.from({ length: 7 }, (_, i) => ({ mainImage: img(i).url, price: i === 5 || i === 1 ? 79000 : 209000 }))
  const defaults = buildDefaultPromos({ products })
  assert.equal(defaults.length, 2)
  assert.equal(defaults[0].image.url, img(5).url, 'ô dưới 100k dùng ảnh mẫu dưới 100k, không lặp 3 ảnh hero')
  assert.equal(defaults[1].image.url, img(3).url)
  assert.equal(buildDefaultPromos({ products: products.map((p) => ({ ...p, price: 300000 })) })[0].id, 'default-custom')
  assert.equal(resolvePromoBanners({ promoBanners: [{ id: 'x', image: img(9) }], products })[0].id, 'x')
  assert.equal(resolvePromoBanners({ promoBanners: [{ id: 'x', image: img(9), active: false }], products })[0].id, 'default-under-100')
})

test('linkKind', () => {
  assert.equal(linkKind('/shop'), 'route')
  assert.equal(linkKind('#cach-dat'), 'hash')
  assert.equal(linkKind('https://zalo.me/1'), 'external')
  assert.equal(linkKind('//x'), 'none')
  assert.equal(linkKind(''), 'none')
})

test('bannerStatus cho admin', () => {
  const now = new Date('2026-12-23T10:00:00Z')
  assert.equal(bannerStatus({ active: false }, now), 'off')
  assert.equal(bannerStatus({ startAt: '2026-12-24' }, now), 'scheduled')
  assert.equal(bannerStatus({ endAt: '2026-12-01' }, now), 'expired')
  assert.equal(bannerStatus({}, now), 'live')
})

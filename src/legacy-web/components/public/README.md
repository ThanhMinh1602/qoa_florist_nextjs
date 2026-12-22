# components/public — "Atelier hoa" (trang public)

Dùng cho trang chủ, shop, trang sản phẩm, thiệp (preview gallery, greeting), 404. Admin dùng `components/ui` (không trộn).

Hướng: giấy ngà, mực nâu, **một** accent `petal` (hồng đất), ảnh lớn, tiêu đề serif **Fraunces** (`font-editorial`),
chữ thân **Be Vietnam Pro**, nhiều khoảng trắng, gạch mảnh `hairline`. Chuyển động chậm, êm, chỉ transform/opacity.

```jsx
import {
  Container, Section, Eyebrow, DisplayHeading, PrimaryCTA, SecondaryCTA,
  Reveal, RevealGroup, RevealItem, Parallax, ParallaxImage, Marquee,
  OccasionChip, OccasionSwatch, ProductCard, useShopContact,
} from '../../../components/public'
```

## Gốc trang

- Bọc trang bằng class **`public-ui`** (font thân, màu mực, nền giấy có hạt, focus ring màu petal).
  ShopLayout nên đổi `bg-background` + `mesh-wash` → `public-ui`.
- Header cố định: nội dung trang đặt `pt-(--site-header-h)` (56px mobile, 72px từ lg). Thêm `env(safe-area-inset-top)` nếu trang không có hero:
  `pt-[calc(var(--site-header-h)+env(safe-area-inset-top))]`.
- `SiteHeader` (`components/common/SiteHeader`) — props cũ vẫn chạy: `variant` ('hero' | 'page', giờ như nhau: trong suốt ở đỉnh, kính mờ khi cuộn),
  `activeId` ('collection' | 'qr' | 'occasions' | 'contact'; id cũ 'products' / 'custom-card' tự map), `scrollSections` (bỏ qua).
- Header có nút tim "Đã thích" (useWishlist) và tự mount `<WishlistDrawer />` một lần cho mọi trang public — layout không mount thêm.
- `SiteFooter` có `id="lien-he"` (link "Liên hệ" ở header cuộn tới đây trên mọi trang).

## Token (globals.css, khối "Public Atelier hoa")

| Việc | Class |
| --- | --- |
| Nền | `bg-paper` (#faf7f2) · `bg-linen` (#f2eadf, dải phụ) · `bg-linen-deep` · `bg-ink` (#2c1a12, dải tối) |
| Chữ | `text-ink` · `text-ink-muted` (AA trên paper/linen) · trên nền ink: `text-paper`, `text-paper/70` |
| Accent (dùng ít) | `text-petal` / `bg-petal` (#94485a) · `bg-petal-deep` (hover nút) · `bg-petal-soft` |
| Gạch mảnh | `border-hairline`, `divide-hairline`, `bg-hairline` |
| Tiêu đề | `font-editorial` + `text-hero` · `text-headline` · `text-title-ed` (fluid, line-height đủ cho dấu) |
| Đoạn dẫn | `text-lede` (16→19px, lh 1.65) |
| Hạt giấy | `grain` (ghép với `bg-linen`/`bg-ink`; `public-ui` đã có sẵn) |
| Lề | `px-(--public-gutter)` (20/32/48px) · rail cuộn ngang thẳng mép Container: `rail-gutter` |
| Easing | `ease-atelier` (CSS) · `atelierEase` (framer) |
| Số/giá | `font-num` (Inter tabular) |

Bán kính: ảnh sản phẩm/thẻ `rounded-md`, nút/chip `rounded-full`, khung ảnh hero vòm `rounded-t-full`. Không bóng đổ lớn — dùng gạch mảnh.

## Component

### Bố cục
- `Container as size="default|narrow|wide"` — max 84rem / 48rem / 96rem + lề `--public-gutter`.
- `Section id tone="paper|linen|ink" spacing="sm|md|lg"` — nhịp dọc chuẩn, `scroll-mt` bằng chiều cao header.
- `Eyebrow index tone="ink|paper"` — `<Eyebrow index="02">Bán chạy</Eyebrow>`: số serif petal + gạch mảnh + nhãn chữ thường. Không viết HOA.

### Chữ
- `DisplayHeading as="h1|h2|h3" size="hero|headline|title|none" text tone="ink|paper" reveal onMount delay`
  - `text`: chuỗi (xuống dòng bằng `\n`) hoặc mảng dòng → mỗi dòng trồi lên sau mặt nạ khi cuộn tới (`onMount` → chạy ngay, dùng cho h1 đầu trang).
  - Không có `text` → render `children` tĩnh.

### Nút
- `PrimaryCTA` / `SecondaryCTA` — `to` (react-router Link) | `href` (+`external`) | `onClick` (button);
  `size="sm|md|lg"` (44/48/56px), `tone="ink|paper"` (paper khi trên nền ink), `icon` (Material Symbols), `iconPosition="start|end"`,
  `block` (full width), `magnetic` (mặc định bật; tự tắt trên cảm ứng + reduced-motion).
- `useMagnetic(strength)` — hook gắn hiệu ứng hút vào `motion.*` của riêng bạn: `const m = useMagnetic(); <motion.div style={m.style} onPointerMove={m.onPointerMove} onPointerLeave={m.onPointerLeave}>`.

### Chuyển động
- `Reveal as delay y` — fade + trồi khi vào màn hình (một lần).
- `RevealGroup as stagger delay` + `RevealItem as y` — danh sách hiện lần lượt.
- `Parallax strength className layerClassName` — lớp con trượt ±strength px theo cuộn. `ParallaxImage src srcSet sizes alt strength className imgClassName loading fetchPriority overlay`.
- `Marquee speed reverse pauseOnHover label` — dải chạy vô hạn bằng CSS; nội dung **trang trí** (bản lặp `inert`).
- Đừng thêm fade-up cho từng thẻ trong lưới dài; một nhịp reveal cho tiêu đề section là đủ. Reduced-motion: framer tự bỏ transform (MotionConfig "user").

### Shop / thiệp
- `ProductCard` — re-export thẻ của shop (`features/shop/components/ProductCard`: tim yêu thích, nhãn hết hàng, `shared`, `priority`). Một bản duy nhất cho shop + trang chủ.
- `OccasionChip occasion(id|object) to | onClick active tone` — chip 44px có chấm màu dịp (`thumb`). `to` → Link (`aria-current`), không `to` → button (`aria-pressed`).
- `OccasionSwatch occasion size` — chấm màu dịp đơn lẻ.
- `useShopContact()` → `{ brand, tagline, copyright, email, zaloPhone, zaloLabel, zaloHref, messengerHref, facebookUrl, onMessengerClick(event, text?) }`
  (từ Cài đặt > Footer). Link Messenger: `<PrimaryCTA href={c.messengerHref} onClick={c.onMessengerClick}>`.

### Khác
- `NotFoundView linkAs linkProp` — import trực tiếp `components/public/NotFoundView` (không qua index; dùng được ở server component).

## Link theo dịp

Trang chủ trỏ tới `/shop?occasion=<id>` (lọc hoa theo dịp — shop B) và `/shop/card?occasion=<id>` (chọn sẵn dịp ở gallery thiệp — C).
Id dịp: `constants/occasions.js` (`sinh_nhat`, `tinh_yeu`, `tet`…).

## Responsive

Kiểm ở 375 / 390 / 430 (điện thoại), 768 / 834 / 1024 (iPad dọc/ngang), 1280 / 1440+. Vùng chạm ≥ 44px; không có gì chỉ hiện khi hover;
dùng `env(safe-area-inset-*)` ở mép trên/dưới.

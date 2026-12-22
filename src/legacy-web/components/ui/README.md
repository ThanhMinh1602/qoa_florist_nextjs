# components/ui — primitive giao diện QOA Florist

Hướng "Clean + điểm glass nhẹ": nền kem, chữ nâu logo, thẻ/bảng **trắng đặc**; glass chỉ cho chrome
(header, nav, sidebar, bottom nav, popover, modal/sheet, toast). Token nằm trong `src/app/globals.css` (`@theme`).

```jsx
import { Button, Card, CardHeader, Input, MoneyText, StatusBadge, Table, Th, Td, Tr, PageHeader } from '../../components/ui'
```

## Token nhanh

| Việc | Class |
| --- | --- |
| Nền trang / thẻ | `bg-background` / `bg-surface-container-lowest` |
| Chữ chính / phụ / mờ | `text-on-surface` / `text-on-surface-variant` / `text-outline` |
| Viền hairline | `border-line`, `border-line-strong`, `divide-line` |
| Trạng thái | `text-success bg-success-soft`, `warning`, `info`, `danger`, `rose` |
| Bán kính | `rounded-lg` (8) · `rounded-xl` (12, control) · `rounded-2xl` (16, card) · `rounded-full` |
| Bóng | `shadow-card` · `shadow-pop` · `shadow-modal` |
| Glass | `glass-chrome` (thanh/nav) · `glass-popover` (menu, modal, sheet, toast) |
| Số | `tabular-nums` (có sẵn trong Tailwind) |
| Tiêu đề | `font-display` (Be Vietnam Pro) |

> Lưu ý glass: `backdrop-filter` biến phần tử thành containing block cho con `position: fixed`.
> Đừng đặt popup `fixed` bên trong phần tử glass — render qua portal (như `AdminFloatingMenu`, `Modal`) hoặc dùng `absolute`.
> Thanh không có nội dung cuộn bên dưới thì chỉ cần `bg-white/75 border-line` (không blur), xem topbar mobile trong `AdminLayout`.

## Component

- `Button` — `variant="primary|secondary|ghost|danger"`, `size="sm|md|lg"`, `icon`, `iconRight`, `loading`, `block`, `as={Link}`.
- `IconButton` — `icon`, `label` (bắt buộc), `variant`, `size="sm|md"`.
- `Card` (+ `CardHeader title subtitle actions`) — `padding="none|sm|md|lg"`.
- `Input` / `Textarea` / `Select` — `label`, `hint`, `error`, `required`; `Input` có `icon`, `numeric`; `Select` nhận `options=[{value,label}]`.
- `MoneyText value` — `1.250.000₫`, âm `−120.000₫` màu đỏ; `unit={false}`, `signed`, `muteZero`. `formatVnd()` dùng cho chuỗi.
- `Badge tone dot` / `StatusBadge kind="order|shipping|payment" value`.
- `Table dense maxHeight` + `Th numeric` / `Td numeric` / `Tr onClick`. Header dính khi có `maxHeight`; tự cuộn ngang trên mobile.
- `Tabs items value onChange variant="underline|segmented"`.
- `Modal open onClose title description footer size` (mobile tự dock đáy) / `BottomSheet`.
- `PageHeader title subtitle actions breadcrumbs`.
- `StatCard label value hint icon tone`, `EmptyState icon title description action`, `Skeleton className`.
- `Toolbar end sticky` — hàng lọc/tìm kiếm trên bảng.

```jsx
<PageHeader title="Quản lý đơn" subtitle="Tháng 12/2026" actions={<Button icon="add" as={Link} to="/admin/orders/new">Tạo đơn</Button>} />
<Toolbar end={<Button variant="secondary" icon="download">Xuất Excel</Button>}>
  <Input icon="search" aria-label="Tìm đơn" placeholder="Tên, SĐT, mã vận đơn…" className="w-full sm:w-72" />
  <Tabs variant="segmented" items={[{ value: 'all', label: 'Tất cả' }, { value: 'unpaid', label: 'Chưa thu' }]} value={tab} onChange={setTab} />
</Toolbar>
<Table dense maxHeight="calc(100dvh - 14rem)">
  <thead><tr><Th>Khách</Th><Th>Trạng thái</Th><Th numeric>Tổng</Th></tr></thead>
  <tbody>
    {orders.map((o) => (
      <Tr key={o._id} onClick={() => navigate(`/admin/orders/${o._id}`)}>
        <Td>{o.customerName}</Td>
        <Td><StatusBadge kind="shipping" value={o.shippingStatus} /></Td>
        <Td numeric><MoneyText value={o.total} /></Td>
      </Tr>
    ))}
  </tbody>
</Table>
```

## Chuyển một trang cũ sang

1. Thay header tự viết bằng `AdminPageHeader` (admin, có chuông) hoặc `PageHeader`.
2. Khối `glass-card …` → `<Card>`; bỏ `backdrop-blur`, `bg-white/xx` trên nội dung.
3. `btn-primary` / `btn-glass` → `<Button>` / `<Button variant="secondary">`; bỏ `!px !py text-[10px] uppercase tracking-*`.
4. Ô nhập `input-glass` → `<Input label=… />` (nhãn thật, không dùng `label-caps`).
5. Mọi số tiền → `<MoneyText>`; cột số dùng `Th/Td numeric`.
6. Nhãn trạng thái tự map màu → `<StatusBadge kind=… value=… />`.
7. Menu nổi / dialog tự viết → `glass-popover` hoặc `<Modal>` / `<BottomSheet>`.
8. Danh sách rỗng → `<EmptyState>`; đang tải → `<Skeleton>`.
9. Màu cứng (`amber-50`, `emerald-700`, `#xxxxxx`) → token trạng thái; radius chỉ `lg/xl/2xl/full`.
10. Kiểm tra 375px: bảng cuộn ngang, nút ≥ 40px, không có chữ < 12px.

---

# Design system v2 — "Workspace sáng, ấm" (admin)

Bình tĩnh, nhanh, dày mà dễ đọc (kiểu Linear/Notion). Nền trắng ngà ấm, **mực nâu logo** là màu chính,
**một accent đất hồng** (`clay`) dùng rất ít. Màu sắc chủ yếu để nói **trạng thái** và **tiền**.
Xem sống mọi token + component ở **`/admin/ui-kit`** (không có trong menu).

Mọi thứ dưới đây là THÊM — token/component cũ giữ nguyên tên và API.

## Token v2 (`globals.css` → `@theme static`)

| Nhóm | Class / biến | Ghi chú |
| --- | --- | --- |
| Neutral ấm | `warm-50 … warm-900` | 50 `#faf7f2` nền trang · 100 `#f4efe8` sidebar/hover · 200 `#ebe4da` · 300 `#dcd2c5` · 400 `#c2b4a4` · 500 `#9c8b7b` icon/placeholder · **600 `#7a685b` chữ phụ (AA)** · 700 `#5f4e42` · 800 `#4a3020` mực = primary · 900 `#2c1a12` |
| Accent | `clay-50 … clay-900`, `accent`, `accent-soft` | `accent` = clay-600 `#9f4d3e` (5.8:1 trên trắng). Chỉ: focus ring, icon mục đang chọn, vạch chỉ dòng đang chọn, `Button variant="accent"` (≤1/màn) |
| Trạng thái | `success / warning / info / danger / rose` + `-soft` + `-line` | chữ / nền nhạt / viền mảnh |
| Chữ | `font-ui` (Be Vietnam Pro), `font-num` (Inter tabular) | gốc admin đã là `font-ui` 14/22 |
| Cỡ chữ | `text-caption` 12/18 · `text-dense` 13/20 · `text-body` 14/22 · `text-title-sm` 16/24 · `text-title` 18/26 · `text-heading` 22/30 · `text-display` 28/36 | line-height ≥1.4 cho chữ thân — dấu không bị cắt |
| Bán kính | `rounded-item` 6 · `rounded-field` 10 · `rounded-panel` 14 · `rounded-full` | item: hàng menu, chip, kbd · field: nút, ô nhập, popover · panel: thẻ, bảng, sheet, dialog |
| Bóng | `shadow-e1` · `shadow-e2` · `shadow-e3` · `shadow-focus` | e1 nằm trên nền (hairline) · e2 menu/toast · e3 sheet/dialog/palette |
| Khoảng cách | lưới 4pt mặc định Tailwind (`p-1` = 4px) · `w-sidebar` 240 · `w-rail` 56 · `h-topbar` 52 | |
| Chuyển động | `ease-standard` · `ease-emphasized` · `ease-exit` · `duration-(--motion-fast)` (`--motion-instant/fast/base/slow` = 80/140/200/320ms) | về 0 khi `prefers-reduced-motion` |

JS: `lib/motion.js` → `durations`, `easings`, `springs.{snappy,panel,pop,layout}`, `sideSheetSlide`, `mobileSheetSlide`, `paletteEnter`, `toastEnter`, `menuEnter`.
AdminLayout bọc `<MotionConfig reducedMotion="user">` nên framer tự tắt transform khi người dùng giảm chuyển động.

Nguyên tắc: phân lớp bằng **bậc nền** (warm-50 → trắng → warm-100) + **hairline 1px** (`border-line`), không hộp nặng.
Số tiền/số lượng luôn `font-num` (MoneyText đã có). Không viết HOA nhãn.

## Component v2

- `Kbd` — `<Kbd keys={['mod','K']} />` ("mod" → ⌘/Ctrl), `tone="onDark"`. `modKeyLabel()`.
- `Tooltip content shortcut placement="top|bottom|right"` — hover 400ms / focus bàn phím, Esc ẩn, portal; tự bỏ `title` của con.
- `DropdownMenu trigger={(props) => <Button {...props}/>} items align label` — item `{label, icon, onSelect, shortcut, danger, disabled}`, `{type:'checkbox', checked}`, `{type:'separator'}`, `{type:'label'}`. ↑↓ Home End Enter Esc + gõ chữ cái.
- `Chip tone icon onRemove` · `FilterChip selected count icon menu onClick` (aria-pressed).
- `Avatar name src size="xs|sm|md|lg"` — chữ cái đầu + tông ổn định theo tên. `initialsOf()`.
- `Segmented options value onChange size="sm|md" label block` — radiogroup, thumb trượt. Option `{value, label?, icon?, ariaLabel?, count?, disabled?}`. (`Tabs variant="segmented"` đã đồng bộ kiểu.)
- `ToastProvider` (đã mount ở AdminLayout) + `useToast()` → `toast.success|error|info(title, { description, action: { label, onClick }, duration })`, `toast(…)` trả id, `toast.dismiss(id)`. Lỗi giữ 7s, còn lại 4s, rê chuột để giữ.
- `SideSheet open onClose title description size="sm|md|lg" actions footer dismissible initialFocus` — phải 400/560/760px, mobile toàn màn hình; focus trap, Esc, overlay. `useSideSheet({ param: 'sheet' })` → `{ isOpen, value, open(v), close, props }` (param: đồng bộ `?sheet=`; Back đóng sheet).
- `DataTable` — xem công thức dưới. Cột `{ key, header, render(row), numeric|align, width, minWidth, sortable, sortValue(row), hideable, defaultHidden, menuLabel, className }`.
- `CommandPalette` (đã mount ở AdminLayout, ⌘K / Ctrl+K / nút "Tìm…" top bar). Trang mở bằng `useAdminShell().openCommandPalette()`.
- Hỗ trợ: `useFocusTrap(ref, active)`, `normalizeVi / fuzzyScore / rankFuzzy` (tìm không dấu).
- `Button variant="accent"` (mới), `MoneyText` nay dùng `font-num`.

## Khung admin v2

- Sidebar: nhóm phẳng (`ADMIN_NAV_GROUPS` suy từ `ADMIN_SIDEBAR_SECTIONS`), "Hôm nay" đầu tiên, thu gọn thành rail (nút hoặc phím `[`, lưu localStorage), bấm nhãn nhóm để gập.
- Top bar desktop: breadcrumb tự suy từ menu (`findAdminNavTrail`), ô "Tìm… ⌘K", chuông, nút "Tạo đơn". Trang ghi đè breadcrumb: `useAdminBreadcrumbs([...])` (`features/admin/layouts/AdminShellContext.js`).
- Mobile: bottom nav 4 tab (Hôm nay, Đơn hàng, Sản phẩm, Marketing) + nút nổi "Tạo đơn" ở giữa; topbar có nút tìm.
- Chuông desktop đã lên top bar → `AdminPageHeader` mặc định `showNotifications={false}`; đừng đặt thêm `NotificationBell` trong trang.

## Công thức cho trang danh sách mới

```jsx
import { Button, DataTable, FilterChip, Input, MoneyText, SideSheet, StatusBadge, useSideSheet, useToast } from '../../../components/ui'

const columns = [
  { key: 'invoiceCode', header: 'Mã đơn', width: 112, sortable: true, hideable: false, render: (o) => <span className="font-num font-medium">{o.invoiceCode}</span> },
  { key: 'customerName', header: 'Khách', sortable: true },
  { key: 'shippingStatus', header: 'Giao hàng', render: (o) => <StatusBadge kind="shipping" value={o.shippingStatus} /> },
  { key: 'total', header: 'Tổng', numeric: true, sortable: true, render: (o) => <MoneyText value={o.total} /> },
]

function OrdersPage() {
  const sheet = useSideSheet({ param: 'order' })
  const toast = useToast()
  const [selected, setSelected] = useState([])
  return (
    <div className="px-4 py-5 lg:px-6">
      <h1 className="text-heading font-semibold">Đơn hàng</h1>
      <DataTable id="orders" label="Danh sách đơn" columns={columns} rows={orders} loading={isLoading}
        selectable selectedKeys={selected} onSelectionChange={setSelected} stickyFirstColumn
        maxHeight="calc(100dvh - 12rem)" onRowOpen={(o) => sheet.open(o.id)}
        toolbar={<><Input icon="search" aria-label="Tìm đơn" placeholder="Tên, SĐT, mã vận đơn…" className="w-64" />
                   <FilterChip selected={unpaid} onClick={toggleUnpaid}>Chưa thu</FilterChip></>}
        bulkActions={(rows) => <Button size="sm" variant="secondary" icon="print" onClick={() => toast.success(`Đã in ${rows.length} tem`)}>In tem</Button>}
        empty={{ title: 'Không có đơn khớp bộ lọc', description: 'Bỏ bớt bộ lọc để xem thêm.' }} />
      <SideSheet {...sheet.props} title="Chi tiết đơn" size="md">{sheet.value ? <OrderPeek id={sheet.value} /> : null}</SideSheet>
    </div>
  )
}
```

Quy ước: tiêu đề trang `text-heading font-semibold`, tiêu đề khối `text-title-sm font-semibold`, chữ phụ `text-warm-600`,
padding trang `px-4 py-5 lg:px-6`, khoảng cách khối `gap-6`, trong khối `gap-3`. Thông báo kết quả thao tác → `useToast`, không `alert()`.

## Số liệu & biểu đồ (trang Hôm nay / Báo cáo)

- `AnimatedNumber value money format duration` — số đếm chạy từ giá trị cũ (lần đầu từ 0) tới `value`; `money` → `1.250.000₫` (âm đỏ). Giảm chuyển động → hiện thẳng. Bản cuối nằm trong `sr-only`.
- `MiniBarChart data series title description format highlightLast` — cột SVG 1–2 chuỗi: `data=[{ label:'T12', values:[doanhThu, lãiGộp] }]`, `series=['Doanh thu','Lãi gộp']`. Có `<title>/<desc>`, tooltip gốc, focus bàn phím. `formatCompactVnd(v)` → `12,5tr`.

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

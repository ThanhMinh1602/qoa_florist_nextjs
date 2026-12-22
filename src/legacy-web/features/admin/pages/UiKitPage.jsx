import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Chip,
  DataTable,
  DropdownMenu,
  EmptyState,
  FilterChip,
  IconButton,
  Input,
  Kbd,
  MoneyText,
  Segmented,
  Select,
  SideSheet,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
  Textarea,
  Tooltip,
  cx,
  useSideSheet,
  useToast,
} from '../../../components/ui'
import { durations, springs } from '../../../lib/motion'
import { useAdminShell } from '../layouts/AdminShellContext'

/*
 * /admin/ui-kit — trang soát thiết kế (không có trong menu). Mỗi khối = 1 nhóm token/component với các trạng thái.
 * Giá trị màu đọc thẳng từ biến CSS nên luôn khớp globals.css.
 */

const STEPS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900']
const STATUS = ['success', 'warning', 'info', 'danger', 'rose']
const TYPE_SCALE = [
  { cls: 'text-display', name: 'display', spec: '28 / 36', weight: 'font-semibold' },
  { cls: 'text-heading', name: 'heading', spec: '22 / 30', weight: 'font-semibold' },
  { cls: 'text-title', name: 'title', spec: '18 / 26', weight: 'font-semibold' },
  { cls: 'text-title-sm', name: 'title-sm', spec: '16 / 24', weight: 'font-semibold' },
  { cls: 'text-body', name: 'body', spec: '14 / 22', weight: '' },
  { cls: 'text-dense', name: 'dense', spec: '13 / 20', weight: '' },
  { cls: 'text-caption', name: 'caption', spec: '12 / 18', weight: 'font-medium' },
]

const CUSTOMERS = ['Nguyễn Thị Ấu', 'Trần Minh Đức', 'Lê Hoàng Yến', 'Phạm Quốc Bảo', 'Võ Thị Ánh Tuyết', 'Đặng Hữu Phước', 'Bùi Ngọc Hân', 'Hồ Thanh Tùng']
const ORDER_STATUSES = ['pending', 'waiting_stock', 'arranging', 'ready', 'done', 'cancelled']
const SHIP_STATUSES = ['pending', 'booked', 'shipping', 'delivered', 'delivery_failed', 'returned']
const PAY_STATUSES = ['unpaid', 'deposit', 'paid']

/** 24 đơn mẫu cố định (không gọi API) */
const SAMPLE_ORDERS = Array.from({ length: 24 }, (_, index) => {
  const total = 180000 + ((index * 137000) % 1450000)
  return {
    id: `demo-${index + 1}`,
    invoiceCode: `QOA-${String(1204 - index).padStart(4, '0')}`,
    customerName: CUSTOMERS[index % CUSTOMERS.length],
    customerPhone: `09${String(10234567 + index * 7919).slice(0, 8)}`,
    status: ORDER_STATUSES[index % ORDER_STATUSES.length],
    shippingStatus: SHIP_STATUSES[(index * 5) % SHIP_STATUSES.length],
    paymentStatus: PAY_STATUSES[(index * 7) % PAY_STATUSES.length],
    shipDate: `2026-12-${String(22 + (index % 8)).padStart(2, '0')}`,
    tracking: index % 3 === 0 ? '' : `VTP${8823400 + index * 31}`,
    total,
    cod: index % 4 === 0 ? -50000 : total - (index % 3) * 100000,
  }
})

function useCssVars(names) {
  const [values, setValues] = useState({})
  useEffect(() => {
    const style = getComputedStyle(document.documentElement)
    setValues(Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name).trim()])))
    // danh sách tên cố định theo từng khối
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return values
}

function Section({ id, title, description, children }) {
  return (
    <section id={id} className="scroll-mt-4 border-t border-line pt-6">
      <h2 className="text-title font-semibold text-on-surface">{title}</h2>
      {description ? <p className="mt-1 max-w-2xl text-body text-warm-600">{description}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Row({ label, children, className }) {
  return (
    <div className={cx('grid gap-2 py-2 sm:grid-cols-[9rem_1fr] sm:items-center', className)}>
      <p className="text-dense text-warm-600">{label}</p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

function Swatch({ name, value }) {
  return (
    <div className="min-w-0">
      <div className="h-11 rounded-item ring-1 ring-line ring-inset" style={{ background: `var(${name})` }} />
      <p className="mt-1.5 truncate text-caption font-medium text-on-surface">{name.replace('--color-', '')}</p>
      <p className="truncate font-num text-caption text-warm-600">{value || '…'}</p>
    </div>
  )
}

function Scale({ prefix }) {
  const names = STEPS.map((step) => `--color-${prefix}-${step}`)
  const values = useCssVars(names)
  return (
    <div className="grid grid-cols-5 gap-3 sm:grid-cols-10">
      {names.map((name) => <Swatch key={name} name={name} value={values[name]} />)}
    </div>
  )
}

function StatusSwatches() {
  const names = STATUS.flatMap((tone) => [`--color-${tone}`, `--color-${tone}-soft`, `--color-${tone}-line`])
  const values = useCssVars(names)
  return (
    <div className="grid gap-3 sm:grid-cols-5">
      {STATUS.map((tone) => (
        <div key={tone} className="overflow-hidden rounded-field border border-line">
          <div className="flex h-16 items-end p-3" style={{ background: `var(--color-${tone}-soft)` }}>
            <span className="text-body font-semibold" style={{ color: `var(--color-${tone})` }}>{tone}</span>
          </div>
          <dl className="grid gap-0.5 p-3 font-num text-caption text-warm-600">
            <div className="flex justify-between"><dt>text</dt><dd>{values[`--color-${tone}`]}</dd></div>
            <div className="flex justify-between"><dt>soft</dt><dd>{values[`--color-${tone}-soft`]}</dd></div>
            <div className="flex justify-between"><dt>line</dt><dd>{values[`--color-${tone}-line`]}</dd></div>
          </dl>
        </div>
      ))}
    </div>
  )
}

function MotionDemo() {
  const [on, setOn] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button variant="secondary" size="sm" onClick={() => setOn((value) => !value)}>Chạy thử spring</Button>
      <div className="relative h-10 w-64 rounded-field bg-warm-100">
        <motion.span
          className="absolute top-1 h-8 w-8 rounded-item bg-surface-container-lowest shadow-e1"
          animate={{ left: on ? 220 : 4 }}
          transition={springs.snappy}
        />
      </div>
      <p className="font-num text-caption text-warm-600">
        fast {durations.fast * 1000}ms · base {durations.base * 1000}ms · slow {durations.slow * 1000}ms
      </p>
    </div>
  )
}

const COLUMNS = [
  { key: 'invoiceCode', header: 'Mã đơn', width: 112, sortable: true, hideable: false, render: (o) => <span className="font-num font-medium">{o.invoiceCode}</span> },
  {
    key: 'customerName',
    header: 'Khách',
    minWidth: 220,
    sortable: true,
    render: (o) => (
      <span className="flex items-center gap-2.5">
        <Avatar name={o.customerName} size="sm" />
        <span className="min-w-0">
          <span className="block truncate">{o.customerName}</span>
          <span className="block font-num text-caption text-warm-600">{o.customerPhone}</span>
        </span>
      </span>
    ),
  },
  { key: 'status', header: 'Trạng thái', sortable: true, render: (o) => <StatusBadge kind="order" value={o.status} /> },
  { key: 'shippingStatus', header: 'Giao hàng', render: (o) => <StatusBadge kind="shipping" value={o.shippingStatus} /> },
  { key: 'paymentStatus', header: 'Thanh toán', defaultHidden: true, render: (o) => <StatusBadge kind="payment" value={o.paymentStatus} /> },
  { key: 'tracking', header: 'Mã vận đơn', render: (o) => (o.tracking ? <span className="font-num">{o.tracking}</span> : <span className="text-warm-500">Chưa có</span>) },
  { key: 'shipDate', header: 'Ngày giao', sortable: true, render: (o) => <span className="font-num">{o.shipDate.slice(8)}/{o.shipDate.slice(5, 7)}</span> },
  { key: 'total', header: 'Tổng', numeric: true, sortable: true, render: (o) => <MoneyText value={o.total} /> },
  { key: 'cod', header: 'COD', numeric: true, sortable: true, render: (o) => <MoneyText value={o.cod} muteZero /> },
]

function UiKitPage() {
  const toast = useToast()
  const { openCommandPalette } = useAdminShell()
  const sheet = useSideSheet({ param: 'sheet' })
  const [segment, setSegment] = useState('week')
  const [tab, setTab] = useState('all')
  const [chips, setChips] = useState(['unpaid'])
  const [selected, setSelected] = useState([])
  const [tableState, setTableState] = useState('data')
  const [showPhone, setShowPhone] = useState(true)
  const sheetOrder = useMemo(() => SAMPLE_ORDERS.find((order) => order.id === sheet.value), [sheet.value])

  const toggleChip = (value) => setChips((list) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]))

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-8 lg:py-8">
      <header className="mb-8">
        <h1 className="text-heading font-semibold text-on-surface">UI kit</h1>
        <p className="mt-1 max-w-2xl text-body text-warm-600">
          Design system v2 cho trang quản trị: nền ấm, mực nâu, một màu nhấn đất hồng. Trang để soát giao diện, không có trong menu.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon="search" onClick={openCommandPalette}>
            Mở tìm nhanh <Kbd keys={['mod', 'K']} className="ml-1" />
          </Button>
          <Button variant="secondary" size="sm" icon="right_panel_open" onClick={() => sheet.open(SAMPLE_ORDERS[0].id)}>Mở side sheet</Button>
        </div>
      </header>

      <div className="flex flex-col gap-10">
        <Section id="colors" title="Màu" description="Neutral ấm cho nền, viền, chữ phụ. Accent đất hồng chỉ dùng cho focus, mục đang chọn và CTA hiếm. Màu trạng thái dành cho trạng thái và tiền.">
          <div className="flex flex-col gap-6">
            <div>
              <p className="mb-2 text-dense font-medium text-on-surface">warm — nền &amp; chữ</p>
              <Scale prefix="warm" />
            </div>
            <div>
              <p className="mb-2 text-dense font-medium text-on-surface">clay — accent</p>
              <Scale prefix="clay" />
            </div>
            <div>
              <p className="mb-2 text-dense font-medium text-on-surface">Trạng thái</p>
              <StatusSwatches />
            </div>
          </div>
        </Section>

        <Section id="type" title="Chữ" description="Be Vietnam Pro cho chữ giao diện, Inter tabular cho số (font-num). Body 14/22, bảng gọn 13/20.">
          <div className="divide-y divide-line rounded-panel border border-line bg-surface-container-lowest">
            {TYPE_SCALE.map((item) => (
              <div key={item.name} className="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_5rem_1fr] sm:items-baseline">
                <code className="text-caption text-warm-600">text-{item.name}</code>
                <span className="font-num text-caption text-warm-600">{item.spec}</span>
                <p className={cx(item.cls, item.weight, 'truncate text-on-surface')}>Ấn định giao Hoàng Quốc Việt, 3 bó hồng Ecuador</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-dense text-warm-600">
            Số: <span className="font-num text-on-surface">1.250.000₫ · 0901 234 567 · VTP8823431</span>
          </p>
        </Section>

        <Section id="shape" title="Bán kính, bóng, khoảng cách, chuyển động">
          <Row label="Bán kính">
            {[['rounded-item', '6'], ['rounded-field', '10'], ['rounded-panel', '14'], ['rounded-full', 'full']].map(([cls, label]) => (
              <div key={cls} className="text-center">
                <div className={cx('h-14 w-20 border border-line-strong bg-surface-container-lowest', cls)} />
                <p className="mt-1 text-caption text-warm-600">{cls} · {label}</p>
              </div>
            ))}
          </Row>
          <Row label="Bóng">
            {['shadow-e1', 'shadow-e2', 'shadow-e3'].map((cls) => (
              <div key={cls} className={cx('flex h-16 w-32 items-end rounded-field bg-surface-container-lowest p-2 text-caption text-warm-600', cls)}>{cls}</div>
            ))}
          </Row>
          <Row label="Lưới 4pt">
            {[1, 2, 3, 4, 6, 8, 12].map((n) => (
              <div key={n} className="flex flex-col items-center gap-1">
                <span className="block h-3 rounded-[2px] bg-clay-300" style={{ width: n * 4 }} />
                <span className="font-num text-caption text-warm-600">{n * 4}</span>
              </div>
            ))}
          </Row>
          <Row label="Focus ring">
            <Button variant="secondary" size="sm">Tab tới đây</Button>
            <span className="text-dense text-warm-600">Viền accent 2px, cách 2px — chỉ hiện khi dùng bàn phím.</span>
          </Row>
          <Row label="Chuyển động">
            <MotionDemo />
          </Row>
        </Section>

        <Section id="buttons" title="Nút">
          <Row label="Biến thể">
            <Button icon="add">Tạo đơn</Button>
            <Button variant="secondary" icon="download">Xuất Excel</Button>
            <Button variant="ghost">Huỷ</Button>
            <Button variant="danger" icon="delete">Xoá đơn</Button>
            <Button variant="accent">Gửi khách</Button>
          </Row>
          <Row label="Cỡ">
            <Button size="sm">Nhỏ 32</Button>
            <Button>Vừa 40</Button>
            <Button size="lg">Lớn 48</Button>
          </Row>
          <Row label="Trạng thái">
            <Button loading>Đang lưu</Button>
            <Button disabled>Không dùng được</Button>
            <Button variant="secondary" disabled>Không dùng được</Button>
          </Row>
          <Row label="Icon">
            <IconButton icon="edit" label="Sửa" />
            <IconButton icon="more_horiz" label="Thêm" variant="secondary" />
            <IconButton icon="add" label="Thêm mới" variant="primary" />
            <IconButton icon="delete" label="Xoá" variant="danger" size="sm" />
          </Row>
        </Section>

        <Section id="fields" title="Ô nhập">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input label="Tên khách" placeholder="Nguyễn Thị Ấu" required />
            <Input label="Tìm đơn" icon="search" placeholder="Tên, SĐT, mã vận đơn…" />
            <Input label="Số tiền" numeric defaultValue="1.250.000" hint="Đơn vị: đồng" />
            <Input label="Số điện thoại" defaultValue="09012" error="Số điện thoại cần 10 chữ số." />
            <Select label="Thanh toán" options={[{ value: 'unpaid', label: 'Chưa thanh toán' }, { value: 'paid', label: 'Đã thanh toán' }]} />
            <Input label="Mã đơn" defaultValue="QOA-1204" disabled />
            <Textarea label="Ghi chú giao" placeholder="Giao trước 10h, gọi trước khi tới." className="sm:col-span-2" />
          </div>
        </Section>

        <Section id="status" title="Badge, chip, bộ lọc">
          <Row label="Badge">
            {['neutral', 'brand', 'success', 'warning', 'info', 'danger', 'rose'].map((tone) => <Badge key={tone} tone={tone} dot>{tone}</Badge>)}
          </Row>
          <Row label="StatusBadge">
            <StatusBadge kind="order" value="pending" />
            <StatusBadge kind="order" value="arranging" />
            <StatusBadge kind="shipping" value="shipping" />
            <StatusBadge kind="shipping" value="delivered" />
            <StatusBadge kind="shipping" value="delivery_failed" />
            <StatusBadge kind="payment" value="deposit" />
          </Row>
          <Row label="Chip">
            <Chip icon="local_shipping" onRemove={() => toast.info('Đã bỏ bộ lọc giao hàng')}>Đang giao</Chip>
            <Chip tone="success">Đã thu</Chip>
            <Chip tone="danger" icon="error">COD âm</Chip>
            <Chip tone="brand">Hoa hồng</Chip>
          </Row>
          <Row label="FilterChip">
            <FilterChip selected={chips.includes('unpaid')} onClick={() => toggleChip('unpaid')} count={12}>Chưa thu</FilterChip>
            <FilterChip selected={chips.includes('today')} onClick={() => toggleChip('today')}>Giao hôm nay</FilterChip>
            <FilterChip selected={chips.includes('tracking')} onClick={() => toggleChip('tracking')} count={3}>Thiếu mã vận đơn</FilterChip>
            <DropdownMenu
              label="Chọn nhân viên"
              items={[{ label: 'Tất cả' }, { label: 'Minh' }, { label: 'Hân' }]}
              trigger={(props) => <FilterChip menu icon="person" {...props}>Người tạo</FilterChip>}
            />
          </Row>
        </Section>

        <Section id="segmented" title="Segmented, tabs">
          <Row label="Segmented md">
            <Segmented label="Khoảng thời gian" value={segment} onChange={setSegment} options={[{ value: 'day', label: 'Hôm nay' }, { value: 'week', label: 'Tuần' }, { value: 'month', label: 'Tháng' }]} />
          </Row>
          <Row label="Segmented sm">
            <Segmented size="sm" label="Kiểu xem" value={segment} onChange={setSegment} options={[{ value: 'day', icon: 'view_agenda', ariaLabel: 'Danh sách' }, { value: 'week', icon: 'grid_view', ariaLabel: 'Lưới' }, { value: 'month', icon: 'calendar_month', ariaLabel: 'Lịch' }]} />
          </Row>
          <Row label="Tabs">
            <Tabs items={[{ value: 'all', label: 'Tất cả', count: 48 }, { value: 'unpaid', label: 'Chưa thu', count: 12 }, { value: 'done', label: 'Hoàn thành' }]} value={tab} onChange={setTab} />
          </Row>
          <Row label="Tabs segmented">
            <Tabs variant="segmented" items={[{ value: 'all', label: 'Tất cả' }, { value: 'unpaid', label: 'Chưa thu' }, { value: 'done', label: 'Hoàn thành' }]} value={tab} onChange={setTab} />
          </Row>
        </Section>

        <Section id="misc" title="Kbd, avatar, tooltip, menu">
          <Row label="Kbd">
            <Kbd keys={['mod', 'K']} />
            <Kbd>Esc</Kbd>
            <Kbd>↵</Kbd>
            <Kbd>[</Kbd>
          </Row>
          <Row label="Avatar">
            {['Nguyễn Thanh Minh', 'Lê Hoàng Yến', 'Đặng Hữu Phước', 'Bùi Ngọc Hân'].map((name, index) => (
              <Avatar key={name} name={name} size={['xs', 'sm', 'md', 'lg'][index]} />
            ))}
          </Row>
          <Row label="Tooltip">
            <Tooltip content="Sao chép mã vận đơn" shortcut={['mod', 'C']}>
              <IconButton icon="content_copy" label="Sao chép" variant="secondary" />
            </Tooltip>
            <Tooltip content="In tem VTP cho đơn đã chọn" placement="bottom">
              <Button variant="secondary" size="sm" icon="print">In tem</Button>
            </Tooltip>
          </Row>
          <Row label="Dropdown">
            <DropdownMenu
              label="Thao tác đơn"
              items={[
                { label: 'Sửa đơn', icon: 'edit', shortcut: 'E', onSelect: () => toast.info('Sửa đơn') },
                { label: 'Nhân bản', icon: 'content_copy', onSelect: () => toast.info('Đã nhân bản đơn') },
                { label: 'In tem VTP', icon: 'print', disabled: true },
                { type: 'separator' },
                { type: 'label', label: 'Hiển thị' },
                { type: 'checkbox', label: 'Số điện thoại', checked: showPhone, onSelect: () => setShowPhone((value) => !value) },
                { type: 'separator' },
                { label: 'Xoá đơn', icon: 'delete', danger: true, onSelect: () => toast.error('Đã xoá đơn QOA-1204', { action: { label: 'Hoàn tác', onClick: () => toast.success('Đã khôi phục đơn') } }) },
              ]}
              trigger={(props) => <Button variant="secondary" size="sm" iconRight="expand_more" {...props}>Thao tác</Button>}
            />
          </Row>
        </Section>

        <Section id="toast" title="Toast" description="Góc phải dưới trên desktop, sát đáy trên mobile. Rê chuột để giữ lại.">
          <Row label="Loại">
            <Button variant="secondary" size="sm" onClick={() => toast.success('Đã lưu đơn QOA-1204')}>Thành công</Button>
            <Button variant="secondary" size="sm" onClick={() => toast.error('Không lưu được đơn', { description: 'Mất kết nối máy chủ. Kiểm tra mạng rồi thử lại.', action: { label: 'Thử lại', onClick: () => toast.success('Đã lưu đơn QOA-1204') } })}>Lỗi + hành động</Button>
            <Button variant="secondary" size="sm" onClick={() => toast.info('Đã nhập 18 trạng thái giao từ file VTP')}>Thông tin</Button>
          </Row>
        </Section>

        <Section id="table" title="DataTable" description="Bấm cột để sắp xếp, Shift+click ô chọn để chọn dải. Focus vào bảng rồi dùng j/k hoặc ↑↓, Enter mở side sheet, x chọn dòng.">
          <DataTable
            id="ui-kit-orders"
            label="Đơn mẫu"
            columns={COLUMNS}
            rows={tableState === 'empty' ? [] : SAMPLE_ORDERS}
            loading={tableState === 'loading'}
            selectable
            selectedKeys={selected}
            onSelectionChange={setSelected}
            stickyFirstColumn
            maxHeight="28rem"
            onRowOpen={(order) => sheet.open(order.id)}
            empty={{ icon: 'inbox', title: 'Không có đơn khớp bộ lọc', description: 'Bỏ bớt bộ lọc hoặc chọn tháng khác.', action: <Button variant="secondary" size="sm" onClick={() => setTableState('data')}>Bỏ lọc</Button> }}
            toolbar={
              <Segmented
                size="sm"
                label="Trạng thái bảng"
                value={tableState}
                onChange={setTableState}
                options={[{ value: 'data', label: 'Có dữ liệu' }, { value: 'loading', label: 'Đang tải' }, { value: 'empty', label: 'Rỗng' }]}
              />
            }
            bulkActions={(rows) => (
              <>
                <Button size="sm" variant="secondary" icon="print" onClick={() => toast.success(`Đã gửi in ${rows.length} tem`)}>In tem</Button>
                <Button size="sm" variant="secondary" icon="download" onClick={() => toast.info(`Xuất ${rows.length} đơn`)}>Xuất Excel</Button>
              </>
            )}
          />
        </Section>

        <Section id="surfaces" title="Thẻ, số liệu, trạng thái rỗng">
          <div className="grid gap-4 lg:grid-cols-3">
            <StatCard label="Doanh thu hôm nay" value={<MoneyText value={4850000} />} hint="12 đơn đã giao" icon="payments" tone="success" />
            <StatCard label="Chờ giao" value="7" hint="3 đơn giao trước 10h" icon="local_shipping" tone="warning" />
            <Card>
              <CardHeader title="Đang tải" subtitle="Skeleton giữ đúng khung" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </Card>
          </div>
          <Card className="mt-4" padding="none">
            <EmptyState icon="local_florist" title="Chưa có đơn giao hôm nay" description="Đơn có ngày giao hôm nay sẽ hiện ở đây." action={<Button icon="add" size="sm">Tạo đơn</Button>} />
          </Card>
        </Section>
      </div>

      <SideSheet
        {...sheet.props}
        size="md"
        title={sheetOrder ? `Đơn ${sheetOrder.invoiceCode}` : 'Đơn'}
        description={sheetOrder ? `${sheetOrder.customerName} · ${sheetOrder.customerPhone}` : undefined}
        actions={<IconButton icon="open_in_new" label="Mở trang đơn" size="sm" />}
        footer={
          <>
            <Button variant="ghost" onClick={sheet.close}>Đóng</Button>
            <Button onClick={() => { sheet.close(); toast.success('Đã lưu đơn') }}>Lưu</Button>
          </>
        }
      >
        {sheetOrder ? (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-2">
              <StatusBadge kind="order" value={sheetOrder.status} />
              <StatusBadge kind="shipping" value={sheetOrder.shippingStatus} />
              <StatusBadge kind="payment" value={sheetOrder.paymentStatus} />
            </div>
            <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2.5 text-body">
              <dt className="text-warm-600">Ngày giao</dt>
              <dd className="font-num">{sheetOrder.shipDate}</dd>
              <dt className="text-warm-600">Mã vận đơn</dt>
              <dd className="font-num">{sheetOrder.tracking || '—'}</dd>
              <dt className="text-warm-600">Tổng</dt>
              <dd><MoneyText value={sheetOrder.total} /></dd>
              <dt className="text-warm-600">COD</dt>
              <dd><MoneyText value={sheetOrder.cod} /></dd>
            </dl>
            <Textarea label="Ghi chú nội bộ" placeholder="Thêm ghi chú…" />
            <p className="text-dense text-warm-600">URL có ?sheet={sheetOrder.id} — tải lại trang vẫn mở đúng đơn; Back để đóng.</p>
          </div>
        ) : (
          <EmptyState icon="search_off" title="Không tìm thấy đơn" description="Đơn mẫu này không còn." />
        )}
      </SideSheet>
    </div>
  )
}

export default UiKitPage

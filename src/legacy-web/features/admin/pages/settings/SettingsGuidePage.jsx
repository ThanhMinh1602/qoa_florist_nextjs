import { Link } from 'react-router-dom'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import SettingsSubpageShell from '../../components/settings/SettingsSubpageShell'

const SECTIONS = [
  {
    id: 'pending-work',
    icon: 'handyman',
    title: 'Sản phẩm cần làm',
    body: [
      'Chỉ lấy đơn Chưa giao và Đang lên đơn.',
      'Trừ khỏi danh sách khi: Đã lên đơn · Đang giao · Đã giao · Trả hàng · Giao thất bại · Hủy.',
      'Số SP = tổng số lượng (quantity) từng dòng sản phẩm — ví dụ 1 đơn Hộp ×2 + Bó ×1 = 3 SP, 1 đơn.',
      'Cùng tên + màu + ghi chú SP được gom chung trên bảng.',
      'Phụ kiện / yêu cầu thêm hiện riêng, không cộng vào số SP.',
    ],
  },
  {
    id: 'stock',
    icon: 'inventory_2',
    title: 'Tồn kho theo trạng thái giao',
    body: [
      'Chưa giao / Đang lên đơn: chưa động tới kho (tạo đơn mới cũng chưa trừ).',
      'Từ Đã lên đơn · Đang giao · Đã giao · Giao lại: trừ kho theo số lượng SP trong đơn.',
      'Hủy / Trả hàng / Giao thất bại / xóa đơn (nếu trước đó đã trừ): hoàn lại kho.',
      'Khi chuyển sang Đã lên đơn mà kho không đủ, hệ thống hỏi xác nhận trước khi trừ âm.',
    ],
  },
  {
    id: 'ship-queue',
    icon: 'local_shipping',
    title: 'Đơn cần giao',
    body: [
      'Đếm theo đơn (không phải theo SP): hôm nay / ngày mai / trễ ngày ship.',
      'Ẩn đơn đã giao, trả hàng, giao thất bại hoặc hủy.',
    ],
  },
  {
    id: 'compare',
    icon: 'compare_arrows',
    title: 'So sánh hai số trên Dashboard',
    body: [
      '«X SP» và «Y đơn» thường khác nhau: một đơn có thể có nhiều sản phẩm / số lượng.',
      '«Sản phẩm cần làm» chỉ gồm Chưa giao + Đang lên đơn; «Đơn cần giao» gồm mọi đơn chưa giao xong theo ngày ship.',
      'Lọc ngày / loại hộp / tìm tên cập nhật lại cả số SP và số đơn (unique).',
    ],
  },
  {
    id: 'inventory-board',
    icon: 'warehouse',
    title: 'Tồn kho & ưu tiên làm',
    body: [
      'Vào Sản phẩm → Tồn kho & ưu tiên để xem mọi SKU một màn.',
      'Cột nhu cầu lấy từ đơn Chưa giao / Đang lên đơn; «Cần làm thêm» = nhu cầu − tồn (không âm).',
      'Ưu tiên: trễ/hôm nay → ngày mai → sau; đủ hàng thì không ưu tiên.',
    ],
    link: { to: '/admin/products/inventory', label: 'Mở bảng tồn kho' },
  },
  {
    id: 'restock',
    icon: 'add_box',
    title: 'Nhập kho nhanh',
    body: [
      'Vào Quản lý sản phẩm → nút hộp «+» hoặc menu ⋮ → Nhập kho.',
      'Nhập số lượng vừa về theo từng màu; hệ thống cộng thêm vào tồn hiện tại (không ghi đè).',
    ],
    link: { to: '/admin/products', label: 'Mở quản lý sản phẩm' },
  },
  {
    id: 'accessories',
    icon: 'redeem',
    title: 'Phụ kiện trong đơn',
    body: [
      'Khi thêm phụ kiện có thể nhập số lượng (SL).',
      'Thành tiền phụ kiện = đơn giá × số lượng.',
    ],
  },
  {
    id: 'order-status',
    icon: 'flag',
    title: 'Trạng thái giao hàng',
    body: [
      'Chưa giao → Đang lên đơn → Đã lên đơn → Đang giao → Đã giao.',
      'Cần làm + kho: giữ nguyên ở hai bước đầu; từ Đã lên đơn mới trừ list cần làm và trừ kho.',
    ],
  },
]

function SettingsGuidePage() {
  return (
    <SettingsSubpageShell
      title="Hướng dẫn vận hành"
      description="Cách đếm sản phẩm cần làm, trừ kho theo trạng thái giao, nhập kho và phụ kiện."
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <div className="rounded-2xl border border-primary/15 bg-primary/[0.04] px-4 py-3.5 text-sm leading-relaxed text-on-surface">
          <p className="font-semibold text-primary">Nhớ nhanh</p>
          <p className="mt-1 text-on-surface-variant">
            <strong className="font-semibold text-on-surface">Chưa giao / Đang lên đơn</strong>: còn trong cần làm, chưa trừ kho ·{' '}
            <strong className="font-semibold text-on-surface">Đã lên đơn trở đi</strong>: trừ khỏi cần làm và trừ kho.
          </p>
        </div>

        {SECTIONS.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-lowest"
          >
            <div className="flex items-center gap-2.5 border-b border-outline-variant/15 bg-surface-container-low/40 px-4 py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <MaterialIcon name={section.icon} className="text-xl" />
              </span>
              <h3 className="font-display text-base text-primary sm:text-lg">{section.title}</h3>
            </div>
            <ul className="space-y-2 px-4 py-3.5 text-sm leading-relaxed text-on-surface-variant">
              {section.body.map((line) => (
                <li key={line} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/50" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            {section.link ? (
              <div className="border-t border-outline-variant/15 px-4 py-3">
                <Link
                  to={section.link.to}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                >
                  {section.link.label}
                  <MaterialIcon name="arrow_forward" className="text-base" />
                </Link>
              </div>
            ) : null}
          </section>
        ))}

        <p className="pb-2 text-center text-xs text-outline">
          Cần xem số liệu thực tế? Mở{' '}
          <Link to="/admin" className="font-medium text-primary hover:underline">
            Dashboard
          </Link>
          .
        </p>
      </div>
    </SettingsSubpageShell>
  )
}

export default SettingsGuidePage

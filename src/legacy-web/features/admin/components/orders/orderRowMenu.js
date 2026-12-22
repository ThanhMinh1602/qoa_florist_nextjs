import { SHIPPING_STATUS_OPTIONS } from '../../../../constants/customRequestDefaults'

/**
 * Mục menu thao tác của một đơn (bảng + thẻ mobile dùng chung).
 * handlers: { open, openFull, copy, setShipping, book, delete }
 */
export function buildRowMenu(item, handlers) {
  const current = item.shippingStatus || 'pending'
  return [
    { label: 'Xem nhanh', icon: 'visibility', onSelect: () => handlers.open(item) },
    { label: 'Mở trang đầy đủ', icon: 'open_in_full', onSelect: () => handlers.openFull(item) },
    { label: 'Sao chép xác nhận đơn', icon: 'content_copy', onSelect: () => handlers.copy(item) },
    ...(!item.trackingCode && ['pending', 'booking'].includes(current)
      ? [{ label: 'Lên đơn VTP', icon: 'local_shipping', onSelect: () => handlers.book([item.id], 'confirm') }]
      : []),
    { type: 'separator' },
    { type: 'label', label: 'Đổi trạng thái giao' },
    ...SHIPPING_STATUS_OPTIONS.map((option) => ({
      label: option.label,
      icon: option.value === current ? 'check' : undefined,
      disabled: option.value === current,
      onSelect: () => handlers.setShipping(item, option.value),
    })),
    { type: 'separator' },
    { label: 'Chuyển vào thùng rác', icon: 'delete', danger: true, onSelect: () => handlers.delete(item) },
  ]
}

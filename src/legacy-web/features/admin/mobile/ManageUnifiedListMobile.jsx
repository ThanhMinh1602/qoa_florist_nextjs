import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, DropdownMenu, EmptyState, IconButton, MoneyText, Skeleton, StatusBadge } from '../../../components/ui'
import { cx } from '../../../components/ui/cx'
import { SHIPPING_STATUS_OPTIONS } from '../../../constants/customRequestDefaults'
import { springs } from '../../../lib/motion'
import { buildRowMenu } from '../components/orders/orderRowMenu'
import { dueTone, formatShipDate, isCodMismatch } from '../components/orders/orderMeta'

const TONE_TEXT = { danger: 'text-danger', warning: 'text-warning', neutral: 'text-warm-600' }

function OrderCard({ item, index, checked, selectionMode, updating, dup, menuHandlers, onToggleSelect, onOpen, onSetShipping }) {
  const current = item.shippingStatus || 'pending'
  const mismatch = isCodMismatch(item)
  const statusMenu = SHIPPING_STATUS_OPTIONS.map((option) => ({
    label: option.label,
    icon: option.value === current ? 'check' : undefined,
    disabled: option.value === current,
    onSelect: () => onSetShipping(item, option.value),
  }))
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ ...springs.layout, delay: Math.min(index, 8) * 0.03 }}
      className={cx('relative rounded-panel border bg-surface-container-lowest p-3 shadow-e1', checked ? 'border-accent bg-clay-50/60' : 'border-line')}
    >
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onToggleSelect(item.id)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
          aria-label={`Chọn đơn ${item.code}`}
        />
        <button type="button" onClick={() => (selectionMode ? onToggleSelect(item.id) : onOpen(item))} className="min-w-0 flex-1 text-left" aria-label={`${selectionMode ? 'Chọn' : 'Xem nhanh'} đơn ${item.code}`}>
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-num text-dense font-semibold text-warm-700">{item.code}</span>
            <span className={cx('whitespace-nowrap font-num text-dense', TONE_TEXT[dueTone(item)])}>
              <MaterialIcon name="event" className="mr-0.5 align-[-3px] text-[1rem]" />{formatShipDate(item.shipTime || item.neededDate)}
            </span>
          </span>
          <span className="mt-1 block truncate text-body font-semibold text-on-surface">{item.primaryName}</span>
          <span className="block truncate text-dense text-warm-600">{item.productsLine || '—'}</span>
        </button>
        <DropdownMenu label={`Thao tác đơn ${item.code}`} align="end" width="w-60" items={buildRowMenu(item, menuHandlers)} trigger={(props) => <IconButton icon="more_vert" label={`Thao tác đơn ${item.code}`} size="sm" className="-mr-1 -mt-1" {...props} />} />
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 pl-7">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <DropdownMenu
            label="Đổi trạng thái giao"
            items={statusMenu}
            width="w-52"
            trigger={(props) => (
              <button type="button" disabled={updating} className="inline-flex min-h-8 items-center gap-0.5 rounded-full disabled:opacity-60" aria-label={`Đổi trạng thái giao đơn ${item.code}`} {...props}>
                <StatusBadge kind="shipping" value={current} />
                <MaterialIcon name={updating ? 'progress_activity' : 'expand_more'} className={cx('text-[1rem] text-warm-500', updating && 'animate-spin')} />
              </button>
            )}
          />
          <StatusBadge kind="payment" value={item.paymentStatus} />
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-body font-semibold">
          {mismatch ? <MaterialIcon name="balance" className="text-[1rem] text-warning" /> : null}
          <MoneyText value={item.codAmount} />
        </span>
      </div>
      {item.trackingCode ? (
        <p className="mt-2 flex items-center gap-1.5 pl-7 text-caption text-warm-600">
          <MaterialIcon name="qr_code_2" className="text-[1rem]" />
          <span className="font-num">{item.trackingCode}</span>
          {dup ? <Badge tone="danger">Trùng mã</Badge> : null}
        </p>
      ) : null}
    </motion.li>
  )
}

function ManageUnifiedListMobile({ items, selectedIds = [], dupCodes, updatingIds, menuHandlers, onToggleSelect, onOpen, onSetShipping, empty }) {
  if (!items.length) {
    return (
      <div className="rounded-panel border border-line bg-surface-container-lowest">
        <EmptyState icon="receipt_long" title={empty?.title || 'Chưa có đơn'} description={empty?.description} />
      </div>
    )
  }
  return (
    <ul className="space-y-2.5">
      {items.map((item, index) => (
        <OrderCard
          key={item.id}
          item={item}
          index={index}
          checked={selectedIds.includes(item.id)}
          selectionMode={selectedIds.length > 0}
          updating={Boolean(updatingIds?.has(item.id))}
          dup={Boolean(item.trackingCode && dupCodes?.has(item.trackingCode))}
          menuHandlers={menuHandlers}
          onToggleSelect={onToggleSelect}
          onOpen={onOpen}
          onSetShipping={onSetShipping}
        />
      ))}
    </ul>
  )
}

export function ManageUnifiedListMobileSkeleton({ rows = 6 }) {
  return (
    <ul className="space-y-2.5" aria-busy="true" aria-label="Đang tải đơn">
      {Array.from({ length: rows }).map((_, index) => (
        <li key={index} className="rounded-panel border border-line bg-surface-container-lowest p-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="mt-2 h-4 w-2/3" />
          <Skeleton className="mt-1.5 h-3.5 w-1/2" />
          <Skeleton className="mt-3 h-6 w-32 rounded-full" />
        </li>
      ))}
    </ul>
  )
}

export default ManageUnifiedListMobile

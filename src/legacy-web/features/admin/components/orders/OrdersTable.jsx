import { useMemo, useRef } from 'react'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Badge, DataTable, DropdownMenu, IconButton, MoneyText, StatusBadge } from '../../../../components/ui'
import { cx } from '../../../../components/ui/cx'
import { useStaggerRows } from '../useStaggerRows'
import { buildRowMenu } from './orderRowMenu'
import { dueTone, formatShipDate, isCodMismatch, shipIsoOf } from './orderMeta'

const TONE_TEXT = { danger: 'text-danger font-medium', warning: 'text-warning font-medium', neutral: '' }

/**
 * Bảng đơn (DataTable v2). Chọn nhiều + bulkActions do trang truyền vào.
 * dupCodes: Set mã vận đơn xuất hiện ở ≥2 đơn trong dữ liệu đã tải → chip "Trùng mã".
 */
function OrdersTable({ items, loading, selectedIds, onSelectionChange, bulkActions, toolbar, dupCodes, menuHandlers, onOpen, empty, staggerKey }) {
  const wrapRef = useRef(null)
  useStaggerRows(wrapRef, 'tbody tr[data-index]', staggerKey)

  const columns = useMemo(
    () => [
      { key: 'code', header: 'Mã đơn', width: 124, hideable: false, sortable: true, sortValue: (o) => o.code, render: (o) => <span className="font-num font-medium text-on-surface">{o.code}</span> },
      { key: 'primaryName', header: 'Khách', minWidth: 150, sortable: true, render: (o) => <span className="block max-w-[11rem] truncate font-medium" title={o.primaryName}>{o.primaryName}</span> },
      { key: 'secondaryPhone', header: 'SĐT', width: 124, render: (o) => <span className="font-num text-warm-700">{o.secondaryPhone || '—'}</span> },
      { key: 'productsLine', header: 'Sản phẩm', minWidth: 220, render: (o) => <span className="block max-w-[18rem] truncate text-warm-700" title={o.productsLine}>{o.productsLine || '—'}</span> },
      {
        key: 'shipDate',
        header: 'Ngày ship',
        width: 112,
        sortable: true,
        sortValue: (o) => shipIsoOf(o),
        render: (o) => <span className={cx('whitespace-nowrap font-num', TONE_TEXT[dueTone(o)])}>{formatShipDate(o.shipTime || o.neededDate)}</span>,
      },
      { key: 'shippingStatus', header: 'Giao hàng', width: 140, sortable: true, render: (o) => <StatusBadge kind="shipping" value={o.shippingStatus} /> },
      { key: 'status', header: 'Làm hàng', width: 130, defaultHidden: true, render: (o) => <StatusBadge kind="order" value={o.status} /> },
      { key: 'paymentStatus', header: 'Thanh toán', width: 150, sortable: true, render: (o) => <StatusBadge kind="payment" value={o.paymentStatus} /> },
      {
        key: 'codAmount',
        header: 'COD',
        width: 132,
        numeric: true,
        sortable: true,
        render: (o) => (
          <span className="inline-flex items-center justify-end gap-1.5">
            {isCodMismatch(o) ? <MaterialIcon name="balance" className="text-[1rem] text-warning" title="COD khác số tự tính hoặc đã thanh toán đủ mà còn COD" /> : null}
            <MoneyText value={o.codAmount} />
          </span>
        ),
      },
      {
        key: 'trackingCode',
        header: 'Mã vận đơn',
        minWidth: 170,
        render: (o) => (
          <span className="inline-flex items-center gap-1.5">
            <span className="font-num text-dense text-warm-700">{o.trackingCode || '—'}</span>
            {o.trackingCode && dupCodes.has(o.trackingCode) ? (
              <Badge tone="danger" title="Mã vận đơn này xuất hiện ở nhiều đơn">
                <MaterialIcon name="warning" className="mr-0.5 align-[-2px] text-[0.9rem]" />Trùng mã
              </Badge>
            ) : null}
          </span>
        ),
      },
      {
        key: 'actions',
        header: <span className="sr-only">Thao tác</span>,
        menuLabel: 'Thao tác',
        width: 52,
        align: 'center',
        hideable: false,
        render: (o) => (
          <DropdownMenu
            label={`Thao tác đơn ${o.code}`}
            align="end"
            width="w-60"
            items={buildRowMenu(o, menuHandlers)}
            trigger={(props) => <IconButton icon="more_horiz" label={`Thao tác đơn ${o.code}`} size="sm" {...props} />}
          />
        ),
      },
    ],
    [dupCodes, menuHandlers],
  )

  return (
    <div ref={wrapRef} className="flex h-full min-h-0 flex-col">
      <DataTable
        id="orders"
        label="Danh sách đơn hàng"
        className="h-full"
        columns={columns}
        rows={items}
        loading={loading}
        selectable
        selectedKeys={selectedIds}
        onSelectionChange={onSelectionChange}
        stickyFirstColumn
        onRowOpen={onOpen}
        toolbar={toolbar}
        bulkActions={bulkActions}
        defaultDensity="compact"
        empty={empty}
      />
    </div>
  )
}

export default OrdersTable

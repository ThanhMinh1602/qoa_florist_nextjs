import { Fragment } from 'react'
import { MoneyText, StatusBadge, Table, Td, Th, Tr } from '../../../components/ui'
import { isCancelledOrder, ledgerMoney } from '../../../../lib/ledger'
import InlineEdit from './InlineEdit'
import { LEDGER_HEADERS, fmtDay, orderItems, shipTimeText } from './format'

const STICKY = 'sticky z-[1] bg-surface-container-lowest'
const STT_W = 44

function Money({ value, strong = false }) {
  return <MoneyText value={value} unit={false} muteZero className={strong ? 'font-semibold' : undefined} />
}

function CodCell({ value }) {
  return (
    <>
      <Money value={value} strong />
      {value < 0 ? <div className="text-[11px] font-medium text-danger">Hoàn khách</div> : null}
    </>
  )
}

export default function LedgerTable({ orders, totals, onOpen, onPatch, maxHeight }) {
  return (
    <Table dense maxHeight={maxHeight} tableClassName="min-w-[2400px]">
      <thead>
        <tr>
          {LEDGER_HEADERS.map((header, index) => {
            const numeric = index >= 10 && index <= 21 && index !== 13
            const style = index === 0 ? { left: 0, zIndex: 20, minWidth: STT_W } : index === 1 ? { left: STT_W, zIndex: 20 } : undefined
            return (
              <Th key={header} numeric={numeric} style={style} className={index < 2 ? 'sticky' : undefined}>
                {header}
              </Th>
            )
          })}
        </tr>
      </thead>
      <tbody>
        {orders.map((order, orderIndex) => {
          const items = orderItems(order)
          const span = items.length
          const money = ledgerMoney(order)
          const cancelled = isCancelledOrder(order)
          const open = () => onOpen(order)
          const [first, ...rest] = items
          return (
            <Fragment key={order.id}>
              <Tr onClick={open} className={cancelled ? 'opacity-60' : undefined}>
                <Td rowSpan={span} className={STICKY} style={{ left: 0, minWidth: STT_W }}>{orderIndex + 1}</Td>
                <Td rowSpan={span} className={`${STICKY} whitespace-nowrap`} style={{ left: STT_W }}>{fmtDay(order.orderDate)}</Td>
                <Td rowSpan={span} className="whitespace-nowrap">{fmtDay(order.deliveryDate)}</Td>
                <Td rowSpan={span} className="whitespace-nowrap">{shipTimeText(order)}</Td>
                <Td rowSpan={span} className="min-w-[8rem] font-medium">
                  {order.customerName}
                  {cancelled ? <span className="ml-1 text-[11px] font-normal text-outline">(đã huỷ)</span> : null}
                </Td>
                <Td rowSpan={span} className="whitespace-nowrap">{order.customerPhone}</Td>
                <Td rowSpan={span} className="min-w-[16rem] max-w-[22rem]">{order.deliveryAddress}</Td>
                <Td className="min-w-[10rem]">{first.name}</Td>
                <Td align="center">{first.qty}</Td>
                <Td className="whitespace-nowrap">{first.color}</Td>
                <Td numeric rowSpan={span}><Money value={money.productsTotal} /></Td>
                <Td numeric rowSpan={span}><Money value={money.addOnAmount} /></Td>
                <Td numeric rowSpan={span}><Money value={money.orderTotal} strong /></Td>
                <Td rowSpan={span} className="min-w-[10rem] max-w-[16rem]">{order.note}</Td>
                <Td numeric rowSpan={span}><Money value={money.deposit} /></Td>
                <Td numeric rowSpan={span}><Money value={money.shippingFee} /></Td>
                <Td numeric rowSpan={span}>
                  <InlineEdit numeric label="ship thực tế" value={money.actualShippingFee} onCommit={(v) => onPatch(order, { actualShippingFee: v })}>
                    <Money value={money.actualShippingFee} />
                  </InlineEdit>
                </Td>
                <Td numeric rowSpan={span}><Money value={money.shipDiff} /></Td>
                <Td numeric rowSpan={span}><Money value={money.incidentalAmount} /></Td>
                <Td numeric rowSpan={span}><Money value={money.netDeposit} /></Td>
                <Td numeric rowSpan={span}><CodCell value={money.codAmount} /></Td>
                <Td numeric rowSpan={span}><Money value={money.appReceive} strong /></Td>
                <Td rowSpan={span} className="min-w-[10rem]">
                  <InlineEdit label="mã vận đơn" align="left" width="w-40" value={order.shippingTrackingCode || ''} onCommit={(v) => onPatch(order, { shippingTrackingCode: v })}>
                    {order.shippingTrackingCode ? (
                      <span className="font-mono text-xs">{order.shippingTrackingCode}</span>
                    ) : (
                      <span className="text-xs text-warning">Thiếu mã</span>
                    )}
                  </InlineEdit>
                </Td>
                <Td rowSpan={span}><StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} /></Td>
                <Td rowSpan={span} align="center">
                  <input
                    type="checkbox"
                    aria-label={`Check cuối tháng: ${order.customerName}`}
                    className="h-4 w-4 cursor-pointer accent-primary"
                    checked={Boolean(order.monthEndChecked)}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => onPatch(order, { monthEndChecked: event.target.checked })}
                  />
                </Td>
              </Tr>
              {rest.map((item, index) => (
                <Tr key={index} onClick={open} className={cancelled ? 'opacity-60' : undefined}>
                  <Td className="min-w-[10rem]">{item.name}</Td>
                  <Td align="center">{item.qty}</Td>
                  <Td className="whitespace-nowrap">{item.color}</Td>
                </Tr>
              ))}
            </Fragment>
          )
        })}
      </tbody>
      <tfoot>
        <tr>
          <Td colSpan={10} className="sticky bottom-0 left-0 z-[2] whitespace-nowrap border-t border-line-strong bg-surface-container-low font-semibold">
            Tổng · {totals.count} đơn{totals.cancelledCount ? ` (+${totals.cancelledCount} huỷ, không tính tiền)` : ''}
          </Td>
          {[totals.productsTotal, totals.addOnAmount, totals.orderTotal].map((value, i) => (
            <FootMoney key={i} value={value} />
          ))}
          <Td className="sticky bottom-0 z-[1] border-t border-line-strong bg-surface-container-low" />
          {[totals.deposit, totals.shippingFee, totals.actualShippingFee, totals.shipDiff, totals.incidentalAmount, totals.netDeposit, totals.cod, totals.appReceive].map((value, i) => (
            <FootMoney key={`b${i}`} value={value} />
          ))}
          <Td colSpan={3} className="sticky bottom-0 z-[1] border-t border-line-strong bg-surface-container-low text-xs text-on-surface-variant">
            Chưa check {totals.uncheckedCount} · thiếu mã {totals.missingTrackingCount}
          </Td>
        </tr>
      </tfoot>
    </Table>
  )
}

function FootMoney({ value }) {
  return (
    <Td numeric className="sticky bottom-0 z-[1] border-t border-line-strong bg-surface-container-low font-semibold">
      <MoneyText value={value} unit={false} />
    </Td>
  )
}

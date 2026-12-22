import { motion } from 'framer-motion'
import { Card, MoneyText, StatusBadge } from '../../../components/ui'
import { easings } from '../../../lib/motion'
import { isCancelledOrder, ledgerMoney } from '../../../../lib/ledger'
import InlineEdit from './InlineEdit'
import { fmtDay, orderItems, shipTimeText } from './format'

const CUE = { ny: 'border-l-2 border-success pl-2', hieu: 'border-l-2 border-info pl-2' }
const item = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: easings.emphasized } } }

/** cue: 'ny' | 'hieu' — vạch màu trái cho khoản Ny / Hiếu nhận, khớp màu cột trên bảng desktop */
function Line({ label, children, strong = false, cue }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${CUE[cue] || ''}`}>
      <dt className="text-dense text-warm-600">{label}</dt>
      <dd className={`text-body font-num ${strong ? 'font-semibold' : ''}`}>{children}</dd>
    </div>
  )
}

export default function LedgerCards({ orders, totals, onOpen, onPatch }) {
  return (
    <motion.div className="space-y-3" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}>
      {orders.map((order, index) => {
        const money = ledgerMoney(order)
        const cancelled = isCancelledOrder(order)
        return (
          <motion.div key={order.id} variants={item} className={cancelled ? 'opacity-60' : undefined}>
          <Card padding="sm">
            <div role="button" tabIndex={0} onClick={() => onOpen(order)} onKeyDown={(e) => e.key === 'Enter' && onOpen(order)} className="cursor-pointer">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-on-surface">
                    <span className="mr-1.5 text-xs font-normal text-outline">#{index + 1}</span>
                    {order.customerName}
                  </p>
                  <p className="text-dense text-warm-600">
                    {order.customerPhone} · đặt {fmtDay(order.orderDate)}
                    {order.deliveryDate ? ` · cần ${fmtDay(order.deliveryDate)}` : ''}
                    {shipTimeText(order) ? ` · ship ${shipTimeText(order)}` : ''}
                  </p>
                </div>
                <StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} />
              </div>
              <ul className="mt-2 space-y-0.5 text-sm">
                {orderItems(order).map((item, i) => (
                  <li key={i} className="text-on-surface">
                    {item.name} <span className="text-on-surface-variant">× {item.qty}{item.color ? ` · ${item.color}` : ''}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-2 space-y-1 border-t border-line pt-2">
                <Line label="Tổng đơn" strong><MoneyText value={money.orderTotal} /></Line>
                <Line label="Cọc ròng (Ny nhận)" cue="ny"><MoneyText value={money.netDeposit} /></Line>
                <Line label={money.codAmount < 0 ? 'Hoàn khách' : 'COD'} strong cue="hieu"><MoneyText value={money.codAmount} /></Line>
                <Line label="Thu về app (Hiếu nhận)" cue="hieu"><MoneyText value={money.appReceive} /></Line>
              </dl>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-2 text-sm">
              <span className="flex items-center gap-1 text-dense text-warm-600">
                Ship thực tế
                <InlineEdit numeric label="ship thực tế" value={money.actualShippingFee} onCommit={(v) => onPatch(order, { actualShippingFee: v })}>
                  <MoneyText value={money.actualShippingFee} className="text-sm text-on-surface" />
                </InlineEdit>
              </span>
              <span className="flex items-center gap-1 text-dense text-warm-600">
                Mã VĐ
                <InlineEdit label="mã vận đơn" align="left" width="w-36" value={order.shippingTrackingCode || ''} onCommit={(v) => onPatch(order, { shippingTrackingCode: v })}>
                  {order.shippingTrackingCode ? <span className="font-mono text-dense text-on-surface">{order.shippingTrackingCode}</span> : <span className="text-dense text-warning">Thiếu mã</span>}
                </InlineEdit>
              </span>
              <label className="ml-auto flex min-h-10 items-center gap-2 text-dense text-warm-600">
                <input type="checkbox" className="h-5 w-5 accent-primary" checked={Boolean(order.monthEndChecked)} onChange={(e) => onPatch(order, { monthEndChecked: e.target.checked })} />
                Đã check
              </label>
            </div>
          </Card>
          </motion.div>
        )
      })}
      <motion.div variants={item}>
      <Card padding="sm" className="space-y-1">
        <p className="text-sm font-semibold">Tổng {totals.count} đơn</p>
        <dl className="space-y-1">
          <Line label="Tổng đơn"><MoneyText value={totals.orderTotal} /></Line>
          <Line label="Cọc ròng (Ny nhận)" cue="ny"><MoneyText value={totals.netDeposit} /></Line>
          <Line label="COD" cue="hieu"><MoneyText value={totals.cod} /></Line>
          <Line label="Thu về app (Hiếu nhận)" strong cue="hieu"><MoneyText value={totals.appReceive} /></Line>
        </dl>
      </Card>
      </motion.div>
    </motion.div>
  )
}

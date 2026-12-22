import MaterialIcon from '../../../../components/common/MaterialIcon'
import { AnimatedNumber, Button, Card, formatVnd } from '../../../../components/ui'
import { cx } from '../../../../components/ui/cx'

function Row({ label, value, strong, tone, hint }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className={cx('text-body', strong ? 'font-semibold text-on-surface' : 'text-warm-700')}>
        {label}
        {hint ? <span className="ml-1 text-caption text-warm-500">{hint}</span> : null}
      </dt>
      <dd className={cx('text-right', strong ? 'text-title-sm font-semibold text-on-surface' : 'text-body text-on-surface', tone)}>
        <AnimatedNumber value={value} format={(amount) => formatVnd(amount)} duration={0.45} />
      </dd>
    </div>
  )
}

/** Cảnh báo mềm — chỉ nhắc, không chặn lưu. */
export function summaryHints({ customerName, itemCount, trackingDuplicate }) {
  const hints = []
  if (!String(customerName || '').trim()) hints.push('Chưa nhập tên khách')
  if (!itemCount) hints.push('Chưa có sản phẩm')
  if (trackingDuplicate) hints.push('Mã vận đơn bị trùng')
  return hints
}

/** Tóm tắt tiền đơn đang soạn: sản phẩm, y/c thêm, ship, cọc, COD, thu về app. */
function OrderSummary({ totals, itemCount, hints = [], children, className }) {
  const refund = totals.codAmount < 0
  return (
    <Card className={className} padding="md">
      <h2 className="text-title-sm font-semibold text-on-surface">Tóm tắt đơn</h2>
      <p className="text-dense text-warm-600">{itemCount ? `${itemCount} mặt hàng` : 'Chưa có sản phẩm'}</p>
      <dl className="mt-2 divide-y divide-line">
        <Row label="Tổng sản phẩm" value={totals.productsTotal} />
        <Row label="Yêu cầu thêm" value={totals.addOnAmount} />
        <Row label="Ship báo khách" value={totals.shippingFee} />
        <Row label="Cọc / CK" value={-totals.deposit} />
        {totals.incidentalAmount ? <Row label="Phát sinh" value={totals.incidentalAmount} /> : null}
        <Row label={refund ? 'Hoàn khách' : 'COD thu hộ'} value={totals.codAmount} strong tone={refund ? 'text-danger' : undefined} />
        <Row label="Thu về app" value={totals.appReceive} hint={totals.actualShippingFee ? `sau ship thực ${formatVnd(totals.actualShippingFee)}` : undefined} />
      </dl>
      {hints.length ? (
        <ul className="mt-3 space-y-1" aria-label="Cần kiểm tra">
          {hints.map((hint) => (
            <li key={hint} className="flex items-center gap-1.5 text-dense text-warning">
              <MaterialIcon name="info" className="text-[1rem]" />
              {hint}
            </li>
          ))}
        </ul>
      ) : null}
      {children ? <div className="mt-4 space-y-2">{children}</div> : null}
    </Card>
  )
}

export function SummaryBarActions({ isSubmitting, intent, formId = 'admin-create-order', compact = false }) {
  return (
    <>
      <Button type="submit" form={formId} name="intent" value="save" variant="secondary" size="lg" block loading={isSubmitting && intent === 'save'} disabled={isSubmitting}>Lưu đơn</Button>
      <Button type="submit" form={formId} name="intent" value="vtp" size="lg" block icon="local_shipping" loading={isSubmitting && intent === 'vtp'} disabled={isSubmitting}>{compact ? 'Lưu & lên VTP' : 'Lưu & lên đơn VTP'}</Button>
    </>
  )
}

export default OrderSummary

import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Button, Badge, useToast } from '../../../components/ui'
import { springs } from '../../../lib/motion'
import { buildCustomerOrderSummary } from '../../../utils/customerOrderSummary'
import { buildUnifiedManageItems } from '../../../utils/buildUnifiedManageItems'
import { copyText } from '../../../utils/copyText'
import { getInvoiceCode } from '../../../utils/invoiceCode'

/** Màn sau khi lưu đơn: sao chép xác nhận, mở đơn, lên đơn VTP, tạo đơn khác. */
function CreateOrderSuccess({ request, onCreateAnother, onBook, compact = false }) {
  const toast = useToast()
  const booked = Boolean(request.shippingTrackingCode) || ['booking', 'booked'].includes(request.shippingStatus)

  async function handleCopyConfirmation() {
    const order = buildUnifiedManageItems([request])[0]
    if (!order) return toast.error('Không tạo được nội dung xác nhận đơn')
    if (await copyText(buildCustomerOrderSummary(order))) return toast.success('Đã sao chép xác nhận đơn')
    return toast.error('Không sao chép được', { description: 'Kiểm tra quyền clipboard của trình duyệt.' })
  }

  return (
    <div className={compact ? 'p-1' : 'p-2'}>
      <div className="text-center">
        <motion.span
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={springs.pop}
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success"
        >
          <MaterialIcon name="check_circle" className="text-[2.2rem]" filled />
        </motion.span>
        <h2 className="mt-3 text-title font-semibold text-on-surface">Đã tạo đơn</h2>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-2 text-body text-warm-700">
          <span className="rounded-item bg-warm-100 px-2 py-0.5 font-num font-semibold text-on-surface">{getInvoiceCode(request)}</span>
          {booked ? <Badge tone="info" dot>{request.shippingTrackingCode ? `Mã VTP ${request.shippingTrackingCode}` : 'Đã lên đơn VTP'}</Badge> : null}
        </p>
        <p className="mt-1 text-body text-warm-700">
          <span className="font-medium text-on-surface">{request.customerName}</span>
          {request.customerPhone ? ` · ${request.customerPhone}` : ''}
        </p>
      </div>

      <div className="mt-6 grid gap-2">
        {!booked && onBook ? <Button size="lg" icon="local_shipping" onClick={onBook}>Lên đơn VTP</Button> : null}
        <Button variant="secondary" size="lg" icon="content_copy" onClick={() => void handleCopyConfirmation()}>Sao chép xác nhận đơn</Button>
        <div className="grid grid-cols-2 gap-2">
          <Button as={Link} to={`/admin/orders/${request.id}`} variant="secondary" size="lg" icon="receipt_long">Mở đơn</Button>
          <Button variant={booked || !onBook ? 'primary' : 'secondary'} size="lg" icon="add" onClick={onCreateAnother}>Tạo đơn khác</Button>
        </div>
      </div>
    </div>
  )
}

export default CreateOrderSuccess

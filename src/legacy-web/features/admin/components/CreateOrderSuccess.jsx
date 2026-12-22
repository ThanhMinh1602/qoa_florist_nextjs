import { useState } from 'react'
import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Button } from '../../../components/ui'
import { buildCustomerOrderSummary } from '../../../utils/customerOrderSummary'
import { buildUnifiedManageItems } from '../../../utils/buildUnifiedManageItems'
import { getInvoiceCode } from '../../../utils/invoiceCode'

function CreateOrderSuccess({ request, onCreateAnother, compact = false }) {
  const [copyFeedback, setCopyFeedback] = useState('')

  async function handleCopyConfirmation() {
    const order = buildUnifiedManageItems([request])[0]
    if (!order) {
      setCopyFeedback('Không thể tạo nội dung xác nhận đơn.')
      return
    }

    const content = buildCustomerOrderSummary(order)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(content)
      setCopyFeedback('Đã sao chép thông tin xác nhận đơn.')
    } catch {
      const area = document.createElement('textarea')
      let copied = false
      try {
        area.value = content
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.left = '-9999px'
        document.body.appendChild(area)
        area.select()
        copied = document.execCommand('copy')
      } catch {
        // Trình duyệt có thể chặn thao tác sao chép dự phòng.
      } finally {
        area.remove()
      }
      setCopyFeedback(copied
        ? 'Đã sao chép thông tin xác nhận đơn.'
        : 'Không thể sao chép. Vui lòng kiểm tra quyền truy cập clipboard.')
    }
  }

  return (
    <div className={compact ? 'p-1' : 'p-2'}>
      <div className="text-center">
        <MaterialIcon name="check_circle" className="text-5xl text-success" filled />
        <h2 className="mt-3 font-display text-xl text-on-surface">Đã lên đơn thành công</h2>

        <p className="mt-2 text-sm text-on-surface-variant">
          Mã hóa đơn{' '}
          <span className="rounded-md bg-surface-container px-2 py-0.5 font-mono text-sm font-semibold tracking-wide text-on-surface">
            {getInvoiceCode(request)}
          </span>
        </p>
        <p className="mt-1 text-sm text-on-surface-variant">
          Khách: <span className="font-medium text-on-surface">{request.customerName}</span>
          {request.customerPhone ? ` · ${request.customerPhone}` : ''}
        </p>
      </div>

      <div className={['mt-6 grid gap-2', compact ? 'grid-cols-1' : 'md:grid-cols-2'].join(' ')}>
        <Button variant="secondary" size="lg" icon="content_copy" onClick={() => void handleCopyConfirmation()} className={compact ? '' : 'md:col-span-2'}>
          Sao chép thông tin xác nhận đơn
        </Button>
        <Button as={Link} to={`/admin/manage?highlight=${request.id}`} variant="secondary" size="lg">
          Xem trong Đơn hàng
        </Button>
        <Button size="lg" onClick={onCreateAnother}>
          Lên đơn khác
        </Button>
      </div>
      {copyFeedback ? <p role="status" className="mt-3 text-center text-sm text-primary">{copyFeedback}</p> : null}
    </div>
  )
}

export default CreateOrderSuccess

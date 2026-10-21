import { useState } from 'react'
import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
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
    <div
      className={[
        'rounded-2xl border border-emerald-100 bg-surface-container-lowest shadow-sm shadow-emerald-50',
        compact ? 'p-4' : 'p-6',
      ].join(' ')}
    >
      <div className="text-center">
        <MaterialIcon name="check_circle" className="text-4xl text-emerald-500" filled />
        <h3 className="mt-3 text-xl font-semibold text-on-surface">Đã lên đơn thành công</h3>

        <p className="mt-2 text-sm text-on-surface-variant">
          Mã hóa đơn{' '}
          <span className="rounded-md bg-surface-container px-2 py-0.5 font-mono text-sm font-bold tracking-wide text-on-surface">
            {getInvoiceCode(request)}
          </span>
        </p>
        <p className="mt-1 text-sm text-on-surface-variant">
          Khách: <span className="font-medium text-on-surface">{request.customerName}</span>
          {request.customerPhone ? ` · ${request.customerPhone}` : ''}
        </p>
      </div>

      <div className={['mt-5 grid gap-2', compact ? 'grid-cols-1' : 'md:grid-cols-2'].join(' ')}>
        <button
          type="button"
          onClick={() => void handleCopyConfirmation()}
          className={['inline-flex items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary transition hover:bg-primary/15', compact ? '' : 'md:col-span-2'].join(' ')}
        >
          <MaterialIcon name="content_copy" className="text-lg" />
          Sao chép thông tin xác nhận đơn
        </button>
        <Link
          to={`/admin/manage?highlight=${request.id}`}
          className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-4 py-3 text-center text-sm font-medium text-primary transition hover:bg-surface-container-low"
        >
          Xem trong Đơn hàng
        </Link>
        <button
          type="button"
          onClick={onCreateAnother}
          className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-container"
        >
          Lên đơn khác
        </button>
      </div>
      {copyFeedback ? <p role="status" className="mt-3 text-center text-sm text-primary">{copyFeedback}</p> : null}
    </div>
  )
}

export default CreateOrderSuccess

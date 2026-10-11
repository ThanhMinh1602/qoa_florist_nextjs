import { useRef, useState } from 'react'
import { useDialog } from '../../../context/DialogContext'
import { exportElementToPdf } from '../../../utils/exportRequestPdf'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import MaterialIcon from '../../../components/common/MaterialIcon'
import RequestPrintSheet from './RequestPrintSheet'

function RequestExportButton({ request }) {
  const { alert } = useDialog()
  const printRef = useRef(null)
  const [isExporting, setIsExporting] = useState(false)

  async function handleExport() {
    setIsExporting(true)

    try {
      await new Promise((resolve) => window.setTimeout(resolve, 150))
      await exportElementToPdf(printRef.current, `qoa-vc-${getInvoiceCode(request)}.pdf`)
    } catch (err) {
      await alert({
        title: 'Xuất PDF thất bại',
        message: err.message || 'Không thể xuất PDF.',
        variant: 'error',
      })
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <>
      <RequestPrintSheet ref={printRef} request={request} />
      <button
        type="button"
        onClick={handleExport}
        disabled={isExporting}
        className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/35 bg-white px-3 py-2 text-xs font-semibold text-primary transition hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60"
      >
        <MaterialIcon name="description" className="text-base text-secondary" />
        {isExporting ? 'Đang xuất...' : 'Xuất hóa đơn VC'}
      </button>
    </>
  )
}

export default RequestExportButton

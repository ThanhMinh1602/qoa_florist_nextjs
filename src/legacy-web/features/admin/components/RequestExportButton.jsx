import { useRef, useState } from 'react'
import { useDialog } from '../../../context/DialogContext'
import { exportElementToPdf } from '../../../utils/exportRequestPdf'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { Button } from '../../../components/ui'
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
      <Button variant="secondary" icon="description" onClick={handleExport} loading={isExporting}>
        {isExporting ? 'Đang xuất...' : 'Xuất hóa đơn VC'}
      </Button>
    </>
  )
}

export default RequestExportButton

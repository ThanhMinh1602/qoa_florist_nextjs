import { useRef, useState } from 'react'
import { Button, Modal, MoneyText, StatusBadge, Table, Td, Th, Tr } from '../../../components/ui'
import { importVtpRowsApi } from '../../../api/vtpApi'
import { parseVtpExportRows } from '../../../../lib/vtp/excel'

/**
 * Nhập file «Quản lý vận đơn → Xuất Excel» của viettelpost.vn: khớp theo mã vận đơn,
 * xem trước rồi cập nhật trạng thái giao, ship thực tế, cảnh báo lệch COD.
 */
function VtpImportDialog({ open, onClose, onApplied }) {
  const inputRef = useRef(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState([])
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const reset = () => {
    setFileName(''); setRows([]); setPreview(null); setError(''); setResult(null)
    if (inputRef.current) inputRef.current.value = ''
  }
  const close = () => { reset(); onClose?.() }

  const onFile = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    reset()
    setFileName(file.name)
    setBusy(true)
    try {
      const XLSX = await import('xlsx')
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
      const sheet = wb.Sheets[wb.SheetNames[0]]
      const parsed = parseVtpExportRows(XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' }))
      if (parsed.error) throw new Error(parsed.error)
      if (!parsed.rows.length) throw new Error('File không có vận đơn nào.')
      setRows(parsed.rows)
      const res = await importVtpRowsApi(parsed.rows, false)
      setPreview(res.data?.preview || [])
    } catch (err) {
      setError(err.message || 'Không đọc được file.')
    } finally {
      setBusy(false)
    }
  }

  const apply = async () => {
    setBusy(true)
    setError('')
    try {
      const res = await importVtpRowsApi(rows, true)
      setResult(res.data)
      setPreview(res.data?.preview || preview)
      onApplied?.()
    } catch (err) {
      setError(err.message || 'Cập nhật thất bại.')
    } finally {
      setBusy(false)
    }
  }

  const matched = preview?.filter((p) => p.matched) || []
  const changing = matched.filter((p) => Object.keys(p.changes || {}).length)
  const mismatches = matched.filter((p) => p.codMismatch)
  const unmatched = (preview?.length || 0) - matched.length

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      title="Nhập trạng thái từ Viettel Post"
      description="viettelpost.vn → Quản lý vận đơn → Xuất Excel, rồi chọn file đó ở đây. Đơn được khớp theo mã vận đơn."
      footer={
        <>
          <Button variant="secondary" onClick={close}>{result ? 'Đóng' : 'Huỷ'}</Button>
          {!result ? (
            <Button icon="sync" loading={busy && Boolean(preview)} disabled={!changing.length || busy} onClick={apply}>
              Cập nhật {changing.length} đơn
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input ref={inputRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={onFile} />
          <Button variant="secondary" icon="upload_file" loading={busy && !preview} onClick={() => inputRef.current?.click()}>
            {fileName ? 'Chọn file khác' : 'Chọn file Excel VTP'}
          </Button>
          {fileName ? <span className="min-w-0 truncate text-sm text-on-surface-variant">{fileName}</span> : null}
        </div>

        {error ? <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}

        {result ? (
          <p role="status" className="rounded-xl bg-success-soft px-3 py-2 text-sm text-success">
            Đã cập nhật {result.applied} đơn{result.duplicates ? ` · ${result.duplicates} dòng đã nhập trước đó, bỏ qua` : ''}.
          </p>
        ) : null}

        {preview ? (
          <>
            <p className="text-sm text-on-surface-variant">
              {preview.length} vận đơn · khớp {matched.length} đơn · đổi trạng thái/ship {changing.length}
              {mismatches.length ? ` · ${mismatches.length} lệch COD` : ''}
              {unmatched ? ` · ${unmatched} chưa có trên web` : ''}
            </p>
            <Table dense maxHeight="55dvh">
              <thead>
                <tr>
                  <Th>Mã vận đơn</Th>
                  <Th>Đơn</Th>
                  <Th>Trạng thái VTP</Th>
                  <Th>Thay đổi</Th>
                  <Th numeric>COD VTP</Th>
                  <Th numeric>COD đơn</Th>
                  <Th>Đối soát COD</Th>
                </tr>
              </thead>
              <tbody>
                {preview.map((p) => (
                  <Tr key={p.orderNumber}>
                    <Td className="font-mono text-xs">{p.orderNumber}</Td>
                    <Td>{p.matched ? <span className="whitespace-nowrap">{p.invoiceCode}<br /><span className="text-xs text-on-surface-variant">{p.customerName}</span></span> : <span className="text-xs text-outline">Chưa có trên web</span>}</Td>
                    <Td>
                      {p.statusLabel}
                      {p.reason ? <p className="max-w-56 text-xs text-on-surface-variant">{p.reason}</p> : null}
                      {p.unknownStatus && p.matched ? <p className="text-xs text-warning">Chưa nhận diện được trạng thái</p> : null}
                    </Td>
                    <Td>
                      {p.changes?.shippingStatus ? (
                        <span className="inline-flex items-center gap-1">
                          <StatusBadge kind="shipping" value={p.changes.shippingStatus.from} />→<StatusBadge kind="shipping" value={p.changes.shippingStatus.to} />
                        </span>
                      ) : null}
                      {p.changes?.actualShippingFee ? <p className="text-xs text-on-surface-variant">Ship thực tế: <MoneyText value={p.changes.actualShippingFee.to} /></p> : null}
                      {p.matched && !Object.keys(p.changes || {}).length ? <span className="whitespace-nowrap text-xs text-outline">Không đổi</span> : null}
                    </Td>
                    <Td numeric className={p.codMismatch ? 'text-danger' : ''}>{p.codReported == null ? '—' : <MoneyText value={p.codReported} />}</Td>
                    <Td numeric>{p.matched ? <MoneyText value={p.codExpected} /> : '—'}</Td>
                    <Td className="text-xs">{p.codReconcile || '—'}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </>
        ) : null}
      </div>
    </Modal>
  )
}

export default VtpImportDialog

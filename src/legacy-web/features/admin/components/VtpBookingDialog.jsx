import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Modal, MoneyText, Select } from '../../../components/ui'
import { createVtpOrdersApi, fetchVtpSettingsApi } from '../../../api/vtpApi'

/**
 * Hộp thoại lên đơn VTP: kiểm tra trước (validateOnly) → xác nhận → kết quả.
 * mode: 'confirm' (Lên đơn, duyệt luôn) | 'draft' (Lên đơn nháp).
 */
function VtpBookingDialog({ open, orderIds, mode, onClose, onDone }) {
  const [settings, setSettings] = useState(null)
  const [senderId, setSenderId] = useState('')
  const [checks, setChecks] = useState(null)
  const [results, setResults] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ids = orderIds.join(',')

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setChecks(null); setResults(null); setError('')
    ;(async () => {
      try {
        const { data } = await fetchVtpSettingsApi()
        if (cancelled) return
        setSettings(data)
        setSenderId(data.defaultSenderId || data.senders?.[0]?.id || '')
      } catch (err) {
        if (!cancelled) setError(err.message || 'Không tải được cài đặt VTP.')
      }
    })()
    return () => { cancelled = true }
  }, [open, ids])

  const noSender = settings && !settings.senders?.length

  useEffect(() => {
    if (!open || !settings || noSender) return undefined
    let cancelled = false
    createVtpOrdersApi({ orderIds, mode, senderId, validateOnly: true })
      .then(({ data }) => { if (!cancelled) setChecks(data) })
      .catch((err) => { if (!cancelled) setError(err.message || 'Không kiểm tra được đơn.') })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, settings, senderId, noSender])

  const validCount = checks?.filter((c) => c.ok).length || 0
  const label = mode === 'draft' ? 'Lên đơn nháp' : 'Lên đơn'

  async function submit() {
    setBusy(true); setError('')
    try {
      const okIds = checks.filter((c) => c.ok).map((c) => c.orderId)
      const { data } = await createVtpOrdersApi({ orderIds: okIds, mode, senderId })
      setResults(data)
      onDone?.()
    } catch (err) {
      setError(err.message || 'Lên đơn thất bại.')
    } finally {
      setBusy(false)
    }
  }

  const footer = results ? (
    <Button onClick={onClose}>Đóng</Button>
  ) : (
    <>
      <Button variant="secondary" onClick={onClose} disabled={busy}>Hủy</Button>
      <Button loading={busy} disabled={!validCount || busy} onClick={() => void submit()}>
        {label} {validCount} đơn
      </Button>
    </>
  )

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={`${label} Viettel Post`} size="lg" footer={footer}
      description={mode === 'draft' ? 'Tạo đơn nháp trên VTP, duyệt sau.' : 'Tạo đơn và duyệt ngay trên VTP (trừ kho).'}>
      {error ? <p className="mb-3 text-sm text-danger" role="alert">{error}</p> : null}
      {noSender ? (
        <p className="text-sm">Chưa có người gửi. <Link className="font-semibold text-primary underline" to="/admin/settings/viettel-post">Mở cài đặt Viettel Post</Link></p>
      ) : null}
      {settings && !noSender && settings.senders.length > 1 && !results ? (
        <Select label="Người gửi" value={senderId} onChange={(e) => setSenderId(e.target.value)}
          options={settings.senders.map((s) => ({ value: s.id, label: s.label || s.name }))} className="mb-3" />
      ) : null}
      {!results && !checks && !error && !noSender ? <p className="text-sm text-on-surface-variant">Đang kiểm tra đơn…</p> : null}
      {!results && checks ? (
        <ul className="divide-y divide-line">
          {checks.map((c) => (
            <li key={c.orderId} className="py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{c.invoiceCode || c.orderId}</span>
                {c.summary ? <span className="tabular-nums text-on-surface-variant">COD <MoneyText value={c.summary.cod} /></span> : null}
              </div>
              {c.summary ? <p className="text-on-surface-variant">{c.summary.receiver} · {c.summary.phone} · {c.summary.address}</p> : null}
              {c.errors?.map((m) => <p key={m} className="text-danger">• {m}</p>)}
              {c.warnings?.map((m) => <p key={m} className="text-warning">• {m}</p>)}
            </li>
          ))}
        </ul>
      ) : null}
      {results ? (
        <ul className="divide-y divide-line">
          {results.map((r) => (
            <li key={r.orderId} className="py-2 text-sm">
              <span className="font-semibold">{r.invoiceCode || r.orderId}</span>{' '}
              {r.ok ? <span className="text-success">Mã VTP {r.trackingCode}{r.fee ? ` · cước ${r.fee.toLocaleString('vi-VN')}₫` : ''}</span> : <span className="text-danger">{r.message}</span>}
              {r.ok && r.message ? <p className="text-warning">{r.message}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </Modal>
  )
}

export default VtpBookingDialog

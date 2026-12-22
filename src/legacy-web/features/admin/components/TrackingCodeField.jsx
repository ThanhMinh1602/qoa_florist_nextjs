import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ImeInput } from '../../../components/common/ImeTextField'
import { checkTrackingDuplicatesApi } from '../../../api/customRequestsApi'
import { normalizeTrackingCode } from '../../../utils/trackingCode'

function TrackingCodeField({
  value = '',
  onChange,
  excludeId = '',
  className = '',
  labelClassName = 'mb-1 block text-[13px] font-medium text-on-surface-variant',
  label = 'Mã vận đơn',
  placeholder = 'vd: GHN123…',
  onDuplicateChange,
}) {
  const [duplicates, setDuplicates] = useState([])
  const [checking, setChecking] = useState(false)
  const [verifiedUnique, setVerifiedUnique] = useState(false)
  const requestIdRef = useRef(0)
  const onDuplicateChangeRef = useRef(onDuplicateChange)
  onDuplicateChangeRef.current = onDuplicateChange

  async function runCheck(rawCode) {
    const code = normalizeTrackingCode(rawCode)
    const requestId = ++requestIdRef.current

    if (!code) {
      setDuplicates([])
      setVerifiedUnique(false)
      setChecking(false)
      onDuplicateChangeRef.current?.(false, [])
      return
    }

    setChecking(true)
    setVerifiedUnique(false)
    try {
      const result = await checkTrackingDuplicatesApi(code, { excludeId })
      if (requestId !== requestIdRef.current) return
      const list = Array.isArray(result?.data) ? result.data : []
      setDuplicates(list)
      setVerifiedUnique(list.length === 0)
      onDuplicateChangeRef.current?.(list.length > 0, list)
    } catch {
      if (requestId !== requestIdRef.current) return
      setDuplicates([])
      setVerifiedUnique(false)
      onDuplicateChangeRef.current?.(false, [])
    } finally {
      if (requestId === requestIdRef.current) setChecking(false)
    }
  }

  useEffect(() => {
    const code = normalizeTrackingCode(value)
    if (!code) {
      setDuplicates([])
      setVerifiedUnique(false)
      setChecking(false)
      onDuplicateChangeRef.current?.(false, [])
      return undefined
    }

    const timer = window.setTimeout(() => {
      void runCheck(code)
    }, 400)

    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- check on value/excludeId only
  }, [value, excludeId])

  const hasDuplicate = duplicates.length > 0
  const isAvailable = !checking && verifiedUnique && Boolean(normalizeTrackingCode(value))

  return (
    <label className="block">
      <span className={labelClassName}>{label}</span>
      <ImeInput
        type="text"
        inputMode="text"
        autoComplete="off"
        spellCheck={false}
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => {
          const next = normalizeTrackingCode(event.target.value)
          if (next !== (value || '')) onChange(next)
          void runCheck(next)
        }}
        className={`${className} font-mono ${
          hasDuplicate
            ? '!border-danger !bg-danger-soft !text-danger focus:!border-danger focus:!ring-danger/15'
            : isAvailable
              ? '!border-success !bg-success-soft !text-success focus:!border-success focus:!ring-success/15'
              : ''
        }`}
        placeholder={placeholder}
        aria-invalid={hasDuplicate}
      />
      {checking ? (
        <p className="mt-1 text-xs text-outline" role="status">Đang kiểm tra mã vận đơn…</p>
      ) : null}
      {!checking && isAvailable ? (
        <p className="mt-1 text-xs font-medium text-success" role="status">Mã vận đơn hợp lệ</p>
      ) : null}
      {!checking && hasDuplicate ? (
        <div className="mt-1.5 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] text-danger" role="alert">
          <p className="font-semibold">Mã vận đơn bị trùng — không thể dùng mã này</p>
          <ul className="mt-1 space-y-0.5">
            {duplicates.slice(0, 3).map((order) => (
              <li key={order.id}>
                <Link
                  to={`/admin/orders/${order.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline underline-offset-2 hover:opacity-80"
                >
                  {order.invoiceCode || order.id}
                </Link>
                {order.customerName ? (
                  <span className="text-danger/80"> — {order.customerName}</span>
                ) : null}
              </li>
            ))}
          </ul>
          {duplicates.length > 3 ? (
            <p className="mt-0.5 text-danger/70">…và {duplicates.length - 3} đơn nữa</p>
          ) : null}
        </div>
      ) : null}
    </label>
  )
}

export default TrackingCodeField

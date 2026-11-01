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
  labelClassName = 'mb-0.5 block text-[11px] font-medium text-on-surface-variant',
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
            ? '!border-red-500 !bg-red-50 !text-red-700 focus:!border-red-500 focus:!ring-red-200'
            : isAvailable
              ? '!border-emerald-500 !bg-emerald-50 !text-emerald-800 focus:!border-emerald-500 focus:!ring-emerald-200'
              : ''
        }`}
        placeholder={placeholder}
        aria-invalid={hasDuplicate}
      />
      {checking ? (
        <p className="mt-1 text-[11px] font-medium text-outline">Đang kiểm tra mã vận đơn…</p>
      ) : null}
      {!checking && isAvailable ? (
        <p className="mt-1 text-[11px] font-semibold text-emerald-700">Mã vận đơn hợp lệ</p>
      ) : null}
      {!checking && hasDuplicate ? (
        <div className="mt-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-800">
          <p className="font-semibold">Mã vận đơn bị trùng — không thể dùng mã này</p>
          <ul className="mt-1 space-y-0.5">
            {duplicates.slice(0, 3).map((order) => (
              <li key={order.id}>
                <Link
                  to={`/admin/orders/${order.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline underline-offset-2 hover:text-red-600"
                >
                  {order.invoiceCode || order.id}
                </Link>
                {order.customerName ? (
                  <span className="text-red-700/80"> — {order.customerName}</span>
                ) : null}
              </li>
            ))}
          </ul>
          {duplicates.length > 3 ? (
            <p className="mt-0.5 text-red-700/70">…và {duplicates.length - 3} đơn nữa</p>
          ) : null}
        </div>
      ) : null}
    </label>
  )
}

export default TrackingCodeField

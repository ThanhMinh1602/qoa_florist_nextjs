import { useEffect, useState } from 'react'
import { fetchVtpEventsApi } from '../../../api/vtpApi'
import { formatMoney } from '../../../utils/money'

function fmt(value) {
  const d = new Date(value)
  const p = (n) => String(n).padStart(2, '0')
  // Hiển thị theo giờ VN (UTC+7) bất kể múi giờ máy.
  const v = new Date(d.getTime() + 7 * 3600_000)
  return `${p(v.getUTCDate())}/${p(v.getUTCMonth() + 1)} ${p(v.getUTCHours())}:${p(v.getUTCMinutes())}`
}

export default function VtpTimeline({ orderId, trackingCode }) {
  const [data, setData] = useState(null)

  useEffect(() => {
    if (!orderId || !trackingCode) return undefined
    let alive = true
    fetchVtpEventsApi(orderId).then((res) => alive && setData(res)).catch(() => alive && setData(null))
    return () => { alive = false }
  }, [orderId, trackingCode])

  if (!trackingCode || !data?.events?.length) return null
  return (
    <section className="rounded-xl bg-surface-container-lowest p-3 text-sm text-on-surface">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-medium">Hành trình Viettel Post</span>
        {data.codMismatch && (
          <span className="rounded-full bg-error-container px-2 py-0.5 text-[11px] font-medium text-on-error-container">
            COD lệch: VTP {formatMoney(data.codMismatch.reported)} / đơn {formatMoney(data.codMismatch.expected)}
          </span>
        )}
      </div>
      <ol className="space-y-2 border-l border-outline-variant/40 pl-3">
        {data.events.map((e, i) => (
          <li key={`${e.statusCode}-${e.statusDate}-${i}`} className="relative">
            <span className={`absolute -left-[17px] top-1.5 h-2 w-2 rounded-full ${i === 0 ? 'bg-primary' : 'bg-outline-variant'}`} />
            <div className="flex justify-between gap-2">
              <span className={i === 0 ? 'font-medium' : ''}>{e.label}</span>
              <span className="shrink-0 text-xs text-on-surface-variant">{fmt(e.statusDate)}</span>
            </div>
            {(e.location || e.reason || e.note) && (
              <div className="text-xs text-on-surface-variant">
                {[e.location, e.reason, e.note].filter(Boolean).join(' · ')}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

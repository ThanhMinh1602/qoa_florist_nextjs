import { useEffect, useState } from 'react'
import { fetchVtpEventsApi } from '../../../api/vtpApi'
import { Badge } from '../../../components/ui'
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
    <section className="rounded-panel border border-line bg-surface-container-lowest p-3 text-body text-on-surface">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-medium">Hành trình Viettel Post</span>
        {data.codMismatch && (
          <Badge tone="danger">
            COD lệch: VTP {formatMoney(data.codMismatch.reported)} / đơn {formatMoney(data.codMismatch.expected)}
          </Badge>
        )}
      </div>
      <ol className="space-y-2.5 border-l border-line-strong pl-3">
        {data.events.map((e, i) => (
          <li key={`${e.statusCode}-${e.statusDate}-${i}`} className="relative">
            <span className={`absolute -left-[17px] top-1.5 h-2 w-2 rounded-full ${i === 0 ? 'bg-accent' : 'bg-warm-400'}`} />
            <div className="flex justify-between gap-2">
              <span className={i === 0 ? 'font-medium' : ''}>{e.label}</span>
              <span className="shrink-0 font-num text-caption text-warm-600">{fmt(e.statusDate)}</span>
            </div>
            {(e.location || e.reason || e.note) && (
              <div className="text-dense text-warm-600">
                {[e.location, e.reason, e.note].filter(Boolean).join(' · ')}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

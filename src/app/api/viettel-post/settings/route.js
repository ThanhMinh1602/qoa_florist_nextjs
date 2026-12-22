import { randomUUID } from 'node:crypto'
import { VtpSettings } from '../../../../legacy-api/models/VtpSettings.js'
import { getVtpSettings } from '../../../../lib/vtp/booking.js'
import { requireAdmin } from '../../../../lib/vtp/adminRoute.js'
import { normalizeVnPhone } from '../../../../lib/vtp/orderPayload.js'

export const runtime = 'nodejs'

export async function GET(request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  return Response.json({ success: true, data: await getVtpSettings() })
}

const str = (v, max = 150) => String(v ?? '').trim().slice(0, max)

export async function PUT(request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const b = await request.json().catch(() => null)
  if (!b || typeof b !== 'object') return Response.json({ success: false, message: 'Dữ liệu không hợp lệ.' }, { status: 400 })

  const senders = []
  for (const s of Array.isArray(b.senders) ? b.senders.slice(0, 20) : []) {
    const phone = normalizeVnPhone(s.phone)
    const address = str(s.address)
    if (!str(s.name) || !phone || !address) return Response.json({ success: false, message: 'Mỗi người gửi cần tên, SĐT hợp lệ và địa chỉ.' }, { status: 400 })
    if (Buffer.byteLength(address) > 150) return Response.json({ success: false, message: 'Địa chỉ người gửi tối đa 150 byte.' }, { status: 400 })
    const n = (v) => Math.max(0, Math.trunc(Number(v)) || 0)
    senders.push({
      id: str(s.id, 64) || randomUUID(), label: str(s.label, 60), name: str(s.name, 100), phone, address,
      groupaddressId: n(s.groupaddressId), cusId: n(s.cusId), provinceId: n(s.provinceId), districtId: n(s.districtId), wardsId: n(s.wardsId),
    })
  }
  const codPayment = Number(b.codPayment)
  const weight = Number(b.defaultWeightGram)
  if (![1, 2, 3, 4].includes(codPayment)) return Response.json({ success: false, message: 'Kiểu thu hộ phải là 1–4.' }, { status: 400 })
  if (!(weight >= 1 && weight <= 100000)) return Response.json({ success: false, message: 'Khối lượng không hợp lệ.' }, { status: 400 })
  if (!['A5', 'A6', 'A7'].includes(b.labelSize)) return Response.json({ success: false, message: 'Khổ tem phải là A5, A6 hoặc A7.' }, { status: 400 })

  const doc = {
    senders,
    defaultSenderId: senders.some((s) => s.id === b.defaultSenderId) ? b.defaultSenderId : senders[0]?.id || '',
    service: str(b.service, 30) || 'VSL7',
    serviceAdd: str(b.serviceAdd, 100),
    defaultWeightGram: Math.round(weight),
    codPayment,
    defaultNote: str(b.defaultNote),
    labelSize: b.labelSize,
    showPostage: b.showPostage !== false,
  }
  await VtpSettings.updateOne({ _id: 'default' }, { $set: doc }, { upsert: true })
  return Response.json({ success: true, data: doc })
}

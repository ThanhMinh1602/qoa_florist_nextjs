import { connectDB } from '../../../../../../lib/db/mongoose.js'
import { verifyTokenCurrent } from '../../../../../../legacy-api/services/authService.js'
import { CustomerRequest } from '../../../../../../legacy-api/models/CustomerRequest.js'
import { VtpEvent } from '../../../../../../legacy-api/models/VtpEvent.js'
import { REASON_LABELS, mapVtpStatus } from '../../../../../../lib/vtp/status.js'

export const runtime = 'nodejs'

export async function GET(request, { params }) {
  const auth = request.headers.get('authorization') || ''
  try {
    if (!auth.startsWith('Bearer ')) throw new Error('missing')
    await connectDB()
    await verifyTokenCurrent(auth.slice(7))
  } catch {
    return Response.json({ success: false, message: 'Cần đăng nhập quản trị QOA.' }, { status: 401 })
  }
  const { orderId } = await params
  await connectDB()
  const order = await CustomerRequest.findOne({ id: orderId }).select('id shippingTrackingCode codAmount').lean()
  if (!order) return Response.json({ success: false, message: 'Không tìm thấy đơn.' }, { status: 404 })

  const or = [{ orderId }]
  if (order.shippingTrackingCode) or.push({ orderNumber: order.shippingTrackingCode })
  const docs = await VtpEvent.find({ $or: or }).sort({ statusDate: -1, statusCode: -1 }).limit(200).lean()
  const events = docs.map((e) => ({
    statusCode: e.statusCode,
    label: mapVtpStatus(e.statusCode).label,
    statusName: e.statusName,
    statusDate: e.statusDate,
    location: e.location,
    note: e.note,
    reason: REASON_LABELS[e.reasonCode] || '',
    applied: e.applied,
    moneyCollection: e.moneyCollection,
    codMismatch: e.codMismatch,
  }))
  const latest = docs[0] ? { ...mapVtpStatus(docs[0].statusCode), statusCode: docs[0].statusCode } : null
  const mismatch = docs.find((e) => e.codMismatch)
  return Response.json({
    success: true,
    events,
    latest,
    codMismatch: mismatch ? { reported: mismatch.moneyCollection, expected: Number(order.codAmount) || 0 } : null,
  })
}

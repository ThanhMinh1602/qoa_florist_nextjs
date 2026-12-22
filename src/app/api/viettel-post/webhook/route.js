import { timingSafeEqual } from 'node:crypto'
import { after } from 'next/server'
import { connectDB } from '../../../../lib/db/mongoose.js'
import { VtpEvent } from '../../../../legacy-api/models/VtpEvent.js'
import { applyVtpEvent, normalizeWebhookData } from '../../../../lib/vtp/processEvent.js'

export const runtime = 'nodejs'

let warnedMissingSecret = false

function secretMatches(given) {
  const expected = Buffer.from(process.env.VTP_WEBHOOK_SECRET)
  const actual = Buffer.from(String(given ?? ''))
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export async function POST(request) {
  if (!process.env.VTP_WEBHOOK_SECRET) {
    if (!warnedMissingSecret) { warnedMissingSecret = true; console.error('[vtp] VTP_WEBHOOK_SECRET chưa cấu hình, từ chối webhook') }
    return Response.json({ success: false }, { status: 503 })
  }
  const body = await request.json().catch(() => null)
  if (!body || !secretMatches(body.TOKEN)) return Response.json({ success: false }, { status: 401 })

  const doc = normalizeWebhookData(body.DATA)
  if (!doc) return Response.json({ success: false, message: 'DATA không hợp lệ' }, { status: 400 })

  try {
    await connectDB()
    const event = await VtpEvent.create(doc)
    after(async () => {
      try { await applyVtpEvent(event) } catch (error) { console.error('[vtp] xử lý event lỗi:', error?.message) }
    })
    return Response.json({ success: true })
  } catch (error) {
    if (error?.code === 11000) return Response.json({ success: true, duplicate: true })
    console.error('[vtp] lưu event lỗi:', error?.message)
    return Response.json({ success: false }, { status: 500 }) // 5xx -> VTP gửi lại
  }
}

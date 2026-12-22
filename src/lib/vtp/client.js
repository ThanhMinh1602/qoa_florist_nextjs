import 'server-only'
import { connectDB } from '../db/mongoose.js'
import { VtpAuth } from '../../legacy-api/models/VtpEvent.js'

const base = () => (process.env.VTP_API_BASE || 'https://partner.viettelpost.vn').replace(/\/$/, '')
const HOUR = 3600_000
let mem = null // { token, expiresAt: ms }

async function login() {
  const secret = process.env.VTP_TOKEN
  if (!secret) throw new Error('VTP_TOKEN chưa được cấu hình')
  const res = await fetch(`${base()}/v2/user/LoginVTP`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: secret }),
    signal: AbortSignal.timeout(15000),
  })
  const json = await res.json().catch(() => null)
  const data = json?.data
  if (!res.ok || json?.error || !data?.token) throw new Error(`LoginVTP thất bại (HTTP ${res.status})`)
  return { token: data.token, expiresAt: Number(data.expired) || Date.now() + 24 * HOUR }
}

/** Trả { token, expiresAt(ms) }. Chỉ dùng nội bộ server, không bao giờ trả ra client/log. */
export async function getPartnerAuth({ force = false } = {}) {
  const fresh = (a) => a && a.expiresAt - HOUR > Date.now()
  if (!force && fresh(mem)) return mem
  if (!force) {
    await connectDB()
    const doc = await VtpAuth.findById('partner').lean()
    if (doc && fresh({ expiresAt: +doc.expiresAt })) return (mem = { token: doc.token, expiresAt: +doc.expiresAt })
  }
  mem = await login()
  await connectDB()
  await VtpAuth.updateOne({ _id: 'partner' }, { token: mem.token, expiresAt: new Date(mem.expiresAt) }, { upsert: true })
  return mem
}

export async function getPartnerToken() {
  return (await getPartnerAuth()).token
}

/** Gọi API đối tác; 401 -> đăng nhập lại 1 lần. */
export async function vtpFetch(path, { method = 'GET', body } = {}) {
  for (let attempt = 0; ; attempt++) {
    const { token } = await getPartnerAuth({ force: attempt > 0 })
    const res = await fetch(`${base()}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Token: token },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    })
    if (res.status === 401 && attempt === 0) continue
    return { status: res.status, json: await res.json().catch(() => null) }
  }
}

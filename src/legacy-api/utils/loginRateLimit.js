// Giới hạn đăng nhập sai trong bộ nhớ (theo IP + username). shortcut: mỗi instance serverless có map riêng, đủ chặn brute-force cơ bản; nâng lên Redis/Mongo nếu cần chặt hơn.
const MAX_FAILS = 5
const WINDOW_MS = 15 * 60 * 1000
const attempts = new Map()

export function loginKey(req, username) {
  const ip = String(req.headers?.['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || '').split(',')[0].trim()
  return `${ip}|${String(username || '').trim().toLowerCase()}`
}

/** Số giây phải chờ nếu đang bị khóa, 0 nếu được thử. */
export function loginRetryAfter(key, now = Date.now()) {
  const entry = attempts.get(key)
  if (!entry) return 0
  if (now - entry.first >= WINDOW_MS) {
    attempts.delete(key)
    return 0
  }
  return entry.count >= MAX_FAILS ? Math.ceil((entry.first + WINDOW_MS - now) / 1000) : 0
}

export function recordLoginFailure(key, now = Date.now()) {
  const entry = attempts.get(key)
  if (!entry || now - entry.first >= WINDOW_MS) attempts.set(key, { count: 1, first: now })
  else entry.count += 1
  if (attempts.size > 5000) for (const [k, v] of attempts) if (now - v.first >= WINDOW_MS) attempts.delete(k)
}

export function clearLoginFailures(key) {
  attempts.delete(key)
}

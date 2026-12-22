import test from 'node:test'
import assert from 'node:assert/strict'
import { clearLoginFailures, loginRetryAfter, recordLoginFailure } from '../src/legacy-api/utils/loginRateLimit.js'

test('khóa sau 5 lần sai, mở lại sau 15 phút, thành công xóa đếm', () => {
  const t0 = 1_000_000
  for (let i = 0; i < 4; i += 1) recordLoginFailure('k', t0)
  assert.equal(loginRetryAfter('k', t0), 0)
  recordLoginFailure('k', t0)
  assert.ok(loginRetryAfter('k', t0 + 1000) > 0)
  assert.equal(loginRetryAfter('k', t0 + 15 * 60 * 1000), 0)
  for (let i = 0; i < 5; i += 1) recordLoginFailure('j', t0)
  clearLoginFailures('j')
  assert.equal(loginRetryAfter('j', t0), 0)
})

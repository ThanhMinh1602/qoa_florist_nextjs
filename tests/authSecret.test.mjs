import assert from 'node:assert/strict'
import test from 'node:test'
import { getJwtSecret } from '../src/legacy-api/services/authService.js'

test('getJwtSecret: production không có JWT_SECRET thì throw', () => {
  const prev = { s: process.env.JWT_SECRET, e: process.env.NODE_ENV }
  delete process.env.JWT_SECRET
  process.env.NODE_ENV = 'production'
  assert.throws(() => getJwtSecret(), /JWT_SECRET/)
  process.env.JWT_SECRET = 'x'
  assert.equal(getJwtSecret(), 'x')
  process.env.NODE_ENV = 'development'
  delete process.env.JWT_SECRET
  assert.ok(getJwtSecret())
  if (prev.s) process.env.JWT_SECRET = prev.s
  process.env.NODE_ENV = prev.e
})

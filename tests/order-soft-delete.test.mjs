import assert from 'node:assert/strict'
import { after, test } from 'node:test'

process.env.JWT_SECRET = 'order-soft-delete-test-secret'

const [{ default: router }, { CustomerRequest }, { Notification }, { CashEntry }, { User }, { GoogleCalendarIntegration }, { signToken }] = await Promise.all([
  import('../src/legacy-api/routes/customRequests.js'),
  import('../src/legacy-api/models/CustomerRequest.js'),
  import('../src/legacy-api/models/Notification.js'),
  import('../src/legacy-api/models/CashEntry.js'),
  import('../src/legacy-api/models/User.js'),
  import('../src/legacy-api/models/GoogleCalendarIntegration.js'),
  import('../src/legacy-api/services/authService.js'),
])

test('single and bulk order deletion retain records but hide them from order APIs', async () => {
  const orders = new Map([
    ['old', { id: 'old', invoiceCode: 'OLD', customerName: 'Old order' }],
    ['new', { id: 'new', invoiceCode: 'NEW', customerName: 'New order', deletedAt: null }],
  ])
  const notifications = new Map([
    ['old', { referenceId: 'old', read: false }],
    ['new', { referenceId: 'new', read: false }],
  ])
  const original = {
    find: CustomerRequest.find,
    findOne: CustomerRequest.findOne,
    findOneAndUpdate: CustomerRequest.findOneAndUpdate,
    updateMany: CustomerRequest.updateMany,
    countDocuments: CustomerRequest.countDocuments,
    notificationUpdateMany: Notification.updateMany,
    integrationFindOne: GoogleCalendarIntegration.findOne,
  }
  after(() => {
    Object.assign(CustomerRequest, {
      find: original.find,
      findOne: original.findOne,
      findOneAndUpdate: original.findOneAndUpdate,
      updateMany: original.updateMany,
      countDocuments: original.countDocuments,
    })
    Notification.updateMany = original.notificationUpdateMany
    GoogleCalendarIntegration.findOne = original.integrationFindOne
  })

  const matchingOrders = (filter = {}) => [...orders.values()].filter((order) =>
    (filter.deletedAt === undefined || order.deletedAt == null) &&
    (!filter.id || (typeof filter.id === 'string' ? order.id === filter.id : filter.id.$in.includes(order.id))),
  )
  CustomerRequest.find = (filter) => {
    let skip = 0
    let limit = Infinity
    const query = {
      sort() { return this },
      skip(value) { skip = value; return this },
      limit(value) { limit = value; return this },
      async lean() { return matchingOrders(filter).slice(skip, skip + limit).map((order) => ({ ...order })) },
    }
    return query
  }
  CustomerRequest.findOne = (filter) => ({ lean: async () => matchingOrders(filter)[0] || null })
  CustomerRequest.countDocuments = async (filter) => matchingOrders(filter).length
  CustomerRequest.findOneAndUpdate = async (filter, update) => {
    const order = matchingOrders(filter)[0]
    if (!order) return null
    const before = { ...order }
    Object.assign(order, update.$set)
    return before
  }
  CustomerRequest.updateMany = async (filter, update) => {
    const matches = matchingOrders(filter)
    matches.forEach((order) => Object.assign(order, update.$set))
    return { modifiedCount: matches.length }
  }
  Notification.updateMany = async (filter, update) => {
    const ids = filter.referenceId?.$in || [filter.referenceId]
    ids.forEach((id) => {
      const notification = notifications.get(id)
      if (notification && notification.deletedAt == null) Object.assign(notification, update.$set)
    })
    return { acknowledged: true }
  }
  CashEntry.updateMany = async () => ({ acknowledged: true })
  User.findById = () => ({ select: () => ({ lean: async () => ({ tokenVersion: 0 }) }) })
  GoogleCalendarIntegration.findOne = async () => ({ notifyTimes: ['08:00'], refreshToken: '', calendarId: '' })

  const headers = { authorization: `Bearer ${signToken({ _id: 'test', username: 'admin' })}` }
  const request = async (method, path, { params = {}, query = {}, body = {} } = {}) => {
    const route = router.stack.find((layer) => layer.route?.path === path && layer.route.methods[method.toLowerCase()])?.route
    assert.ok(route, `${method} ${path} route exists`)
    const req = { headers, params, query, body }
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this },
      json(payload) { this.body = payload; return this },
    }
    for (const layer of route.stack) {
      await layer.handle(req, res, (error) => { if (error) throw error })
    }
    return { status: res.statusCode, body: res.body }
  }

  assert.equal((await request('GET', '/')).body.pagination.total, 2)
  assert.equal((await request('DELETE', '/:id', { params: { id: 'old' } })).status, 200)
  assert.ok(orders.get('old').deletedAt instanceof Date)
  assert.ok(notifications.get('old').deletedAt instanceof Date)
  assert.equal((await request('GET', '/')).body.pagination.total, 1)
  assert.equal((await request('GET', '/:id', { params: { id: 'old' } })).status, 404)
  assert.equal((await request('DELETE', '/:id', { params: { id: 'old' } })).status, 404)

  const bulk = await request('POST', '/bulk-delete', { body: { ids: ['old', 'new'] } })
  assert.equal(bulk.body.data.deletedCount, 1)
  assert.ok(orders.get('new').deletedAt instanceof Date)
  assert.ok(notifications.get('new').deletedAt instanceof Date)
  assert.equal(orders.size, 2)
  assert.equal((await request('GET', '/')).body.pagination.total, 0)
})

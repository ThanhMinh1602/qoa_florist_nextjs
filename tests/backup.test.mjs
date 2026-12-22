import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import mongoose from 'mongoose'
import { localDateKey, runDailySnapshot } from '../src/lib/backup/snapshot.js'
import { writeExcelBackup } from '../src/lib/backup/export-excel.js'
import { backupPreview, importExcelBackup, parseExcelBackup } from '../src/lib/backup/import-excel.js'

test('ngày sao lưu đổi tại 00:00 giờ Việt Nam', () => {
  assert.equal(localDateKey(new Date('2026-10-24T16:59:59Z')), '2026-10-24')
  assert.equal(localDateKey(new Date('2026-10-24T17:00:00Z')), '2026-10-25')
})

test('Excel chứa mọi collection và giữ bản ghi BSON đầy đủ', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'qoa-backup-test-'))
  const file = join(directory, 'backup.xlsx')
  const id = new mongoose.Types.ObjectId()
  const collections = {
    orders: [{ _id: id, customerName: '=HYPERLINK("bad")', createdAt: new Date('2026-10-24T12:00:00Z'), items: [{ quantity: 2 }] }],
    users: [{ _id: new mongoose.Types.ObjectId(), username: 'admin', passwordHash: 'secret-hash' }],
  }
  const sourceDb = {
    databaseName: 'qoa_source',
    listCollections: () => ({ toArray: async () => Object.keys(collections).map((name) => ({ name })) }),
    collection: (name) => ({ find: () => ({ batchSize: () => collections[name] }) }),
  }
  try {
    const summary = await writeExcelBackup(sourceDb, file)
    assert.deepEqual(summary.map(({ collection, rows }) => [collection, rows]), [['orders', 1], ['users', 1]])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(file)
    const sheet = workbook.getWorksheet('orders')
    const header = sheet.getRow(1).values
    const row = sheet.getRow(2).values
    assert.equal(row[header.indexOf('customerName')], `'=HYPERLINK("bad")`)
    const raw = JSON.parse(row[header.indexOf('__ejson')])
    assert.equal(raw._id.$oid, id.toHexString())
    assert.equal(raw.createdAt.$date.$numberLong, String(new Date('2026-10-24T12:00:00Z').getTime()))
    assert.equal(workbook.getWorksheet('users').rowCount, 2)
    assert.ok(!workbook.getWorksheet('users').getRow(1).values.includes('passwordHash'))
    assert.ok(!(workbook.getWorksheet('users').getRow(2).values.join('|')).includes('secret-hash'))

    const plan = await parseExcelBackup(await readFile(file))
    assert.equal(plan.totalRows, 1)
    assert.deepEqual(plan.skippedCollections, ['users'])
    assert.equal(plan.collections[0].documents[0]._id.toHexString(), id.toHexString())
    assert.equal(plan.collections[0].documents[0].createdAt.toISOString(), '2026-10-24T12:00:00.000Z')
    assert.deepEqual(backupPreview(plan).collections, [{ collection: 'orders', rows: 1 }])
    assert.equal(backupPreview(plan).warnings.length, 1)

    const current = new Map([[id.toHexString(), { _id: id, customerName: 'Bản hiện tại' }], ['extra', { _id: 'extra', customerName: 'Giữ lại' }]])
    let transactions = 0
    const database = {
      client: { startSession: () => ({
        async withTransaction(callback) { transactions += 1; await callback() },
        async endSession() {},
      }) },
      collection: () => ({
        async bulkWrite(operations) {
          for (const operation of operations) {
            const { replacement } = operation.replaceOne
            current.set(String(replacement._id), replacement)
          }
        },
      }),
    }
    await importExcelBackup(database, plan)
    assert.equal(transactions, 1)
    assert.equal(current.get(id.toHexString()).customerName, '=HYPERLINK("bad")')
    assert.equal(current.get('extra').customerName, 'Giữ lại')

    const info = workbook.getWorksheet('Thong tin')
    info.getRow(4).getCell(4).value = null
    info.getRow(5).getCell(4).value = null
    info.getRow(6).getCell(4).value = null
    assert.equal((await parseExcelBackup(await workbook.xlsx.writeBuffer())).totalRows, 1)

    sheet.getRow(2).getCell(header.indexOf('__ejson')).value = '{broken json'
    await assert.rejects(parseExcelBackup(await workbook.xlsx.writeBuffer()), /__ejson không hợp lệ/)
  } finally {
    await unlink(file).catch(() => {})
    await rmdir(directory)
  }
})

test('mỗi ngày cập nhật cùng một DB, nút thủ công ghi đè và giao dịch lỗi giữ dữ liệu cũ', async () => {
  const productId = new mongoose.Types.ObjectId()
  const sourceData = new Map([
    ['products', [{ _id: productId, name: 'Hoa hồng' }]],
    ['users', [{ _id: 'admin', username: 'admin' }]],
  ])
  const backupData = new Map()
  const indexes = new Map()
  let state = null
  let failInsert = false
  const backupClient = {
    options: { hosts: ['backup-host'] },
    db() { return backupDb },
    startSession() {
      return {
        async withTransaction(callback) {
          const previousData = new Map([...backupData].map(([name, documents]) => [name, [...documents]]))
          const previousState = state ? { ...state } : null
          try { await callback() } catch (error) {
            backupData.clear()
            for (const [name, documents] of previousData) backupData.set(name, documents)
            state = previousState
            throw error
          }
        },
        async endSession() {},
      }
    },
  }
  const backupDb = {
    client: backupClient,
    databaseName: 'backup',
    listCollections: ({ name }) => ({ toArray: async () => backupData.has(name) ? [{ name }] : [] }),
    async createCollection(name) { backupData.set(name, []) },
    collection(name) {
      if (name === '_qoa_backup_state') return {
        async findOne() { return state ? { ...state } : null },
        async findOneAndUpdate(_filter, update) {
          state = { ...state, ...update.$set }
          return { ...state }
        },
        async updateOne(filter, update) {
          if (state?.owner !== filter.owner) return { matchedCount: 0 }
          Object.assign(state, update.$set)
          if (update.$unset) for (const key of Object.keys(update.$unset)) delete state[key]
          return { matchedCount: 1 }
        },
      }
      return {
        async createIndexes(specs) { indexes.set(name, specs) },
        async deleteMany() { backupData.set(name, []) },
        async insertMany(documents) {
          if (failInsert) throw new Error('test write failure')
          backupData.get(name).push(...documents)
        },
      }
    },
  }
  const sourceDb = {
    client: { options: { hosts: ['source-host'] } },
    databaseName: 'primary',
    listCollections: () => ({ toArray: async () => [...sourceData.keys()].map((name) => ({ name })) }),
    collection: (name) => ({
      find: () => ({ batchSize: () => sourceData.get(name) }),
      listIndexes: () => ({ toArray: async () => [{ name: '_id_', key: { _id: 1 } }, { name: 'name_1', key: { name: 1 } }] }),
    }),
  }

  const date = new Date('2026-10-24T17:00:00Z')
  const first = await runDailySnapshot({ sourceDb, backupClient, date })
  assert.equal(first.databaseName, 'backup')
  assert.deepEqual(first.counts, { products: 1, users: 1 })
  assert.equal(backupData.get('products')[0]._id, productId)
  assert.deepEqual(indexes.get('products'), [{ name: 'name_1', key: { name: 1 } }])
  assert.equal((await runDailySnapshot({ sourceDb, backupClient, date })).skipped, true)

  sourceData.set('products', [{ _id: productId, name: 'Hoa mới' }])
  sourceData.delete('users')
  const second = await runDailySnapshot({ sourceDb, backupClient, date, force: true })
  assert.equal(second.skipped, false)
  assert.equal(backupData.get('products')[0].name, 'Hoa mới')
  assert.deepEqual(backupData.get('users'), [])

  sourceData.set('products', [{ _id: productId, name: 'Không được ghi' }])
  failInsert = true
  await assert.rejects(runDailySnapshot({ sourceDb, backupClient, date, force: true }), /test write failure/)
  assert.equal(backupData.get('products')[0].name, 'Hoa mới')
  assert.equal(state.status, 'failed')
})

test('ô dài hơn 32767 ký tự được chia, không lỗi, và import ghép lại đủ', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'qoa-backup-long-'))
  const file = join(directory, 'long.xlsx')
  const note = 'x'.repeat(70_000)
  const id = new mongoose.Types.ObjectId()
  const collections = { products: [{ _id: id, name: 'A', note }] }
  const sourceDb = {
    databaseName: 'qoa_source',
    listCollections: () => ({ toArray: async () => [{ name: 'products' }] }),
    collection: (name) => ({ find: () => ({ batchSize: () => collections[name] }) }),
  }
  try {
    await writeExcelBackup(sourceDb, file)
    const plan = await parseExcelBackup(await readFile(file))
    assert.equal(plan.collections[0].documents[0].note.length, 70_000)
    assert.match(backupPreview(plan).warnings[0], /stock/)
  } finally {
    await unlink(file).catch(() => {})
    await rmdir(directory)
  }
})

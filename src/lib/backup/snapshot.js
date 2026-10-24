import { randomUUID } from 'node:crypto'

export const BACKUP_TIME_ZONE = 'Asia/Ho_Chi_Minh'
const STATE_COLLECTION = '_qoa_backup_state'
const BATCH_SIZE = 500
const LEASE_MS = 2 * 60 * 60 * 1000

export function localDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BACKUP_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${value.year}-${value.month}-${value.day}`
}

function sameDatabase(source, target) {
  const sourceHosts = source.client.options.hosts.map((host) => host.toString()).sort().join(',')
  const targetHosts = target.client.options.hosts.map((host) => host.toString()).sort().join(',')
  return source.databaseName === target.databaseName && sourceHosts === targetHosts
}

async function acquireRun(state, dateKey, force) {
  const now = new Date()
  const current = await state.findOne({ _id: 'mirror' })
  if (!force && current?.status === 'complete' && current.lastCompletedDateKey === dateKey) return null
  const owner = randomUUID()
  try {
    const result = await state.findOneAndUpdate(
      { _id: 'mirror', $or: [{ status: { $ne: 'running' } }, { leaseUntil: { $lt: now } }] },
      { $set: {
        status: 'running', owner, requestedDateKey: dateKey, startedAt: now,
        leaseUntil: new Date(now.getTime() + LEASE_MS), error: null,
      } },
      { upsert: true, returnDocument: 'after' },
    )
    return result?.owner === owner ? { owner, previousCollections: result.collections || [] } : null
  } catch (error) {
    if (error?.code === 11000) return null
    throw error
  }
}

export async function runDailySnapshot({ sourceDb, backupClient, date = new Date(), force = false }) {
  if (!sourceDb || !backupClient) throw new Error('Thiếu kết nối MongoDB để sao lưu.')
  const backupDb = backupClient.db()
  if (sameDatabase(sourceDb, backupDb)) {
    throw new Error('Database backup trùng với database chính.')
  }
  const dateKey = localDateKey(date)
  const databaseName = backupDb.databaseName
  const state = backupDb.collection(STATE_COLLECTION)
  const claim = await acquireRun(state, dateKey, force)
  if (!claim) return { dateKey, databaseName, skipped: true }

  const counts = {}
  try {
    const collections = await sourceDb.listCollections({}, { nameOnly: true }).toArray()
    const names = collections.map(({ name }) => name).filter((name) => !name.startsWith('system.'))
    if (names.includes(STATE_COLLECTION)) throw new Error('Tên collection nguồn trùng với metadata backup.')
    for (const name of names) {
      if ((await backupDb.listCollections({ name }, { nameOnly: true }).toArray()).length) continue
      await backupDb.createCollection(name)
      const indexes = (await sourceDb.collection(name).listIndexes().toArray())
        .filter((index) => index.name !== '_id_')
        .map(({ v, ns, background, ...index }) => index)
      if (indexes.length) await backupDb.collection(name).createIndexes(indexes)
    }

    const session = backupClient.startSession()
    try {
      await session.withTransaction(async () => {
        for (const name of names) {
          const source = sourceDb.collection(name)
          const destination = backupDb.collection(name)
          await destination.deleteMany({}, { session })
          let batch = []
          let count = 0
          for await (const document of source.find({}).batchSize(BATCH_SIZE)) {
            batch.push(document)
            if (batch.length === BATCH_SIZE) {
              await destination.insertMany(batch, { ordered: true, session })
              count += batch.length
              batch = []
            }
          }
          if (batch.length) {
            await destination.insertMany(batch, { ordered: true, session })
            count += batch.length
          }
          counts[name] = count
        }
        for (const name of claim.previousCollections) {
          if (!names.includes(name) && name !== STATE_COLLECTION) {
            await backupDb.collection(name).deleteMany({}, { session })
          }
        }
        const updated = await state.updateOne(
          { _id: 'mirror', owner: claim.owner },
          { $set: {
            status: 'complete', databaseName, collections: names, counts,
            lastCompletedDateKey: dateKey, completedAt: new Date(),
          }, $unset: { leaseUntil: '' } },
          { session },
        )
        if (updated.matchedCount !== 1) throw new Error('Mất khóa sao lưu; giao dịch đã hủy.')
      }, { writeConcern: { w: 'majority' } })
    } finally {
      await session.endSession()
    }
    return { dateKey, databaseName, counts, skipped: false }
  } catch (error) {
    await state.updateOne(
      { _id: 'mirror', owner: claim.owner },
      { $set: { status: 'failed', error: error.message }, $unset: { leaseUntil: '' } },
    ).catch(() => {})
    throw error
  }
}

export async function latestSnapshot(backupClient) {
  return backupClient.db().collection(STATE_COLLECTION).findOne({ _id: 'mirror' })
}

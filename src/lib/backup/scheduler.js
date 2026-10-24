import { backupClient, sourceDatabase } from './connections'
import { localDateKey, runDailySnapshot } from './snapshot'

const state = globalThis.__qoaBackupScheduler ?? (globalThis.__qoaBackupScheduler = { started: false })

function msUntilNextMidnight() {
  const [year, month, day] = localDateKey().split('-').map(Number)
  // Vietnam is UTC+07:00 year round. Local midnight is 17:00 UTC the previous day.
  const nextMidnight = Date.UTC(year, month - 1, day, 17)
  return Math.max(1000, nextMidnight - Date.now())
}

async function run() {
  try {
    const result = await runDailySnapshot({
      sourceDb: await sourceDatabase(),
      backupClient: await backupClient(),
    })
    if (!result.skipped) console.info('MongoDB daily backup complete', result.dateKey, result.databaseName, result.counts)
  } catch (error) {
    console.error('MongoDB daily backup failed', error)
  }
}

export function startBackupScheduler() {
  if (state.started || !process.env.MONGODB_URI_BACKUP) return
  state.started = true
  const schedule = () => {
    const timer = setTimeout(async () => {
      await run()
      schedule()
    }, msUntilNextMidnight())
    timer.unref?.()
  }
  schedule()
  // Catch up after a restart; the run record makes this safe across replicas.
  void run()
}

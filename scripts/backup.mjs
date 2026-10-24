import nextEnv from '@next/env'
import mongoose from 'mongoose'
import { runDailySnapshot } from '../src/lib/backup/snapshot.js'

nextEnv.loadEnvConfig(process.cwd())

const sourceUri = process.env.MONGODB_URI
const backupUri = process.env.MONGODB_URI_BACKUP
if (!sourceUri || !backupUri || !new URL(backupUri).pathname.slice(1)) {
  console.error('Cần MONGODB_URI và MONGODB_URI_BACKUP (có tên database).')
  process.exitCode = 1
} else {
  let source
  let backup
  try {
    source = await mongoose.mongo.MongoClient.connect(sourceUri)
    backup = await mongoose.mongo.MongoClient.connect(backupUri)
    const result = await runDailySnapshot({ sourceDb: source.db(), backupClient: backup, force: process.argv.includes('--force') })
    console.info(result.skipped ? 'Bản sao hôm nay đã có hoặc đang chạy.' : `Đã sao lưu vào ${result.databaseName}.`)
  } catch (error) {
    console.error('Sao lưu thất bại:', error)
    process.exitCode = 1
  } finally {
    await Promise.allSettled([source?.close(), backup?.close()])
  }
}

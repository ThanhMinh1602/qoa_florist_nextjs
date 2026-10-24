import 'server-only'
import mongoose from 'mongoose'
import { connectDB } from '../db/mongoose'

const cached = globalThis.__qoaBackupClient ?? (globalThis.__qoaBackupClient = { client: null, promise: null, uri: null })

export async function sourceDatabase() {
  await connectDB()
  return mongoose.connection.db
}

export async function backupClient() {
  const uri = process.env.MONGODB_URI_BACKUP
  if (!uri) throw new Error('MONGODB_URI_BACKUP chưa được cấu hình.')
  if (!new URL(uri).pathname.slice(1)) throw new Error('MONGODB_URI_BACKUP phải chỉ rõ tên database dự phòng.')
  if (cached.uri !== uri) {
    if (cached.client) await cached.client.close()
    cached.client = null
    cached.promise = null
    cached.uri = uri
  }
  if (!cached.promise) {
    cached.promise = mongoose.mongo.MongoClient.connect(uri).then((client) => {
      cached.client = client
      return client
    }).catch((error) => {
      cached.promise = null
      throw error
    })
  }
  return cached.promise
}

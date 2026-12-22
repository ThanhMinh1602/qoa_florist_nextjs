import 'server-only'
import mongoose from 'mongoose'

const cached = globalThis.__qoaMongoose ?? (globalThis.__qoaMongoose = { conn: null, promise: null })

export async function connectDB() {
  if (cached.conn) return cached.conn
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI chưa được cấu hình')
  if (!cached.promise) {
    cached.promise = mongoose.connect(uri).then(async (conn) => {
      // Index `code_1` cũ (unique toàn bộ) chặn tái dùng mã của SP đã xóa mềm → thay bằng code_active_unique.
      await conn.connection.collection('products').dropIndex('code_1').catch(() => null)
      return conn
    }).catch((error) => {
      cached.promise = null
      throw error
    })
  }
  cached.conn = await cached.promise
  return cached.conn
}

import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import { findUserByUsername, hashPassword } from '../services/authService.js'
import { User } from '../models/User.js'

async function main() {
  await connectDB()

  const username = (process.env.ADMIN_DEFAULT_USERNAME || 'admin').toLowerCase()
  const password = process.env.ADMIN_DEFAULT_PASSWORD || 'admin'
  const passwordHash = await hashPassword(password)

  const existing = await findUserByUsername(username)
  if (existing) {
    existing.passwordHash = passwordHash
    await existing.save()
    console.log(`Updated admin on DB "${mongoose.connection.name}": ${username} / ${password}`)
  } else {
    await User.create({ username, passwordHash })
    console.log(`Created admin on DB "${mongoose.connection.name}": ${username} / ${password}`)
  }

  await mongoose.disconnect()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

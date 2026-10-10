import 'dotenv/config'
import { connectDB } from '../config/db.js'
import { seedProducts } from '../services/seedProducts.js'

async function main() {
  await connectDB()
  const result = await seedProducts()
  console.log(
    `Done. Inserted ${result.inserted}, updated ${result.updated}`,
  )
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

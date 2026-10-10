import nextEnv from '@next/env'

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production')
if (process.env.RUN_LEGACY_SEEDS !== '1') {
  throw new Error('Đặt RUN_LEGACY_SEEDS=1 trong .env.local trước khi chạy seed.')
}

const [{ connectDB }, { seedDefaultAdmin }, { seedProducts }, { seedCategories }, { backfillLegacyOrders }] = await Promise.all([
  import('../src/legacy-api/config/db.js'),
  import('../src/legacy-api/services/authService.js'),
  import('../src/legacy-api/services/seedProducts.js'),
  import('../src/legacy-api/services/seedCategories.js'),
  import('../src/legacy-api/services/backfillOrders.js'),
])

await connectDB()
await seedDefaultAdmin()
await backfillLegacyOrders()
await seedProducts()
await seedCategories()
process.exit(0)

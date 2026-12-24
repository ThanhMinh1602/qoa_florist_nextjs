import { createServer } from 'node:http'
import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { configureCloudinary } from './config/cloudinary.js'
import { connectDB } from './config/db.js'
import { errorHandler } from './middleware/errorHandler.js'
import authRouter from './routes/auth.js'
import adminAssistantRouter from './routes/adminAssistant.js'
import cardsRouter from './routes/cards.js'
import cashbookRouter from './routes/cashbook.js'
import customRequestsRouter from './routes/customRequests.js'
import customersRouter from './routes/customers.js'
import reportsRouter from './routes/reports.js'
import googleCalendarRouter from './routes/googleCalendar.js'
import notificationsRouter from './routes/notifications.js'
import productsRouter from './routes/products.js'
import stocktakesRouter from './routes/stocktakes.js'
import categoriesRouter from './routes/categories.js'
import accessoriesRouter from './routes/accessories.js'
import settingsRouter from './routes/settings.js'
import statsRouter from './routes/stats.js'
import uploadsRouter from './routes/uploads.js'
import { getJwtSecret, seedDefaultAdmin } from './services/authService.js'
import { seedCategories } from './services/seedCategories.js'
import { seedProducts } from './services/seedProducts.js'
import { backfillLegacyOrders } from './services/backfillOrders.js'
import { initSocket } from './socket.js'
import { logger } from './utils/logger.js'

const app = express()
const port = process.env.PORT || 3001

app.use(
  cors({
    origin: process.env.CORS_ORIGIN?.split(',').map((value) => value.trim()) ?? true,
  }),
)
app.use(express.json({ limit: '2mb' }))

app.use((req, res, next) => {
  const started = Date.now()
  res.on('finish', () => {
    logger.info(
      {
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ms: Date.now() - started,
      },
      'http',
    )
  })
  next()
})

app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'QOA Florist API is running' })
})

app.use('/api/auth', authRouter)
app.use('/api/admin-assistant', adminAssistantRouter)
app.use('/api/cards', cardsRouter)
app.use('/api/custom-requests', customRequestsRouter)
app.use('/api/customers', customersRouter)
app.use('/api/reports', reportsRouter)
app.use('/api/google-calendar', googleCalendarRouter)
app.use('/api/notifications', notificationsRouter)
app.use('/api/products', productsRouter)
app.use('/api/stocktakes', stocktakesRouter)
app.use('/api/categories', categoriesRouter)
app.use('/api/accessories', accessoriesRouter)
app.use('/api/settings', settingsRouter)
app.use('/api/cashbook', cashbookRouter)
app.use('/api/stats', statsRouter)
app.use('/api/uploads', uploadsRouter)

app.use(errorHandler)

const server = createServer(app)

async function start() {
  getJwtSecret() // fail-fast ở production nếu thiếu JWT_SECRET
  await connectDB()
  await seedDefaultAdmin()
  try {
    await backfillLegacyOrders()
  } catch (error) {
    logger.warn({ err: error }, 'Legacy order backfill skipped')
  }
  const cloudinaryReady = configureCloudinary()
  logger.info(
    cloudinaryReady
      ? 'Cloudinary configured'
      : 'Cloudinary NOT configured — set CLOUDINARY_* in .env',
  )
  const productSeed = await seedProducts()
  logger.info(
    { inserted: productSeed.inserted, updated: productSeed.updated },
    'Catalog seed',
  )
  const categorySeed = await seedCategories()
  logger.info(
    { inserted: categorySeed.inserted, updated: categorySeed.updated },
    'Categories seed',
  )
  // SOCKET TẠM TẮT
  initSocket(server)
  server.listen(port, '0.0.0.0', () => {
    logger.info({ port }, 'API listening')
  })
}

start().catch((error) => {
  logger.fatal({ err: error }, 'Failed to start server')
  process.exit(1)
})

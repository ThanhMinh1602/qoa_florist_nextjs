import 'server-only'
import express from 'express'
import cors from 'cors'
import serverless from 'serverless-http'
import { configureCloudinary } from '../legacy-api/config/cloudinary'
import { errorHandler } from '../legacy-api/middleware/errorHandler'
import authRouter from '../legacy-api/routes/auth'
import adminAssistantRouter from '../legacy-api/routes/adminAssistant'
import cardsRouter from '../legacy-api/routes/cards'
import cashbookRouter from '../legacy-api/routes/cashbook'
import customRequestsRouter from '../legacy-api/routes/customRequests'
import customersRouter from '../legacy-api/routes/customers'
import reportsRouter from '../legacy-api/routes/reports'
import googleCalendarRouter from '../legacy-api/routes/googleCalendar'
import notificationsRouter from '../legacy-api/routes/notifications'
import productsRouter from '../legacy-api/routes/products'
import categoriesRouter from '../legacy-api/routes/categories'
import accessoriesRouter from '../legacy-api/routes/accessories'
import settingsRouter from '../legacy-api/routes/settings'
import statsRouter from '../legacy-api/routes/stats'
import uploadsRouter from '../legacy-api/routes/uploads'

configureCloudinary()

const app = express()
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',').map((v) => v.trim()) ?? true }))
app.use(express.json({ limit: '2mb' }))
app.get('/api/health', (_req, res) => res.json({ success: true, message: 'QOA Florist API is running' }))
app.use('/api/auth', authRouter)
app.use('/api/admin-assistant', adminAssistantRouter)
app.use('/api/cards', cardsRouter)
app.use('/api/cashbook', cashbookRouter)
app.use('/api/custom-requests', customRequestsRouter)
app.use('/api/customers', customersRouter)
app.use('/api/reports', reportsRouter)
app.use('/api/google-calendar', googleCalendarRouter)
app.use('/api/notifications', notificationsRouter)
app.use('/api/products', productsRouter)
app.use('/api/categories', categoriesRouter)
app.use('/api/accessories', accessoriesRouter)
app.use('/api/settings', settingsRouter)
app.use('/api/stats', statsRouter)
app.use('/api/uploads', uploadsRouter)
app.use(errorHandler)

export const legacyApiHandler = serverless(app)

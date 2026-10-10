// SOCKET TẠM TẮT — đang lỗi, bật lại khi fix xong.
// import { Server } from 'socket.io'
// import { verifyToken } from './services/authService.js'
import { logger } from './utils/logger.js'

// let io = null

export function initSocket(_httpServer) {
  logger.warn('Socket.IO disabled — initSocket skipped')
  return null

  // const origins = process.env.CORS_ORIGIN?.split(',').map((value) => value.trim()) ?? true
  //
  // io = new Server(httpServer, {
  //   cors: {
  //     origin: origins,
  //     credentials: true,
  //   },
  // })
  //
  // io.use((socket, next) => {
  //   try {
  //     const token = socket.handshake.auth?.token
  //
  //     if (!token) {
  //       return next(new Error('Unauthorized'))
  //     }
  //
  //     verifyToken(token)
  //     next()
  //   } catch {
  //     next(new Error('Unauthorized'))
  //   }
  // })
  //
  // io.on('connection', (socket) => {
  //   logger.info({ socketId: socket.id }, 'Admin socket connected')
  //   socket.join('admin')
  // })
  //
  // return io
}

export function emitNewNotification(notification) {
  logger.debug({ id: notification?.id }, 'emitNewNotification skipped (socket off)')
  // io?.to('admin').emit('notification:new', notification)
}

export function emitNewRequest(request) {
  logger.debug({ id: request?.id }, 'emitNewRequest skipped (socket off)')
  // io?.to('admin').emit('request:new', request)
}

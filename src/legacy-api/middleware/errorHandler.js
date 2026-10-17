import { logger } from '../utils/logger.js'

export function errorHandler(error, _req, res, _next) {
  if (error.type === 'request.size.invalid' || error.type === 'request.aborted') {
    logger.warn({ err: error }, 'Incomplete request body')
    return res.status(400).json({
      success: false,
      message: 'Dữ liệu gửi lên không đầy đủ. Vui lòng thử lại.',
    })
  }

  logger.error({ err: error }, 'Unhandled error')

  if (error.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: 'Dữ liệu không hợp lệ.',
    })
  }

  if (error instanceof Error && error.message === 'Chỉ chấp nhận file ảnh.') {
    return res.status(400).json({
      success: false,
      message: error.message,
    })
  }

  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      message: 'Ảnh vượt quá 15MB.',
    })
  }

  if (error.code === 'LIMIT_FILE_COUNT') {
    return res.status(400).json({
      success: false,
      message: 'Tối đa 8 ảnh mỗi lần upload.',
    })
  }

  res.status(500).json({
    success: false,
    message: error.message || 'Đã xảy ra lỗi máy chủ.',
  })
}

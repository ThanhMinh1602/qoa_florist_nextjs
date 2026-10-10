import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { requireAuth } from '../middleware/requireAuth.js'
import {
  deleteCloudinaryImage,
  isCloudinaryConfigured,
  uploadImageBuffer,
} from '../config/cloudinary.js'

const router = Router()
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 8 },
  fileFilter(_req, file, cb) {
    if (!file.mimetype.startsWith('image/')) {
      cb(new Error('Chỉ chấp nhận file ảnh.'))
      return
    }
    cb(null, true)
  },
})

const CLOUDINARY_ROOT = process.env.CLOUDINARY_FOLDER_ROOT || 'qoa_florist'
const UPLOAD_FOLDERS = {
  products: `${CLOUDINARY_ROOT}/products`,
  settings: `${CLOUDINARY_ROOT}/settings`,
}

function resolveUploadFolder(value) {
  const key = String(value || 'products').trim().toLowerCase()
  return UPLOAD_FOLDERS[key] || UPLOAD_FOLDERS.products
}

router.use(requireAuth)

router.post('/images', upload.array('images', 8), async (req, res, next) => {
  try {
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        success: false,
        message:
          'Chưa cấu hình Cloudinary. Thêm CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET vào .env API.',
      })
    }

    const files = req.files || []
    if (files.length === 0) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn ít nhất 1 ảnh.' })
    }

    const folder = resolveUploadFolder(req.body?.folder)
    const uploaded = []

    for (const file of files) {
      const result = await uploadImageBuffer(file.buffer, { folder })
      uploaded.push({
        id: randomUUID(),
        url: result.secure_url,
        publicId: result.public_id,
        isMain: false,
      })
    }

    res.status(201).json({ success: true, data: uploaded })
  } catch (error) {
    next(error)
  }
})

router.delete('/images', async (req, res, next) => {
  try {
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Chưa cấu hình Cloudinary.',
      })
    }

    const publicId = req.body?.publicId?.trim()
    if (!publicId) {
      return res.status(400).json({ success: false, message: 'Thiếu publicId.' })
    }

    await deleteCloudinaryImage(publicId)
    res.json({ success: true })
  } catch (error) {
    next(error)
  }
})

export default router

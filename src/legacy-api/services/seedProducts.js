import { randomBytes, randomUUID } from 'node:crypto'
import { Product } from '../models/Product.js'

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

function generateProductCode(length = 8) {
  const bytes = randomBytes(length)
  let code = ''
  for (let i = 0; i < length; i += 1) {
    code += CODE_CHARS[bytes[i] % CODE_CHARS.length]
  }
  return code
}

async function createUniqueProductCode() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = generateProductCode(8)
    const exists = await Product.exists({ code })
    if (!exists) return code
  }
  throw new Error('Không thể tạo mã sản phẩm.')
}

/** Catalog theo bảng Giá cost QOA Florist */
export const SEED_PRODUCTS = [
  {
    name: 'Bó hoa 5 cánh lớn',
    materials: '100 bông, cốt, xốp, giấy gói, ruy băng, túi, thiệp',
    costPrice: 139000,
    makeMinutes: 60,
    listPrice: 236300,
    sellPrice: 229000,
    otherCost: 0,
  },
  {
    name: 'Bó hoa 5 cánh lớn + couple thỏ',
    materials: '101 bông, cốt, xốp, giấy gói, ruy băng, 2 chú thỏ, túi, thiệp',
    costPrice: 165000,
    makeMinutes: 61,
    listPrice: 280500,
    sellPrice: 279000,
    otherCost: 0,
  },
  {
    name: 'Set tự làm bó lớn',
    materials: '100 kẽm, 100 ngọc, cốt, xốp, giấy gói, ruy băng',
    costPrice: 54000,
    makeMinutes: 0,
    listPrice: 91800,
    sellPrice: 149000,
    otherCost: 0,
  },
  {
    name: 'Bó hoa 5 cánh nhỏ',
    materials: '50 bông, cốt, xốp, giấy gói, ruy băng, túi, thiệp',
    costPrice: 89000,
    makeMinutes: 0,
    listPrice: 151300,
    sellPrice: 149000,
    otherCost: 0,
  },
  {
    name: 'Set tự làm bó nhỏ',
    materials: '50 kẽm, 50 ngọc, cốt, xốp, giấy gói, ruy băng',
    costPrice: 41500,
    makeMinutes: 0,
    listPrice: 70550,
    sellPrice: 89000,
    otherCost: 0,
  },
  {
    name: 'Khung tranh hoa',
    materials: 'Khung tranh, 30 bông, len, giấy, led',
    costPrice: 110000,
    makeMinutes: 30,
    listPrice: 187000,
    sellPrice: 189000,
    otherCost: 0,
  },
  {
    name: 'Set tự làm khung tranh',
    materials: 'Khung tranh, 30 kẽm, 30 ngọc, len, giấy, led',
    costPrice: 90000,
    makeMinutes: 0,
    listPrice: 153000,
    sellPrice: 149000,
    otherCost: 0,
  },
  {
    name: 'Hộp hoa tulip nhỏ',
    materials: 'Hộp, xốp, len, 20 tulip, led, 2 thỏ nhỏ',
    costPrice: 39000,
    makeMinutes: 30,
    listPrice: 66300,
    sellPrice: 79000,
    otherCost: 0,
  },
  {
    name: 'Bó tulip nhỏ',
    materials: 'Cốt, 23 tulip, 2 thỏ',
    costPrice: 71400,
    makeMinutes: 0,
    listPrice: 121380,
    sellPrice: 119000,
    otherCost: 0,
  },
  {
    name: 'Hộp tulip lớn',
    materials: 'Hộp, xốp, len, 40 tulip, 2 thỏ nhỏ, led',
    costPrice: 69000,
    makeMinutes: 0,
    listPrice: 117300,
    sellPrice: 119000,
    otherCost: 0,
  },
]

/**
 * Đồng bộ catalog từ bảng Giá cost:
 * - Có sẵn (theo tên) → cập nhật giá / NL / mô tả / thời gian
 * - Chưa có → thêm mới với mã 8 chữ in hoa
 */
export async function seedProducts() {
  let inserted = 0
  let updated = 0

  for (const item of SEED_PRODUCTS) {
    const existing = await Product.findOne({ name: item.name })

    if (existing) {
      existing.materials = item.materials
      if (item.description !== undefined) existing.description = item.description
      existing.costPrice = item.costPrice
      existing.makeMinutes = item.makeMinutes
      existing.listPrice = item.listPrice
      existing.sellPrice = item.sellPrice
      existing.otherCost = item.otherCost
      existing.active = true
      // Đổi sang mã 8 chữ nếu mã cũ không đúng định dạng
      if (!/^[A-Z]{8}$/.test(existing.code || '')) {
        existing.code = await createUniqueProductCode()
      }
      await existing.save()
      updated += 1
      continue
    }

    await Product.create({
      id: randomUUID(),
      code: await createUniqueProductCode(),
      ...item,
      active: true,
      createdAt: new Date(),
    })
    inserted += 1
  }

  return { inserted, updated, skipped: inserted === 0 && updated === 0 }
}

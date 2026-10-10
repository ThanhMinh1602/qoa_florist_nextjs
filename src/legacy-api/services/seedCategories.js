import { randomUUID } from 'node:crypto'
import { Category } from '../models/Category.js'

const DEFAULT_CATEGORIES = [
  { name: 'Bán chạy', slug: 'ban-chay', sortOrder: 1 },
  { name: 'Gấu bông', slug: 'gau-bong', sortOrder: 2 },
  { name: 'Hoa kẽm', slug: 'hoa-kem', sortOrder: 3 },
  { name: 'Hoa sáp', slug: 'hoa-sap', sortOrder: 4 },
]

export async function seedCategories() {
  let inserted = 0
  let updated = 0

  for (const item of DEFAULT_CATEGORIES) {
    const existing = await Category.findOne({ slug: item.slug })
    if (existing) {
      let dirty = false
      if (existing.name !== item.name) {
        existing.name = item.name
        dirty = true
      }
      if (existing.sortOrder !== item.sortOrder) {
        existing.sortOrder = item.sortOrder
        dirty = true
      }
      if (existing.showInQuickFilter !== true) {
        existing.showInQuickFilter = true
        dirty = true
      }
      if (existing.active !== true) {
        existing.active = true
        dirty = true
      }
      if (dirty) {
        await existing.save()
        updated += 1
      }
      continue
    }

    await Category.create({
      id: randomUUID(),
      name: item.name,
      slug: item.slug,
      sortOrder: item.sortOrder,
      showInQuickFilter: true,
      active: true,
    })
    inserted += 1
  }

  return { inserted, updated }
}

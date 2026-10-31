import { nameKey } from './name-key.js'

const ALIASES = {
  box: 'hop', boxes: 'hop', bouquet: 'bo', bunch: 'bo', pot: 'chau', basket: 'gio',
  vase: 'binh', set: 'combo', kit: 'combo', rose: 'hong', roses: 'hong', orchid: 'lan',
}
const GENERIC = new Set(['hoa', 'san', 'pham', 'mau', 'loai'])
const TYPES = new Set(['hop', 'bo', 'chau', 'gio', 'binh', 'lang', 'ke', 'combo'])
const COLORS = new Set(['do', 'trang', 'vang', 'hong', 'xanh', 'tim', 'cam', 'den', 'nau', 'kem', 'be'])

function tokens(value) {
  const normalized = nameKey(value)
    .replace(/\b(\d{1,3})[.,]000\s*(?:d|dong)?\b/gu, '$1')
    .replace(/\b(\d+)\s*(?:k|nghin|ngan)\b/gu, '$1')
    .replace(/[^a-z0-9]+/gu, ' ')
    .trim()
  return normalized ? normalized.split(/\s+/u).map((token) => ALIASES[token] || token) : []
}

function editDistance(left, right) {
  if (Math.abs(left.length - right.length) > 1) return 2
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[right.length]
}

function tokenSimilarity(left, right) {
  if (left === right) return 1
  if (Math.max(left.length, right.length) >= 3 && Math.min(left.length, right.length) >= 2 && editDistance(left, right) === 1) return 0.82
  return 0
}

function sharedScore(requested, candidate) {
  const requestNumbers = requested.filter((token) => /^\d+$/u.test(token))
  const candidateNumbers = candidate.filter((token) => /^\d+$/u.test(token))
  if (requestNumbers.length || candidateNumbers.length) {
    if (requestNumbers.slice().sort().join(',') !== candidateNumbers.slice().sort().join(',')) return 0
  }
  const requestTypes = requested.filter((token) => TYPES.has(token))
  const candidateTypes = candidate.filter((token) => TYPES.has(token))
  if (requestTypes.length && candidateTypes.length && !requestTypes.some((token) => candidateTypes.includes(token))) return 0
  const requestColors = requested.filter((token) => COLORS.has(token)).sort()
  const candidateColors = candidate.filter((token) => COLORS.has(token)).sort()
  if (requestColors.length || candidateColors.length) {
    const missingFromCandidate = requestColors.filter((color) => !candidateColors.includes(color))
    const missingFromRequest = candidateColors.filter((color) => !requestColors.includes(color))
    if (missingFromCandidate.some((color) => !candidate.some((token) => tokenSimilarity(color, token) > 0))) return 0
    if (missingFromRequest.some((color) => !requested.some((token) => tokenSimilarity(color, token) > 0))) return 0
  }

  const remaining = [...candidate]
  let matchedWeight = 0
  for (const token of requested) {
    let bestIndex = -1
    let bestSimilarity = 0
    remaining.forEach((other, index) => {
      const similarity = tokenSimilarity(token, other)
      if (similarity > bestSimilarity) { bestSimilarity = similarity; bestIndex = index }
    })
    if (bestIndex >= 0) {
      matchedWeight += (GENERIC.has(token) ? 0.35 : 1) * bestSimilarity
      remaining.splice(bestIndex, 1)
    }
  }
  const totalWeight = (list) => list.reduce((sum, token) => sum + (GENERIC.has(token) ? 0.35 : 1), 0)
  return (2 * matchedWeight) / (totalWeight(requested) + totalWeight(candidate))
}

export function findCatalogProduct(products, requestedName) {
  const requested = tokens(requestedName)
  if (!requested.length) return null
  const codeKey = nameKey(requestedName).replace(/[^a-z0-9]/gu, '')
  const exact = products.filter((product) =>
    tokens(product.name).join(' ') === requested.join(' ')
    || (product.code && nameKey(product.code).replace(/[^a-z0-9]/gu, '') === codeKey),
  )
  if (exact.length === 1) return exact[0]
  if (exact.length > 1) return null

  const requestedSorted = [...new Set(requested)].sort().join(' ')
  const sameWords = products.filter((product) => [...new Set(tokens(product.name))].sort().join(' ') === requestedSorted)
  if (sameWords.length === 1) return sameWords[0]
  if (sameWords.length > 1) return null
  if (requested.length < 2) return null

  const ranked = products.map((product) => ({ product, score: sharedScore(requested, tokens(product.name)) }))
    .sort((left, right) => right.score - left.score)
  if (!ranked.length || ranked[0].score < 0.78) return null
  if (ranked[1] && ranked[0].score - ranked[1].score < 0.12) return null
  return ranked[0].product
}

function normalizeColorKey(value) {
  return nameKey(value).replace(/[^a-z0-9]+/gu, '')
}

/** Chuẩn hóa màu về đúng tên trong catalog (nếu khớp). */
export function resolveCatalogColor(product, colorName) {
  const requested = String(colorName || '').trim()
  const colors = Array.isArray(product?.colors) ? product.colors : []
  if (!colors.length) return requested
  if (!requested) {
    return colors.length === 1 ? String(colors[0].name || '').trim() : ''
  }
  const key = normalizeColorKey(requested)
  const matched = colors.find((color) => normalizeColorKey(color.name) === key)
  return matched ? String(matched.name || '').trim() : requested
}

/**
 * Gắn productId / tên / màu catalog cho dòng đơn.
 * Ưu tiên khớp theo tên (hoặc mã) đang nhập; nếu không được thì giữ id cũ nếu còn trong catalog.
 */
export function resolveOrderItemCatalog(item, products = []) {
  const productName = String(item?.productName || item?.name || '').trim()
  const existingId = String(item?.productId || '').trim()
  const color = String(item?.color || '').trim()
  const list = Array.isArray(products) ? products.filter((product) => product && !product.deletedAt) : []

  const matchedByName = productName ? findCatalogProduct(list, productName) : null
  const matchedById = existingId
    ? list.find((product) => String(product.id || '').trim() === existingId)
    : null
  const product = matchedByName || matchedById || null

  if (!product) {
    return {
      productId: '',
      productName: productName || 'Sản phẩm',
      color,
      linked: false,
      changed: Boolean(existingId),
    }
  }

  const nextName = matchedByName ? String(product.name || '').trim() || productName : (productName || product.name)
  const nextColor = resolveCatalogColor(product, color)
  const nextId = String(product.id || '').trim()
  return {
    productId: nextId,
    productName: nextName,
    color: nextColor,
    unitPrice: Number.isFinite(Number(product.sellPrice)) ? Number(product.sellPrice) : undefined,
    unitCost: Number.isFinite(Number(product.costPrice)) ? Number(product.costPrice) : undefined,
    linked: true,
    changed: nextId !== existingId || nextName !== productName || nextColor !== color,
  }
}

/** Áp catalog lên danh sách dòng đơn (giữ SL/giá/note người dùng đã nhập). */
export function linkOrderItemsToCatalog(items = [], products = []) {
  if (!Array.isArray(items)) return []
  return items.map((item) => {
    const resolved = resolveOrderItemCatalog(item, products)
    const next = {
      ...item,
      productId: resolved.productId,
      productName: resolved.productName,
      color: resolved.color,
    }
    if (resolved.linked) {
      if (!(Number(item.unitCost) > 0) && resolved.unitCost != null) next.unitCost = resolved.unitCost
      if (!(Number(item.unitPrice) > 0) && resolved.unitPrice != null) next.unitPrice = resolved.unitPrice
    }
    return next
  })
}

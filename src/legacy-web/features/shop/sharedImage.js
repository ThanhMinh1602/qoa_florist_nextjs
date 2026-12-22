/** Ảnh thẻ vừa bấm — trang sản phẩm dùng làm ảnh nền tạm trong lúc tải, để chuyển cảnh liền mạch. */
let last = null

export function rememberCardImage(product) {
  last = product?.id && product.mainImage ? { id: product.id, url: product.mainImage, name: product.name } : null
}

export function recallCardImage(id) {
  return last && last.id === id ? last : null
}

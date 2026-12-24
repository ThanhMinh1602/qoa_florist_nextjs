import { ogImageUrl, plainText } from '../lib/seo'

// Nội dung dự phòng khi tắt JavaScript (SPA chỉ chạy ở client). Cùng dữ liệu với trang thật, không ẩn bằng CSS.
export default function ProductNoscript({ product }) {
  const image = ogImageUrl(product.mainImage)
  const price = Number(product.price) > 0 ? `${new Intl.NumberFormat('vi-VN').format(product.price)}₫` : 'Liên hệ'
  return (
    <noscript>
      <main>
        <h1>{product.name}</h1>
        {image ? <p><a href={image}>Xem ảnh {product.name}</a></p> : null}
        <p>Giá: {price}</p>
        {product.materials ? <p>Chất liệu: {plainText(product.materials, 200)}</p> : null}
        <p>{plainText(product.description, 600)}</p>
        <p><a href="/shop">Xem thêm sản phẩm</a></p>
      </main>
    </noscript>
  )
}

import { getPublicProduct } from '../../../../../services/catalog'

export const runtime = 'nodejs'

export async function GET(_request, { params }) {
  try {
    const { id } = await params
    const product = await getPublicProduct(id)
    if (!product) return Response.json({ success: false, message: 'Không tìm thấy sản phẩm.' }, { status: 404 })
    return Response.json({ success: true, data: product })
  } catch (error) {
    console.error('GET /api/products/catalog/[id]', error)
    return Response.json({ success: false, message: 'Không thể tải sản phẩm.' }, { status: 500 })
  }
}

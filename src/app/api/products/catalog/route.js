import { getPublicCatalog } from '../../../../services/catalog'

export const runtime = 'nodejs'

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url)
    const result = await getPublicCatalog({
      page: searchParams.get('page'),
      limit: searchParams.get('limit'),
      q: searchParams.get('q'),
      tag: searchParams.get('tag'),
      category: searchParams.get('category'),
      categoryId: searchParams.get('categoryId'),
      minPrice: searchParams.get('minPrice'),
      maxPrice: searchParams.get('maxPrice'),
      sort: searchParams.get('sort'),
    })
    return Response.json(result)
  } catch (error) {
    console.error('GET /api/products/catalog', error)
    return Response.json(
      { success: false, message: 'Không thể tải danh sách sản phẩm.' },
      { status: 500 },
    )
  }
}

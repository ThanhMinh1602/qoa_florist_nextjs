import Link from 'next/link'
import { getPublicCatalog } from '../../../services/catalog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const metadata = { title: 'Cửa hàng hoa | QOA Florist' }

export default async function ShopPage({ searchParams }) {
  const query = await searchParams
  const { data: products, pagination } = await getPublicCatalog({ page: query?.page, limit: 12 })
  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-display text-2xl font-semibold lg:text-3xl">Hoa của QOA Florist</h1>
      {products.length === 0 ? <p className="mt-6">Chưa có sản phẩm nào.</p> : null}
      <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {products.map((product) => (
          <li key={product.id} className="min-w-0 overflow-hidden rounded-2xl bg-surface-container-low shadow-sm">
            {product.mainImage ? (
              <img src={product.mainImage} alt={product.name} className="aspect-[4/5] w-full object-cover" />
            ) : (
              <div className="flex aspect-[4/5] items-center justify-center bg-surface-container">Chưa có ảnh</div>
            )}
            <div className="p-4">
              <h2 className="font-semibold">{product.name}</h2>
              <p>{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(product.price)}</p>
            </div>
          </li>
        ))}
      </ul>
      <nav className="mt-8 flex flex-wrap gap-4" aria-label="Phân trang sản phẩm">
        {pagination.page > 1 ? <Link href={`/shop?page=${pagination.page - 1}`}>Trang trước</Link> : null}
        {pagination.hasMore ? <Link href={`/shop?page=${pagination.page + 1}`}>Trang sau</Link> : null}
      </nav>
    </main>
  )
}

import ProductCard from '../../shop/components/ProductCard'

/** Hàng bán chạy: cuộn ngang tự nhiên có snap (vuốt trên điện thoại, kéo thanh cuộn/shift+lăn trên desktop). */
function FeaturedProductsRail({ products = [] }) {
  if (products.length === 0) return null

  return (
    <ul
      aria-label="Sản phẩm bán chạy"
      className="mx-auto flex max-w-7xl snap-x snap-proximity gap-3 overflow-x-auto px-5 pb-3 sm:gap-5 sm:px-8 lg:px-16 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {products.map((product) => (
        <li key={product.id} className="w-[10.5rem] shrink-0 snap-start sm:w-[15rem] lg:w-[16.5rem]">
          <ProductCard product={product} sizes="(min-width: 1024px) 264px, (min-width: 640px) 240px, 168px" />
        </li>
      ))}
    </ul>
  )
}

export default FeaturedProductsRail

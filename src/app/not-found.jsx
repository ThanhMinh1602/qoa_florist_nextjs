import Link from 'next/link'

export const metadata = { title: 'Không tìm thấy trang | QOA Florist' }

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 text-center text-on-background">
      <img src="/logo.jpg" alt="QOA Florist" width={72} height={72} className="h-18 w-18 rounded-full object-cover" />
      <h1 className="font-display mt-6 text-3xl text-on-surface">Không tìm thấy trang</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-on-surface-variant">
        Đường dẫn này không tồn tại hoặc đã được đổi. Quay lại trang chủ hoặc xem hoa của QOA.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/" className="btn-primary h-12 px-6">Về trang chủ</Link>
        <Link href="/shop" className="btn-glass h-12 px-6">Xem sản phẩm</Link>
      </div>
    </main>
  )
}

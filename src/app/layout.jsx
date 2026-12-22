import { Be_Vietnam_Pro, Fraunces, Inter } from 'next/font/google'
import './globals.css'

// Inter: số (tabular-nums) + chữ shop. Be Vietnam Pro: tiêu đề + chữ UI admin (400 cho body) — dấu tiếng Việt được thiết kế gốc.
const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  style: ['normal', 'italic'],
  variable: '--font-inter',
  display: 'swap',
})

const beVietnam = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam',
  display: 'swap',
})

// Fraunces: serif hiển thị cho trang public ("Atelier hoa") — có subset vietnamese, trục SOFT cho nét mềm như cánh hoa.
const fraunces = Fraunces({
  subsets: ['latin', 'vietnamese'],
  style: ['normal', 'italic'],
  axes: ['opsz', 'SOFT'],
  variable: '--font-fraunces',
  display: 'swap',
})

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_PUBLIC_BASE_URL || 'http://localhost:3002'),
  title: 'QOA Florist | Hoa handmade & thiệp số',
  description: 'Cửa hàng hoa QOA Florist',
  icons: { icon: '/logo.jpg' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent' },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
  themeColor: '#faf7f2',
}

export default function RootLayout({ children }) {
  return (
    <html suppressHydrationWarning lang="vi" className={`${inter.variable} ${beVietnam.variable} ${fraunces.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* display=block: tránh nháy chữ ligature thô ("expand_more") trước khi font icon tải xong */}
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&display=block" rel="stylesheet" />
        {/* Dancing Script: chỉ dùng ở màn thiệp (greeting) */}
        <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  )
}

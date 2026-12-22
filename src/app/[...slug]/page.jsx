import { notFound } from 'next/navigation'
import LegacyEntry from '../../components/LegacyEntry'

// Nhóm route đầu tiên mà SPA (legacy-web/App.jsx) xử lý. Ngoài danh sách → 404 thật.
const SPA_ROOTS = new Set(['shop', 'q', 'admin', 'demo'])
// Trang riêng tư: thiệp theo mã và khu quản trị không cho index.
const PRIVATE_ROOTS = new Set(['q', 'admin'])

export async function generateMetadata({ params }) {
  const { slug } = await params
  return PRIVATE_ROOTS.has(slug?.[0]) ? { robots: { index: false, follow: false } } : {}
}

export default async function LegacyPage({ params }) {
  const { slug } = await params
  if (!SPA_ROOTS.has(slug?.[0])) notFound()
  return <LegacyEntry />
}

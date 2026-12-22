import Link from 'next/link'
import { NotFoundView } from '../legacy-web/components/public/NotFoundView'

export const metadata = { title: 'Không tìm thấy trang | QOA Florist' }

export default function NotFound() {
  return <NotFoundView linkAs={Link} linkProp="href" />
}

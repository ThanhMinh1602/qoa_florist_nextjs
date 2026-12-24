import { jsonLdString } from '../lib/seo'

// Server component: nhúng dữ liệu có cấu trúc cho Google (không hiện ra UI).
export default function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />
}

import LegacyEntry from '../components/LegacyEntry'

export const metadata = {
  title: 'QOA Florist | Hoa handmade & thiệp QR',
  description:
    'Hoa handmade làm theo đơn, kèm thiệp QR có lời chúc riêng. Chọn hoa theo mức giá, đặt qua Messenger.',
  openGraph: {
    title: 'QOA Florist | Hoa handmade & thiệp QR',
    description: 'Hoa handmade làm theo đơn, kèm thiệp QR có lời chúc riêng.',
    images: ['/logo.jpg'],
    locale: 'vi_VN',
    type: 'website',
  },
}

export default function HomePage() {
  return <LegacyEntry />
}

import { Link } from 'react-router-dom'
import { Container, Eyebrow, Section } from '../../../../components/public/layout'
import { DisplayHeading } from '../../../../components/public/DisplayHeading'
import { RevealGroup, RevealItem } from '../../../../components/public/Reveal'
import { getPriceTierWithImages } from '../../../../constants/priceTiers'
import PriceTierCard from './PriceTierCard'

/** 4 mức giá (ảnh + mô tả từ Cài đặt > Mức giá): 2 cột điện thoại/iPad, 4 cột từ lg. */
function PriceTiersSection({ index = '04', priceTiers = [], title = 'Chọn theo mức giá' }) {
  const tiers = getPriceTierWithImages(priceTiers)

  return (
    <Section id="price-tiers" tone="linen">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <Eyebrow index={index}>Theo ngân sách</Eyebrow>
            <DisplayHeading className="mt-5" text={title} />
          </div>
          <Link
            to="/shop"
            className="inline-flex min-h-11 items-center px-1 text-[0.9375rem] font-medium text-ink underline decoration-ink/30 underline-offset-[6px] transition-colors hover:decoration-ink"
          >
            Xem tất cả
          </Link>
        </div>

        <RevealGroup
          as="ul"
          className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:mt-14 lg:grid-cols-4"
        >
          {tiers.map((tier) => (
            <RevealItem as="li" key={tier.id} className="min-w-0">
              <PriceTierCard tier={tier} />
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  )
}

export default PriceTiersSection

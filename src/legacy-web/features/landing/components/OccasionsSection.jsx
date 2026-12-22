import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Container, Eyebrow, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { Reveal, RevealGroup, RevealItem } from '../../../components/public/Reveal'
import { OccasionSwatch } from '../../../components/public/OccasionChip'
import { OCCASIONS } from '../../../constants/occasions'

/** Một dòng dịp: cả dòng → hoa theo dịp; nút phải → gallery thiệp QR của dịp. */
function OccasionRow({ occasion }) {
  return (
    <div className="group relative isolate flex min-h-[5.5rem] items-center gap-4 py-4 sm:gap-5">
      <span
        aria-hidden="true"
        className="absolute inset-y-1.5 -inset-x-3 -z-10 rounded-md bg-linen opacity-0 transition-opacity duration-500 group-hover:opacity-100"
      />
      <OccasionSwatch
        occasion={occasion}
        size={44}
        className="transition-transform duration-500 ease-atelier group-hover:scale-110"
      />
      <div className="min-w-0 flex-1">
        <h3 className="font-editorial text-[1.375rem] leading-tight text-ink transition-transform duration-500 ease-atelier group-hover:translate-x-1 sm:text-[1.5rem]">
          {/* after: phủ cả dòng → vùng chạm lớn; nút "Thiệp" nằm trên (z-[1]) */}
          <Link
            to={`/shop?occasion=${occasion.id}`}
            className="rounded-sm after:absolute after:inset-0 after:content-['']"
          >
            <span className="sr-only">Xem hoa cho dịp </span>
            {occasion.name}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-1 text-sm text-ink-muted">{occasion.description}</p>
      </div>
      <Link
        to={`/shop/card?occasion=${occasion.id}`}
        aria-label={`Xem thiệp QR cho dịp ${occasion.name}`}
        className="relative z-[1] inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-ink/15 bg-paper/70 px-3.5 text-sm font-medium text-ink transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-paper min-[400px]:px-4"
      >
        <MaterialIcon name="qr_code_2" className="text-lg" />
        <span className="hidden min-[400px]:inline">Thiệp</span>
      </Link>
    </div>
  )
}

function OccasionsSection() {
  return (
    <Section id="dip-tang">
      <Container>
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-8">
          <div className="lg:col-span-7">
            <Eyebrow index="01">Dịp tặng</Eyebrow>
            <DisplayHeading className="mt-5" text="Tặng hoa cho dịp nào?" />
          </div>
          <Reveal className="lg:col-span-5">
            <p className="max-w-md text-lede text-ink-muted">
              Chọn một dịp để xem những bó hoa hợp ý, hoặc bấm “Thiệp” để xem trước thiệp QR với hiệu ứng riêng của dịp đó.
            </p>
          </Reveal>
        </div>

        <RevealGroup
          as="ul"
          stagger={0.04}
          className="mt-12 grid border-t border-hairline md:grid-cols-2 md:gap-x-10 lg:mt-16 lg:gap-x-16"
        >
          {OCCASIONS.map((occasion) => (
            <RevealItem as="li" key={occasion.id} y={14} className="border-b border-hairline">
              <OccasionRow occasion={occasion} />
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  )
}

export default OccasionsSection

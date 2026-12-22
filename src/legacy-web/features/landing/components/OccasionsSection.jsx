import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Container, Eyebrow, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { RevealGroup, RevealItem } from '../../../components/public/Reveal'
import { OCCASIONS } from '../../../constants/occasions'

/**
 * Dịp tặng: mỗi dịp một "huy hiệu" tròn vẽ bằng gradient riêng của dịp (cùng màu với thiệp QR của dịp đó).
 * Bấm → hoa theo dịp. Lưới 4 cột điện thoại → 7 cột desktop (14 dịp = 2 hàng).
 */
function OccasionsSection() {
  return (
    <Section id="dip-tang" spacing="sm">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <Eyebrow>Dịp tặng</Eyebrow>
            <DisplayHeading className="mt-4" text="Tặng hoa cho dịp nào?" />
          </div>
          <Link
            to="/shop/card"
            className="group inline-flex min-h-11 items-center gap-1.5 px-1 text-[0.9375rem] font-medium text-ink"
          >
            <MaterialIcon name="qr_code_2" className="text-lg" />
            <span className="underline decoration-ink/30 underline-offset-[6px] transition-colors group-hover:decoration-ink">Xem thiệp QR theo dịp</span>
          </Link>
        </div>

        <RevealGroup
          as="ul"
          stagger={0.035}
          className="mt-10 grid grid-cols-4 gap-x-3 gap-y-7 sm:grid-cols-5 sm:gap-x-5 md:grid-cols-7 lg:mt-12 lg:gap-x-8 lg:gap-y-10"
        >
          {OCCASIONS.map((occasion) => (
            <RevealItem as="li" key={occasion.id} y={14} className="min-w-0">
              <Link to={`/shop?occasion=${occasion.id}`} className="group flex flex-col items-center text-center" title={occasion.description}>
                <span className="relative block aspect-square w-full max-w-[7.5rem] rounded-full p-1 ring-1 ring-hairline transition-[box-shadow] duration-500 group-hover:ring-petal/60">
                  <span
                    aria-hidden="true"
                    className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full shadow-[inset_0_-12px_24px_rgb(0_0_0/0.18)] transition-transform duration-700 ease-atelier group-hover:scale-[1.05] motion-reduce:transition-none"
                    style={{ background: occasion.thumb }}
                  >
                    <MaterialIcon
                      name={occasion.icon}
                      className="text-[clamp(1.25rem,0.9rem+1.4vw,2rem)] text-paper/90 drop-shadow-[0_2px_6px_rgb(0_0_0/0.35)] transition-transform duration-700 ease-atelier group-hover:-translate-y-0.5 group-hover:rotate-[-6deg]"
                    />
                  </span>
                </span>
                <span className="mt-3 text-[0.8125rem] leading-snug font-medium text-ink sm:text-[0.9375rem]">
                  <span className="sr-only">Xem hoa cho dịp </span>
                  {occasion.name}
                </span>
              </Link>
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  )
}

export default OccasionsSection

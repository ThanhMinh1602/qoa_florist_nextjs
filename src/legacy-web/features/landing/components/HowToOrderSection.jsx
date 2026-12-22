import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Container, Eyebrow, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { RevealGroup, RevealItem } from '../../../components/public/Reveal'
import { useShopContact } from '../../../components/public/contact'
import { atelierEase, revealViewport } from '../../../components/public/motion'

const linkClass =
  'inline-flex min-h-11 items-center text-[0.9375rem] font-medium text-ink underline decoration-ink/30 underline-offset-[6px] transition-colors hover:decoration-ink'

/** Ba bước đặt hoa — là trình tự thật nên dùng <ol> + số lớn. */
function HowToOrderSection({ index = '05' }) {
  const contact = useShopContact()

  const steps = [
    {
      title: 'Chọn hoa',
      body: 'Xem bộ sưu tập, lọc theo mức giá hoặc dịp tặng. Ưng mẫu nào thì ghi lại tên hoặc mã sản phẩm.',
      links: [{ key: 'shop', label: 'Xem bộ sưu tập', to: '/shop' }],
    },
    {
      title: 'Nhắn shop',
      body: 'Gửi mẫu hoa qua Messenger hoặc Zalo. Shop cùng bạn chốt màu hoa, ngày giờ giao và lời chúc.',
      links: [
        { key: 'messenger', label: 'Messenger', href: contact.messengerHref, onClick: contact.onMessengerClick },
        contact.zaloHref ? { key: 'zalo', label: 'Zalo', href: contact.zaloHref, external: true } : null,
      ].filter(Boolean),
    },
    {
      title: 'Nhận hoa kèm thiệp QR',
      body: 'Shop bó hoa theo đơn và gắn thiệp QR mang lời chúc riêng của bạn. Người nhận chỉ cần quét mã.',
      links: [{ key: 'card', label: 'Xem thử thiệp', to: '/shop/card' }],
    },
  ]

  return (
    <Section id="cach-dat" spacing="sm">
      <Container>
        <Eyebrow index={index}>Cách đặt hoa</Eyebrow>
        <DisplayHeading className="mt-5 max-w-3xl" text="Ba bước, nhắn là xong." />

        <RevealGroup as="ol" stagger={0.14} className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8 lg:mt-16 lg:gap-12">
          {steps.map((step, i) => (
            <RevealItem as="li" key={step.title} y={20}>
              <motion.span
                aria-hidden="true"
                className="block h-px origin-left bg-ink/25"
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={revealViewport}
                transition={{ duration: 1.2, ease: atelierEase, delay: 0.1 + i * 0.14 }}
              />
              <p aria-hidden="true" className="font-editorial mt-6 text-[clamp(3.5rem,2.8rem+3vw,5.5rem)] leading-none text-petal">
                {i + 1}
              </p>
              <h3 className="font-editorial mt-5 text-title-ed text-ink">{step.title}</h3>
              <p className="mt-3 max-w-sm text-[0.9375rem] leading-relaxed text-ink-muted">{step.body}</p>
              <div className="mt-3 flex flex-wrap gap-x-5">
                {step.links.map((link) =>
                  link.to ? (
                    <Link key={link.key} to={link.to} className={linkClass}>
                      {link.label}
                    </Link>
                  ) : (
                    <a
                      key={link.key}
                      href={link.href}
                      onClick={link.onClick}
                      {...(link.external ? { target: '_blank', rel: 'noreferrer' } : {})}
                      className={linkClass}
                    >
                      {link.label}
                    </a>
                  ),
                )}
              </div>
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  )
}

export default HowToOrderSection

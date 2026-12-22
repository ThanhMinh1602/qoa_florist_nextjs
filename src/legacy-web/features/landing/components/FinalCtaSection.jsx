import { Container, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { PrimaryCTA, SecondaryCTA } from '../../../components/public/CTA'
import { Reveal } from '../../../components/public/Reveal'
import { Botanical } from '../../../components/public/Botanical'
import { useShopContact } from '../../../components/public/contact'

/** Dải kết trang: một câu lớn + hai kênh nhắn shop, hai cành lá vẽ tay hai bên. */
function FinalCtaSection() {
  const contact = useShopContact()

  return (
    <Section tone="blush" spacing="md" className="overflow-hidden">
      <Botanical className="absolute bottom-0 left-[2%] h-56 text-moss/45 sm:h-80 lg:left-[8%]" />
      <Botanical className="absolute top-6 right-[2%] h-48 -scale-x-100 text-petal/35 sm:h-72 lg:right-[8%]" />
      <Container size="narrow" className="relative text-center">
        <DisplayHeading className="mx-auto" text={'Kể cho shop nghe\nvề người bạn muốn tặng.'} />
        <Reveal delay={0.2}>
          <p className="mx-auto mt-6 max-w-xl text-lede text-ink-muted">
            Shop tư vấn mẫu hoa theo dịp và ngân sách của bạn, rồi gắn kèm thiệp QR có lời chúc riêng.
          </p>
          <div className="mt-10 flex flex-col items-stretch justify-center gap-3 min-[420px]:flex-row min-[420px]:items-center">
            <PrimaryCTA size="lg" icon="chat" href={contact.messengerHref} onClick={contact.onMessengerClick}>
              Nhắn Messenger
            </PrimaryCTA>
            {contact.zaloHref ? (
              <SecondaryCTA size="lg" href={contact.zaloHref} external>
                Chat Zalo
              </SecondaryCTA>
            ) : null}
          </div>
        </Reveal>
      </Container>
    </Section>
  )
}

export default FinalCtaSection

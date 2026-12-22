import { Container, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { PrimaryCTA, SecondaryCTA } from '../../../components/public/CTA'
import { Reveal } from '../../../components/public/Reveal'
import { useShopContact } from '../../../components/public/contact'

/** Dải kết trang: một câu lớn + hai kênh nhắn shop. */
function FinalCtaSection() {
  const contact = useShopContact()

  return (
    <Section tone="linen" spacing="lg">
      <Container size="narrow" className="text-center">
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

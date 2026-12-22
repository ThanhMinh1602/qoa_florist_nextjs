import { useMemo } from 'react'
import { DisplayHeading, PrimaryCTA } from '../../../components/public'
import { getEffectById } from '../../../constants/effects'

const QR_SIZE = 21

/** Ô QR trang trí (không quét được): 3 ô định vị + nhiễu cố định theo seed. */
function useQrCells() {
  return useMemo(() => {
    const cells = []
    let seed = 7
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const inFinder = (x, y) =>
      (x < 8 && y < 8) || (x >= QR_SIZE - 8 && y < 8) || (x < 8 && y >= QR_SIZE - 8)
    for (let y = 0; y < QR_SIZE; y += 1) {
      for (let x = 0; x < QR_SIZE; x += 1) {
        if (!inFinder(x, y) && rand() > 0.52) cells.push([x, y])
      }
    }
    return cells
  }, [])
}

function Finder({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="7" height="7" fill="currentColor" />
      <rect x="1" y="1" width="5" height="5" fill="var(--qc-kraft)" />
      <rect x="2" y="2" width="3" height="3" fill="currentColor" />
    </g>
  )
}

/** Thẻ giấy kraft buộc trên bó hoa, in QR — hình ảnh của "quét QR trên bó hoa". */
function QrTag({ effectId }) {
  const cells = useQrCells()
  const effect = getEffectById(effectId)
  return (
    <div className="qc-hero__art" aria-hidden style={{ '--thumb': effect?.thumb }}>
      <span className="qc-hero__string" />
      <div className="qc-tag">
        <span className="qc-tag__hole" />
        <svg className="qc-tag__qr" viewBox={`-1 -1 ${QR_SIZE + 2} ${QR_SIZE + 2}`} shapeRendering="crispEdges">
          {cells.map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />
          ))}
          <Finder x={0} y={0} />
          <Finder x={QR_SIZE - 7} y={0} />
          <Finder x={0} y={QR_SIZE - 7} />
        </svg>
        <span className="qc-tag__text">Quét để mở thiệp</span>
      </div>
      <div className="qc-hero__mini">
        <span className="qc-hero__mini-name">Gửi Mai Anh</span>
      </div>
    </div>
  )
}

const STEPS = [
  { title: 'Xem thử và chọn hiệu ứng', text: 'Chọn dịp tặng, lướt qua các hiệu ứng, gõ thử tên người nhận.' },
  { title: 'Nhắn shop đặt hoa', text: 'Gửi tin nhắn có sẵn hiệu ứng bạn chọn. Shop tạo mã QR với lời chúc thật của bạn.' },
  { title: 'Người nhận quét QR', text: 'Mã QR gắn trên bó hoa. Quét bằng camera điện thoại là thiệp 3D mở ra, kèm nhạc và hiệu ứng.' },
]

function CardHero({ effectId, onStart }) {
  return (
    <header className="qc-hero">
      <div className="qc-hero__copy">
        <DisplayHeading as="h1" size="hero" text="Thiệp QR 3D" onMount />
        <p className="qc-hero__lead text-lede">
          Bó hoa của QOA có thể kèm một tấm thẻ in mã QR. Người nhận quét mã, một tấm thiệp 3D mở ra trên điện thoại
          với tên của họ, lời chúc của bạn, âm nhạc và hiệu ứng.
        </p>
        <div className="qc-hero__start">
          <PrimaryCTA icon="play_circle" size="lg" onClick={onStart}>
            Xem thử các hiệu ứng
          </PrimaryCTA>
        </div>
      </div>
      <QrTag effectId={effectId} />
      <ol className="qc-steps" aria-label="Cách hoạt động">
        {STEPS.map((step, index) => (
          <li key={step.title} className="qc-step">
            <span className="qc-step__num" aria-hidden>{index + 1}</span>
            <div>
              <h2 className="qc-step__title">{step.title}</h2>
              <p className="qc-step__text">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </header>
  )
}

export default CardHero

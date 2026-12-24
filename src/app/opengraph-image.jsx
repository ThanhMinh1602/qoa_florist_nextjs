import { ImageResponse } from 'next/og'

export const alt = 'QOA Florist - Hoa handmade & thiệp QR'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Ảnh chia sẻ mặc định cho cả site (các route không có ảnh riêng sẽ thừa hưởng). Màu theo token public: giấy kem + hồng cánh hoa.
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center',
          padding: '0 96px', background: 'linear-gradient(135deg, #faf7f2 0%, #f3e3dc 100%)', color: '#2b2118',
        }}
      >
        <div style={{ display: 'flex', fontSize: 28, letterSpacing: 8, color: '#b4536b', textTransform: 'uppercase' }}>
          Atelier hoa
        </div>
        <div style={{ display: 'flex', fontSize: 132, fontWeight: 700, marginTop: 16 }}>QOA Florist</div>
        <div style={{ display: 'flex', fontSize: 44, marginTop: 24, color: '#5a4a3f' }}>Hoa handmade & thiệp QR lời chúc</div>
        <div style={{ display: 'flex', width: 160, height: 6, marginTop: 40, background: '#b4536b', borderRadius: 3 }} />
      </div>
    ),
    size,
  )
}

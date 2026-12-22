/**
 * Dải chữ chạy vô hạn (CSS transform, không JS mỗi frame). Nội dung lặp 2 lần — bản thứ hai `inert` + aria-hidden.
 * Chỉ để trang trí: mặc định aria-hidden; truyền `label` nếu muốn trình đọc màn hình đọc một lần.
 * speed = số giây cho một vòng. Giảm chuyển động → đứng yên, cuộn ngang bằng tay.
 */
export function Marquee({ speed = 48, reverse = false, pauseOnHover = true, label, className = '', children }) {
  return (
    <div
      className={['marquee', className].join(' ')}
      data-reverse={reverse || undefined}
      data-pause={pauseOnHover || undefined}
      style={{ '--marquee-duration': `${speed}s` }}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'marquee' : undefined}
    >
      <div className="marquee__track">
        <div className="marquee__group">{children}</div>
        <div className="marquee__group" aria-hidden="true" inert>
          {children}
        </div>
      </div>
    </div>
  )
}

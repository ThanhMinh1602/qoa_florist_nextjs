import { cx } from './cx'

/**
 * Thanh công cụ / bộ lọc phía trên bảng.
 *   <Toolbar sticky end={<Button icon="add">Tạo đơn</Button>}>
 *     <Input icon="search" placeholder="Tìm khách, SĐT…" aria-label="Tìm" className="w-full sm:w-64" />
 *     <Tabs variant="segmented" … />
 *   </Toolbar>
 * sticky: dính đầu vùng cuộn, nền glass (là chrome, không phải nội dung).
 */
function Toolbar({ children, end, sticky = false, className }) {
  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-2',
        sticky && 'glass-chrome sticky top-0 z-20 -mx-4 border-b px-4 py-2 lg:-mx-8 lg:px-8',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-2">{children}</div>
      {end ? <div className="flex shrink-0 flex-wrap items-center gap-2">{end}</div> : null}
    </div>
  )
}

export default Toolbar

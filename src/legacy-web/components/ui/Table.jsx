import { cx } from './cx'

/**
 * Bảng dữ liệu — không kẻ sọc, hàng phân cách bằng hairline.
 *   <Table dense maxHeight="70dvh">
 *     <thead><tr><Th>Khách</Th><Th numeric>Tổng</Th></tr></thead>
 *     <tbody><tr><Td>An</Td><Td numeric><MoneyText value={120000} /></Td></tr></tbody>
 *   </Table>
 * Cuộn ngang trên mobile. Header dính khi có maxHeight (bảng tự cuộn dọc bên trong).
 */
function Table({ dense = false, maxHeight, className, tableClassName, children, ...props }) {
  return (
    <div
      className={cx('overflow-auto rounded-2xl border border-line bg-surface-container-lowest shadow-card [-webkit-overflow-scrolling:touch]', className)}
      style={maxHeight ? { maxHeight } : undefined}
      data-scroll-lock-scrollable
    >
      <table
        data-dense={dense ? 'true' : undefined}
        className={cx('group/table w-full border-collapse text-left text-sm text-on-surface [&_tbody_tr]:border-t [&_tbody_tr]:border-line', tableClassName)}
        {...props}
      >
        {children}
      </table>
    </div>
  )
}

/** Ô tiêu đề. numeric → căn phải. */
export function Th({ numeric = false, align, className, children, ...props }) {
  return (
    <th
      scope="col"
      className={cx(
        'sticky top-0 z-10 whitespace-nowrap border-b border-line bg-surface-container-low px-4 py-2.5 text-xs font-semibold text-on-surface-variant group-data-[dense=true]/table:px-3 group-data-[dense=true]/table:py-2',
        (numeric || align === 'right') && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    >
      {children}
    </th>
  )
}

/** Ô dữ liệu. numeric → căn phải + tabular-nums. */
export function Td({ numeric = false, align, className, children, ...props }) {
  return (
    <td
      className={cx(
        'px-4 py-3 align-middle group-data-[dense=true]/table:px-3 group-data-[dense=true]/table:py-1.5 group-data-[dense=true]/table:text-[13px]',
        (numeric || align === 'right') && 'whitespace-nowrap text-right tabular-nums',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    >
      {children}
    </td>
  )
}

/** Hàng có hover; truyền onClick để cả hàng bấm được. */
export function Tr({ className, onClick, children, ...props }) {
  return (
    <tr
      className={cx('transition-colors hover:bg-surface-container-low/70', onClick && 'cursor-pointer', className)}
      onClick={onClick}
      {...props}
    >
      {children}
    </tr>
  )
}

export default Table

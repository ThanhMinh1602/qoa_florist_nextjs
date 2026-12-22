import { IconButton } from '../../../components/ui'

function AdminTablePagination({ page, total, pageSize, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(page * pageSize, total)

  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 text-[13px] tabular-nums text-on-surface-variant" aria-label="Phân trang bảng">
      <span>{from}–{to} / {total}</span>
      <div className="flex items-center gap-1">
        <IconButton variant="secondary" icon="chevron_left" label="Trang trước" disabled={page <= 1} onClick={() => onPageChange(page - 1)} />
        <span className="min-w-16 text-center">{page}/{totalPages}</span>
        <IconButton variant="secondary" icon="chevron_right" label="Trang sau" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} />
      </div>
    </nav>
  )
}

export default AdminTablePagination

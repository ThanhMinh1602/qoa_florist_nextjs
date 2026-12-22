import Modal from '../../../components/ui/Modal'
import MaterialIcon from '../../../components/common/MaterialIcon'

function ImportProgressModal({
  open,
  total,
  done,
  createdCount,
  errorCount,
  phase = 'importing',
  currentLabel = '',
}) {
  const safeTotal = Math.max(1, Number(total) || 1)
  const safeDone = Math.min(safeTotal, Math.max(0, Number(done) || 0))
  const percent = Math.round((safeDone / safeTotal) * 100)
  const isDone = phase === 'done'
  const isError = phase === 'error'

  return (
    <Modal open={open} dismissible={false} size="sm">
      <div>
        <div className="flex items-start gap-3">
          <div
            className={[
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
              isError ? 'bg-red-50 text-red-600' : isDone ? 'bg-emerald-50 text-emerald-700' : 'bg-primary/10 text-primary',
            ].join(' ')}
          >
            <MaterialIcon
              name={isError ? 'error' : isDone ? 'check_circle' : 'cloud_upload'}
              className={isDone || isError ? 'text-2xl' : 'animate-pulse text-2xl'}
            />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-on-surface">
              {isError ? 'Import gặp lỗi' : isDone ? 'Import hoàn tất' : 'Đang import đơn…'}
            </h3>
            <p className="mt-0.5 text-sm text-on-surface-variant">
              {isError
                ? currentLabel || 'Không hoàn thành được lô đơn.'
                : isDone
                  ? `Đã xử lý ${safeDone}/${safeTotal} đơn`
                  : currentLabel || `Đang gửi lên hệ thống…`}
            </p>
          </div>
          <span className="tabular-nums text-sm font-semibold text-primary">{percent}%</span>
        </div>

        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-container-high">
          <div
            className={[
              'h-full rounded-full transition-[width] duration-300 ease-out',
              isError ? 'bg-red-500' : isDone ? 'bg-emerald-500' : 'bg-primary',
            ].join(' ')}
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
          <span className="tabular-nums">
            {safeDone} / {safeTotal} đơn
          </span>
          <span>
            OK {createdCount}
            {errorCount ? ` · lỗi ${errorCount}` : ''}
          </span>
        </div>
      </div>
    </Modal>
  )
}

export default ImportProgressModal

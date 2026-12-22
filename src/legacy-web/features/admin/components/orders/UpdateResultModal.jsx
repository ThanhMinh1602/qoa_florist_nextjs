import { Button, Modal } from '../../../../components/ui'
import MaterialIcon from '../../../../components/common/MaterialIcon'

export const RETRY_STOCK = 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED'
export const RETRY_COLOR = 'COLOR_NOT_MATCHED'

function FailureLine({ result, label }) {
  return (
    <li className="py-2.5">
      <p className="text-body font-medium text-on-surface">{label}</p>
      <p className="mt-0.5 text-dense text-danger">{result.message || 'Không cập nhật được đơn.'}</p>
      {result.shortages?.length ? (
        <ul className="mt-1 space-y-0.5 text-dense text-warm-700">
          {result.shortages.map((item, index) => (
            <li key={`${item.productName}-${index}`}>
              {item.productName}{item.color ? ` (${item.color})` : ''}: còn <span className="font-num">{item.stock}</span>, cần{' '}
              <span className="font-num">{item.requested}</span>, sau đơn còn <span className="font-num">{item.remaining}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {result.mismatches?.length ? (
        <ul className="mt-1 space-y-0.5 text-dense text-warm-700">
          {result.mismatches.map((item, index) => (
            <li key={`${item.productName}-${index}`}>
              {item.productName}: màu “{item.color || 'chưa chọn'}” không có trong {(item.availableColors || []).join(', ') || 'danh mục'}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

/**
 * Kết quả cập nhật hàng loạt: liệt kê đơn lỗi theo từng đơn; đơn vướng 409 (kho âm / màu lạ) có nút xác nhận rồi thử lại.
 * state = { okCount, total, failed: [{ id, code, message, shortages, mismatches }], labelOf(id), decide(choice) }
 */
function UpdateResultModal({ state }) {
  const open = Boolean(state)
  const failed = state?.failed || []
  const stockCount = failed.filter((item) => item.code === RETRY_STOCK).length
  const colorCount = failed.filter((item) => item.code === RETRY_COLOR).length
  const single = state?.total === 1
  const title = single ? 'Cần xác nhận trước khi cập nhật' : `${state?.okCount || 0}/${state?.total || 0} đơn đã cập nhật`

  return (
    <Modal
      open={open}
      onClose={() => state?.decide('close')}
      title={title}
      description={single ? undefined : `${failed.length} đơn chưa cập nhật được. Kiểm tra từng đơn bên dưới.`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={() => state?.decide('close')}>Đóng</Button>
          {colorCount ? (
            <Button variant="secondary" icon="palette" onClick={() => state?.decide(RETRY_COLOR)}>
              Trừ vào màu mặc định{single ? '' : ` (${colorCount})`}
            </Button>
          ) : null}
          {stockCount ? (
            <Button icon="inventory" onClick={() => state?.decide(RETRY_STOCK)}>
              Vẫn cập nhật, cho kho âm{single ? '' : ` (${stockCount})`}
            </Button>
          ) : null}
        </>
      }
    >
      {failed.length ? (
        <>
          {stockCount ? (
            <p className="mb-2 flex items-start gap-2 rounded-field bg-warning-soft px-3 py-2 text-dense text-warning">
              <MaterialIcon name="warning" className="mt-px text-[1.1rem]" />
              Một số sản phẩm sẽ bị âm kho. Xác nhận nếu bạn sẽ bổ sung hàng sau.
            </p>
          ) : null}
          <ul className="divide-y divide-line">
            {failed.map((item) => <FailureLine key={item.id} result={item} label={state.labelOf(item.id)} />)}
          </ul>
        </>
      ) : null}
    </Modal>
  )
}

export default UpdateResultModal

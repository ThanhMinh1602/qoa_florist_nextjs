import { Button, Modal } from '../../../components/ui'

/** Hộp xác nhận dùng chung cho trang sản phẩm / danh mục / phụ kiện. `state` = { title, message, confirmLabel, danger, onConfirm } hoặc null. */
function CatalogConfirmModal({ state, busy = false, onClose }) {
  return (
    <Modal
      open={Boolean(state)}
      onClose={busy ? undefined : onClose}
      size="sm"
      title={state?.title}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button variant={state?.danger === false ? 'primary' : 'danger'} loading={busy} onClick={() => state?.onConfirm?.()}>
            {state?.confirmLabel || 'Đồng ý'}
          </Button>
        </>
      }
    >
      <p className="text-sm text-on-surface-variant">{state?.message}</p>
    </Modal>
  )
}

export default CatalogConfirmModal

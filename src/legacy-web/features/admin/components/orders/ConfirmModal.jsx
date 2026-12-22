import { useCallback, useRef, useState } from 'react'
import { Button, Modal } from '../../../../components/ui'

/**
 * Xác nhận bằng Modal (thay window.confirm / DialogContext cho việc phá huỷ).
 *   const { confirm, confirmDialog } = useConfirmModal()
 *   if (await confirm({ title, message, confirmLabel, danger: true })) …   // render {confirmDialog}
 */
export function useConfirmModal() {
  const [state, setState] = useState(null)
  const resolver = useRef(null)

  const confirm = useCallback((options) => new Promise((resolve) => {
    resolver.current = resolve
    setState(options)
  }), [])

  const settle = (value) => {
    resolver.current?.(value)
    resolver.current = null
    setState(null)
  }

  const confirmDialog = (
    <Modal
      open={Boolean(state)}
      onClose={() => settle(false)}
      title={state?.title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => settle(false)}>{state?.cancelLabel || 'Hủy'}</Button>
          <Button variant={state?.danger ? 'danger' : 'primary'} onClick={() => settle(true)}>{state?.confirmLabel || 'Đồng ý'}</Button>
        </>
      }
    >
      {state?.message ? <p className="whitespace-pre-line text-body text-warm-700">{state.message}</p> : null}
      {state?.children}
    </Modal>
  )

  return { confirm, confirmDialog }
}

export default useConfirmModal

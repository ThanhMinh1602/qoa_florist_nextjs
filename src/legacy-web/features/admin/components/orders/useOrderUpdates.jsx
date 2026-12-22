import { useCallback, useRef, useState } from 'react'
import { bulkUpdateCustomRequestsApi } from '../../../../api/customRequestsApi'
import { useToast } from '../../../../components/ui'
import UpdateResultModal, { RETRY_COLOR, RETRY_STOCK } from './UpdateResultModal'

const RETRY_FLAG = { [RETRY_STOCK]: 'confirmNegativeStock', [RETRY_COLOR]: 'confirmColorFallback' }

/**
 * Đổi nhanh trạng thái (giao / làm hàng / thanh toán / check cuối tháng) cho 1..n đơn qua bulk-update.
 * Mỗi đơn đi đúng logic PATCH; 409 kho âm / màu lạ → hộp thoại xác nhận rồi gửi lại riêng các đơn đó.
 *
 *   const { applyUpdate, resultDialog } = useOrderUpdates({ labelOf: (id) => '#QOA1', onUpdated: (orders) => … })
 *   const { updated, failedIds } = await applyUpdate([id], { shippingStatus: 'shipping' })
 *   … render {resultDialog}
 */
export function useOrderUpdates({ labelOf = (id) => id, onUpdated } = {}) {
  const toast = useToast()
  const [dialog, setDialog] = useState(null)
  const labelRef = useRef(labelOf)
  labelRef.current = labelOf
  const onUpdatedRef = useRef(onUpdated)
  onUpdatedRef.current = onUpdated

  const applyUpdate = useCallback(
    async (ids, set, { silent = false, title } = {}) => {
      const updated = {}
      const run = async (runIds, extra) => {
        const response = await bulkUpdateCustomRequestsApi(runIds, set, extra)
        const results = response.data?.results || []
        const okList = results.filter((item) => item.ok && item.data)
        okList.forEach((item) => { updated[item.id] = item.data })
        if (okList.length) onUpdatedRef.current?.(okList.map((item) => item.data))
        return results.filter((item) => !item.ok)
      }

      let failed
      try {
        failed = await run(ids, {})
      } catch (err) {
        if (!silent) toast.error('Không cập nhật được đơn', { description: err.message })
        return { updated, failedIds: [...ids], error: err }
      }

      // Còn đơn vướng 409 → hỏi, gửi lại đúng nhóm đó; các lỗi khác chỉ báo.
      while (failed.some((item) => RETRY_FLAG[item.code])) {
        const choice = await new Promise((resolve) => {
          setDialog({
            okCount: Object.keys(updated).length,
            total: ids.length,
            failed,
            labelOf: (id) => labelRef.current(id),
            decide: resolve,
          })
        })
        setDialog(null)
        if (!RETRY_FLAG[choice]) break
        const group = failed.filter((item) => item.code === choice)
        const rest = failed.filter((item) => item.code !== choice)
        try {
          failed = [...(await run(group.map((item) => item.id), { [RETRY_FLAG[choice]]: true })), ...rest]
        } catch (err) {
          toast.error('Không cập nhật được đơn', { description: err.message })
          break
        }
      }

      const okCount = Object.keys(updated).length
      const failedIds = ids.filter((id) => !updated[id])
      if (!silent) {
        if (!failedIds.length) {
          toast.success(ids.length === 1 ? 'Đã cập nhật đơn' : `Đã cập nhật ${okCount} đơn`, title ? { description: title } : undefined)
        } else if (okCount) {
          toast.info(`Đã cập nhật ${okCount}/${ids.length} đơn`, { description: `${failedIds.length} đơn giữ nguyên: ${failed[0]?.message || 'xem chi tiết từng đơn'}` })
        } else {
          toast.error('Không cập nhật được đơn', { description: failed[0]?.message })
        }
      }
      return { updated, failedIds }
    },
    [toast],
  )

  return { applyUpdate, resultDialog: <UpdateResultModal state={dialog} /> }
}

export default useOrderUpdates

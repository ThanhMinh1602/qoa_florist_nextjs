import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { bulkDeleteProductsApi, bulkUpdateProductsApi } from '../../../api/productsApi'
import { Button, IconButton, Modal, Select, useToast } from '../../../components/ui'
import { springs } from '../../../lib/motion'
import CatalogConfirmModal from './CatalogConfirmModal'
import MoneyInput from './MoneyInput'

/**
 * Hành động hàng loạt cho sản phẩm. `variant="inline"` = chỉ các nút (đặt trong DataTable bulkActions),
 * `variant="bar"` = thanh nổi dính đáy (lưới / mobile). Dialog nằm trong component nên dùng chung.
 */
function ProductBulkBar({ ids, categories = [], variant = 'bar', onClear, onDone }) {
  const toast = useToast()
  const count = ids.length
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null) // 'category' | 'price' | 'delete'
  const [categoryId, setCategoryId] = useState('')
  const [price, setPrice] = useState('')

  async function run(task, successTitle) {
    if (busy) return
    setBusy(true)
    try {
      await task()
      toast.success(successTitle)
      setDialog(null)
      setCategoryId('')
      setPrice('')
      await onDone?.()
    } catch (err) {
      toast.error('Không thể cập nhật', { description: err.message || 'Thử lại sau.' })
    } finally {
      setBusy(false)
    }
  }

  const setActive = (active) =>
    run(() => bulkUpdateProductsApi(ids, { active }), `${active ? 'Đã hiện' : 'Đã ẩn'} ${count} sản phẩm`)

  const actions = (
    <>
      <Button size="sm" variant="secondary" icon="visibility" disabled={busy} onClick={() => setActive(true)}>Hiện</Button>
      <Button size="sm" variant="secondary" icon="visibility_off" disabled={busy} onClick={() => setActive(false)}>Ẩn</Button>
      <Button size="sm" variant="secondary" icon="category" disabled={busy} onClick={() => setDialog('category')}>Thêm vào danh mục</Button>
      <Button size="sm" variant="secondary" icon="sell" disabled={busy} onClick={() => setDialog('price')}>Đổi giá</Button>
      <Button size="sm" variant="danger" icon="delete" disabled={busy} onClick={() => setDialog('delete')}>Xoá</Button>
    </>
  )

  const priceNumber = Number(price)
  const priceValid = price !== '' && Number.isFinite(priceNumber) && priceNumber >= 0

  return (
    <>
      {variant === 'inline' ? (
        actions
      ) : (
        <AnimatePresence>
          {count > 0 ? (
            <motion.div
              key="bulk-bar"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: springs.pop }}
              exit={{ opacity: 0, y: 16, transition: { duration: 0.12 } }}
              className="pointer-events-none sticky bottom-[calc(var(--admin-bottom-nav-offset,0px)+0.75rem)] z-30 mt-4 flex justify-center"
            >
              <div className="glass-popover pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto rounded-panel px-3 py-2" role="toolbar" aria-label="Thao tác hàng loạt">
                <span className="shrink-0 whitespace-nowrap text-sm font-medium text-on-surface">
                  Đã chọn <span className="font-num">{count}</span>
                </span>
                <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
                <IconButton icon="close" label="Bỏ chọn" size="sm" onClick={onClear} />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      )}

      <Modal
        open={dialog === 'category'}
        onClose={busy ? undefined : () => setDialog(null)}
        size="sm"
        title="Thêm vào danh mục"
        description={`${count} sản phẩm đã chọn sẽ được thêm vào danh mục này (không bỏ danh mục cũ).`}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setDialog(null)}>Hủy</Button>
            <Button loading={busy} disabled={!categoryId} onClick={() => run(() => bulkUpdateProductsApi(ids, { categoryId }), `Đã thêm ${count} sản phẩm vào danh mục`)}>Thêm</Button>
          </>
        }
      >
        <Select
          label="Danh mục"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          options={[{ value: '', label: 'Chọn danh mục…' }, ...categories.map((item) => ({ value: item.id, label: item.name }))]}
        />
      </Modal>

      <Modal
        open={dialog === 'price'}
        onClose={busy ? undefined : () => setDialog(null)}
        size="sm"
        title="Đổi giá bán"
        description={`Đặt cùng một giá bán cho ${count} sản phẩm đã chọn.`}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setDialog(null)}>Hủy</Button>
            <Button loading={busy} disabled={!priceValid} onClick={() => run(() => bulkUpdateProductsApi(ids, { sellPrice: priceNumber }), `Đã đổi giá ${count} sản phẩm`)}>Đổi giá</Button>
          </>
        }
      >
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Giá bán mới (₫)</span>
          <MoneyInput
            autoFocus
            value={price}
            onChange={setPrice}
            aria-label="Giá bán mới"
            className="h-11 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-right text-sm tabular-nums outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
          />
        </label>
      </Modal>

      <CatalogConfirmModal
        busy={busy}
        onClose={() => setDialog(null)}
        state={
          dialog === 'delete'
            ? {
                title: `Xoá ${count} sản phẩm?`,
                message: 'Các sản phẩm sẽ biến mất khỏi danh sách quản lý và shop (xoá mềm, không xoá vĩnh viễn).',
                confirmLabel: `Xoá ${count} sản phẩm`,
                onConfirm: () =>
                  run(async () => {
                    await bulkDeleteProductsApi(ids)
                    onClear?.()
                  }, `Đã xoá ${count} sản phẩm`),
              }
            : null
        }
      />
    </>
  )
}

export default ProductBulkBar

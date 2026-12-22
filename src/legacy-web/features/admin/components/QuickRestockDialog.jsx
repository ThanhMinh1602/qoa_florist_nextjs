import { useEffect, useMemo, useState } from 'react'
import NumericInput from '../../../components/common/NumericInput'
import { Button, Modal } from '../../../components/ui'
import { normalizeColorStock } from '../../../utils/productColors'
import { AnimatedNumber } from './productStock'

const inputClass =
  'h-11 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-center text-sm tabular-nums outline-none transition hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12 disabled:bg-surface-container-low'

function buildRows(product) {
  const colors = Array.isArray(product?.colors) ? product.colors : []
  if (colors.length) {
    return colors.map((color) => ({
      key: String(color.id || color.name || ''),
      colorId: String(color.id || ''),
      label: String(color.name || '').trim() || 'Màu',
      hex: color.hex || '',
      current: normalizeColorStock(color.stock, 0),
      qty: '',
    }))
  }
  return [{
    key: 'stock',
    colorId: '',
    label: 'Tồn kho',
    hex: '',
    current: normalizeColorStock(product?.stock, 0),
    qty: '',
  }]
}

function QuickRestockDialog({ open, product, busy = false, error = '', onClose, onSubmit }) {
  const [rows, setRows] = useState([])
  const productId = product?.id || product?._id || null

  // Reset typed rows only on open / product switch, not when SWR revalidates the same product.
  useEffect(() => {
    if (!open || !product) return
    setRows(buildRows(product))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, productId])

  const hasColors = Array.isArray(product?.colors) && product.colors.length > 0
  const totalAdd = useMemo(
    () => rows.reduce((sum, row) => sum + Math.max(0, Number(row.qty) || 0), 0),
    [rows],
  )
  const nextTotal = useMemo(
    () => rows.reduce((sum, row) => sum + row.current + Math.max(0, Number(row.qty) || 0), 0),
    [rows],
  )

  function setQty(index, raw) {
    const digits = String(raw || '').replace(/[^\d]/g, '')
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, qty: digits } : row)))
  }

  function handleSubmit(event) {
    event?.preventDefault()
    if (!product || busy || totalAdd <= 0) return
    if (hasColors) {
      onSubmit?.({
        colors: rows
          .filter((row) => row.colorId && Number(row.qty) > 0)
          .map((row) => ({ id: row.colorId, qty: Math.trunc(Number(row.qty)) })),
      })
      return
    }
    onSubmit?.({ qty: Math.trunc(Number(rows[0]?.qty) || 0) })
  }

  return (
    <Modal
      open={Boolean(open && product)}
      onClose={busy ? undefined : onClose}
      size="sm"
      title="Nhập kho nhanh"
      description={product ? `${product.name}${product.code ? ` · ${product.code}` : ''}` : undefined}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button icon="add_box" loading={busy} disabled={totalAdd <= 0} onClick={handleSubmit}>
            {busy ? 'Đang lưu...' : 'Cộng tồn'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <p className="text-sm text-on-surface-variant">
          Nhập số lượng vừa về — hệ thống sẽ <strong className="font-semibold text-on-surface">cộng thêm</strong> vào tồn hiện tại.
        </p>

        <div className="space-y-2">
          {rows.map((row, index) => {
            const add = Math.max(0, Number(row.qty) || 0)
            return (
              <div
                key={row.key || index}
                className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-center gap-2 rounded-xl border border-line bg-surface-container-low px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    {row.hex ? (
                      <span
                        className="h-4 w-4 shrink-0 rounded-full ring-1 ring-line-strong"
                        style={{ backgroundColor: row.hex }}
                        title={row.label}
                        aria-hidden
                      />
                    ) : null}
                    <p className="truncate text-sm font-semibold text-on-surface">{row.label}</p>
                  </div>
                  <p className={`mt-0.5 text-xs tabular-nums ${row.current < 0 ? 'font-semibold text-danger' : 'text-on-surface-variant'}`}>
                    Hiện {row.current}
                    {add > 0 ? <span className="text-primary"> → {row.current + add}</span> : null}
                  </p>
                </div>
                <NumericInput
                  autoFocus={index === 0}
                  value={row.qty}
                  onChange={(raw) => setQty(index, raw)}
                  placeholder="+0"
                  aria-label={`Số nhập ${row.label}`}
                  className={inputClass}
                  disabled={busy}
                />
                <span className="shrink-0 text-xs font-medium text-outline">cái</span>
              </div>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/5 px-3 py-2 text-sm">
          <span className="text-on-surface-variant">
            Tổng nhập: <strong className="tabular-nums text-primary">+<AnimatedNumber from={totalAdd} value={totalAdd} /></strong>
          </span>
          <span className="text-on-surface-variant">
            Tồn sau:{' '}
            <strong className="font-semibold"><AnimatedNumber from={nextTotal} value={nextTotal} className={nextTotal < 0 ? 'text-danger' : 'text-on-surface'} /></strong>
          </span>
        </div>

        {error ? (
          <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error}</p>
        ) : null}
      </form>
    </Modal>
  )
}

export default QuickRestockDialog

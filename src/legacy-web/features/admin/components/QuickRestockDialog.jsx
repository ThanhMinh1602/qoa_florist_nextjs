import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import NumericInput from '../../../components/common/NumericInput'
import { overlayFade, sheetEnter } from '../../../lib/motion'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { normalizeColorStock } from '../../../utils/productColors'

const inputClass =
  'w-full rounded-xl border border-outline-variant/25 bg-white/50 px-3 py-2.5 text-center text-sm tabular-nums outline-none backdrop-blur-sm focus:ring-2 focus:ring-primary/20'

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
  useScrollLock(open)
  const [rows, setRows] = useState([])

  useEffect(() => {
    if (!open || !product) return
    setRows(buildRows(product))
  }, [open, product])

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
    event.preventDefault()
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
    <AnimatePresence>
      {open && product ? (
        <motion.div
          className="fixed inset-0 z-[90] flex items-end justify-center p-0 md:items-center md:p-4"
          {...overlayFade}
        >
          <button
            type="button"
            className="absolute inset-0 bg-on-surface/40 backdrop-blur-sm"
            aria-label="Đóng"
            disabled={busy}
            onClick={onClose}
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-restock-title"
            className="relative z-10 w-full max-w-md overflow-hidden rounded-t-3xl border border-white/50 bg-surface-container-lowest/95 shadow-2xl backdrop-blur-2xl md:rounded-2xl"
            {...sheetEnter}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/40 px-5 py-4">
              <div className="min-w-0">
                <h3 id="quick-restock-title" className="text-lg font-semibold text-on-surface">
                  Nhập kho nhanh
                </h3>
                <p className="mt-1 truncate text-sm font-medium text-primary">{product.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-on-surface-variant">{product.code || '—'}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/50 bg-white/35 text-outline backdrop-blur-md transition hover:bg-white/60 hover:text-on-surface disabled:opacity-50"
                aria-label="Đóng"
              >
                <MaterialIcon name="close" className="text-xl" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="max-h-[70vh] space-y-3 overflow-y-auto px-5 py-4">
              <p className="text-xs text-on-surface-variant">
                Nhập số lượng vừa về — hệ thống sẽ <strong className="font-semibold text-on-surface">cộng thêm</strong> vào tồn hiện tại.
              </p>

              <div className="space-y-2">
                {rows.map((row, index) => {
                  const add = Math.max(0, Number(row.qty) || 0)
                  return (
                    <div
                      key={row.key || index}
                      className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-center gap-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low/40 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                          {row.hex ? (
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-outline-variant/30"
                              style={{ backgroundColor: row.hex }}
                              aria-hidden
                            />
                          ) : null}
                          <p className="truncate text-sm font-semibold text-on-surface">{row.label}</p>
                        </div>
                        <p className="mt-0.5 text-[11px] tabular-nums text-on-surface-variant">
                          Hiện {row.current}
                          {add > 0 ? (
                            <span className="text-primary"> → {row.current + add}</span>
                          ) : null}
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
                      <span className="shrink-0 text-[11px] font-medium text-outline">cái</span>
                    </div>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/5 px-3 py-2 text-xs">
                <span className="text-on-surface-variant">
                  Tổng nhập: <strong className="tabular-nums text-primary">+{totalAdd}</strong>
                </span>
                <span className="text-on-surface-variant">
                  Tồn sau:{' '}
                  <strong className={`tabular-nums ${nextTotal < 0 ? 'text-red-600' : 'text-on-surface'}`}>
                    {nextTotal}
                  </strong>
                </span>
              </div>

              {error ? (
                <p className="rounded-xl bg-red-50/90 px-3 py-2 text-sm text-red-600" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 pb-1 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="rounded-xl border border-outline-variant/30 px-4 py-2.5 text-sm font-medium text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy || totalAdd <= 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50"
                >
                  <MaterialIcon name="add_box" className="text-lg" />
                  {busy ? 'Đang lưu...' : 'Cộng tồn'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

export default QuickRestockDialog

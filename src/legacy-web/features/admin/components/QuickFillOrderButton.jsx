import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ImeTextarea } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { modalEnter, overlayFade } from '../../../lib/motion'
import { parseQuickOrderFill, QUICK_ORDER_SAMPLE } from '../../../utils/quickOrderFill'

function QuickFillOrderButton({ products, onApply, className = '' }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [errors, setErrors] = useState([])
  const [copied, setCopied] = useState(false)
  const triggerRef = useRef(null)
  const inputRef = useRef(null)
  useScrollLock(open)

  useEffect(() => {
    if (!open) return undefined
    const frame = requestAnimationFrame(() => inputRef.current?.focus())
    function onKeyDown(event) {
      if (event.key === 'Escape' && !event.isComposing) close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function close() {
    setOpen(false)
    setErrors([])
    triggerRef.current?.focus()
  }

  function apply() {
    const result = parseQuickOrderFill(text, products)
    if (result.errors.length) {
      setErrors(result.errors)
      return
    }
    onApply(result)
    setText('')
    close()
  }

  async function copySample() {
    try {
      await navigator.clipboard.writeText(QUICK_ORDER_SAMPLE)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setText(QUICK_ORDER_SAMPLE)
      inputRef.current?.focus()
    }
  }

  return <>
    <button
      ref={triggerRef}
      type="button"
      onClick={() => { setErrors([]); setOpen(true) }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${className}`}
    >
      <MaterialIcon name="auto_fix_high" className="text-base" />
      Điền nhanh
    </button>
    {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {open && <motion.div className="fixed inset-0 z-[120] flex items-end justify-center p-0 sm:items-center sm:p-4" {...overlayFade}>
          <button type="button" className="absolute inset-0 bg-on-surface/45 backdrop-blur-sm" aria-label="Đóng điền nhanh" onClick={close} />
          <motion.div role="dialog" aria-modal="true" aria-labelledby="quick-fill-order-title" {...modalEnter}
            className="relative z-10 flex max-h-[min(92dvh,48rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-white/50 bg-surface-container-lowest shadow-2xl sm:rounded-2xl">
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-outline-variant/20 px-4 py-3 sm:px-5">
              <div>
                <h2 id="quick-fill-order-title" className="font-display text-lg text-primary">Điền nhanh đơn hàng</h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">Dán thông tin theo mẫu, kiểm tra lại rồi bấm Điền vào đơn.</p>
              </div>
              <button type="button" onClick={close} aria-label="Đóng" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low">
                <MaterialIcon name="close" className="text-xl" />
              </button>
            </header>
            <div data-scroll-lock-scrollable className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
              <div className="rounded-xl border border-outline-variant/25 bg-surface-container-low p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-on-surface">Mẫu nội dung</h3>
                  <button type="button" onClick={copySample} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10">
                    <MaterialIcon name={copied ? 'check' : 'content_copy'} className="text-sm" />{copied ? 'Đã sao chép' : 'Sao chép mẫu'}
                  </button>
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-5 text-on-surface-variant">{QUICK_ORDER_SAMPLE}</pre>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-on-surface">Thông tin đơn hàng</span>
                <ImeTextarea ref={inputRef} value={text} onDraftChange={(event) => { setText(event.target.value); if (errors.length) setErrors([]) }} rows={9}
                  placeholder={'Tên: ...\nSố điện thoại: ...\nĐịa chỉ: ...'}
                  className="w-full resize-y rounded-xl border border-outline-variant/30 bg-white px-3 py-2.5 font-mono text-[13px] leading-6 text-on-surface outline-none placeholder:text-outline/60 focus:border-primary/40 focus:ring-2 focus:ring-primary/15" />
              </label>
              <p className="text-[11px] leading-relaxed text-on-surface-variant">Chỉ dòng Tên là bắt buộc; các dòng khác có thể bỏ. Lặp lại dòng Sản phẩm nếu đơn có nhiều món. Những ô không có trong đoạn dán sẽ giữ nguyên; nếu có Sản phẩm, danh sách hiện tại sẽ được thay thế. Giá nhập bằng đồng, ngày theo dd/mm/yyyy.</p>
              {errors.length > 0 && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <p className="font-semibold">Kiểm tra lại nội dung:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
              </div>}
            </div>
            <footer className="flex shrink-0 justify-end gap-2 border-t border-outline-variant/20 px-4 py-3 sm:px-5">
              <button type="button" onClick={close} className="rounded-xl border border-outline-variant/30 px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-low">Hủy</button>
              <button type="button" onClick={apply} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-container">Điền vào đơn</button>
            </footer>
          </motion.div>
        </motion.div>}
      </AnimatePresence>, document.body)}
  </>
}

export default QuickFillOrderButton

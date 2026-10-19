import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ImeTextarea } from '../../../components/common/ImeTextField'
import { fetchAccessoriesApi } from '../../../api/accessoriesApi'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { modalEnter, overlayFade } from '../../../lib/motion'
import { getAuthToken } from '../../../utils/authStorage'
import { parseQuickOrderFill, QUICK_ORDER_SAMPLE } from '../../../utils/quickOrderFill'

const textareaClass = 'w-full resize-y rounded-xl border border-outline-variant/30 bg-white px-3 py-2.5 text-[13px] leading-6 text-on-surface outline-none placeholder:text-outline/60 focus:border-primary/40 focus:ring-2 focus:ring-primary/15'

function QuickFillOrderButton({ products = [], onApply, className = '' }) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('ai')
  const [aiInput, setAiInput] = useState('')
  const [aiText, setAiText] = useState('')
  const [selectedOrderIndex, setSelectedOrderIndex] = useState(0)
  const [formText, setFormText] = useState('')
  const [accessories, setAccessories] = useState([])
  const [aiMatchedProducts, setAiMatchedProducts] = useState([])
  const [aiMatchedAccessories, setAiMatchedAccessories] = useState([])
  const [errors, setErrors] = useState([])
  const [catalogWarnings, setCatalogWarnings] = useState([])
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)
  const triggerRef = useRef(null)
  const aiInputRef = useRef(null)
  const formInputRef = useRef(null)
  const requestRef = useRef(null)
  useScrollLock(open)
  const aiBlocks = aiText.trim().split(/\n\s*\n/u).filter(Boolean)
  const activeOrderIndex = Math.min(selectedOrderIndex, Math.max(0, aiBlocks.length - 1))

  useEffect(() => {
    if (!open) return undefined
    let active = true
    fetchAccessoriesApi(true)
      .then((response) => { if (active) setAccessories(response.data || []) })
      .catch(() => { if (active) setAccessories([]) })
    return () => { active = false }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const frame = requestAnimationFrame(() => (tab === 'ai' ? aiInputRef : formInputRef).current?.focus())
    function onKeyDown(event) {
      if (event.key === 'Escape' && !event.isComposing) close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, tab])

  function close() {
    requestRef.current?.abort()
    requestRef.current = null
    setLoading(false)
    setOpen(false)
    setErrors([])
    setCatalogWarnings([])
    triggerRef.current?.focus()
  }

  function switchTab(next) {
    if (next === tab) return
    requestRef.current?.abort()
    requestRef.current = null
    setLoading(false)
    setErrors([])
    setCatalogWarnings([])
    setTab(next)
  }

  function apply() {
    const productCatalog = tab === 'ai' ? [...aiMatchedProducts, ...products] : products
    const accessoryCatalog = tab === 'ai' ? [...aiMatchedAccessories, ...accessories] : accessories
    const result = parseQuickOrderFill(tab === 'ai' ? aiBlocks[activeOrderIndex] : formText, productCatalog, accessoryCatalog)
    if (result.errors.length) {
      setErrors(result.errors)
      return
    }
    onApply(result)
    if (tab === 'ai') {
      if (aiBlocks.length > 1) setSelectedOrderIndex((activeOrderIndex + 1) % aiBlocks.length)
      else {
        setAiInput('')
        setAiText('')
        setSelectedOrderIndex(0)
      }
    } else {
      setFormText('')
    }
    close()
  }

  async function generate() {
    const input = aiInput.trim()
    if (!input || loading) return
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setErrors([])
    setCatalogWarnings([])
    setAiText('')
    setSelectedOrderIndex(0)
    setAiMatchedProducts([])
    setAiMatchedAccessories([])
    try {
      const response = await fetch('/api/orders/quick-fill-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ input }),
        signal: controller.signal,
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        setErrors([payload.message || 'Không thể phân tích đơn hàng.', ...(Array.isArray(payload.details) ? payload.details : [])])
        return
      }
      const matchedProducts = payload.matchedProducts || []
      const matchedAccessories = payload.matchedAccessories || []
      setAiMatchedProducts(matchedProducts)
      setAiMatchedAccessories(matchedAccessories)
      setCatalogWarnings([
        ...(payload.customProducts || []).map((name) => `Sản phẩm “${name}” chưa có trong catalog; sẽ thêm tùy chỉnh vào đơn.`),
        ...(payload.customAccessories || []).map((name) => `Phụ kiện “${name}” chưa có trong catalog; sẽ thêm riêng vào đơn.`),
      ])
      setAiText(payload.text || '')
      const blocks = String(payload.text || '').trim().split(/\n\s*\n/u).filter(Boolean)
      const validationErrors = blocks.flatMap((block, index) => parseQuickOrderFill(block, [...matchedProducts, ...products], [...matchedAccessories, ...accessories]).errors.map((error) => blocks.length > 1 ? `Đơn ${index + 1}: ${error}` : error))
      if (validationErrors.length) setErrors(validationErrors)
    } catch (error) {
      if (error.name !== 'AbortError') setErrors([error.message || 'Không thể phân tích đơn hàng.'])
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null
        setLoading(false)
      }
    }
  }

  async function copySample() {
    try {
      await navigator.clipboard.writeText(QUICK_ORDER_SAMPLE)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setFormText(QUICK_ORDER_SAMPLE)
      formInputRef.current?.focus()
    }
  }

  return <>
    <button ref={triggerRef} type="button" onClick={() => { setErrors([]); setTab('ai'); setOpen(true) }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${className}`}>
      <MaterialIcon name="auto_fix_high" className="text-base" />Điền nhanh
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
                <p className="mt-0.5 text-xs text-on-surface-variant">Nhập thông tin, xem lại kết quả rồi điền vào đơn.</p>
              </div>
              <button type="button" onClick={close} aria-label="Đóng" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low">
                <MaterialIcon name="close" className="text-xl" />
              </button>
            </header>
            <div role="tablist" aria-label="Cách điền nhanh" className="flex shrink-0 gap-1 border-b border-outline-variant/20 px-4 pt-2 sm:px-5">
              <button type="button" role="tab" aria-selected={tab === 'ai'} onClick={() => switchTab('ai')}
                className={`inline-flex items-center gap-1.5 rounded-t-xl border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${tab === 'ai' ? 'border-primary bg-primary/5 text-primary' : 'border-transparent text-on-surface-variant hover:bg-surface-container-low'}`}>
                <MaterialIcon name="auto_awesome" className="text-lg" />Dùng AI
              </button>
              <button type="button" role="tab" aria-selected={tab === 'form'} onClick={() => switchTab('form')}
                className={`inline-flex items-center gap-1.5 rounded-t-xl border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${tab === 'form' ? 'border-primary bg-primary/5 text-primary' : 'border-transparent text-on-surface-variant hover:bg-surface-container-low'}`}>
                <MaterialIcon name="edit_note" className="text-lg" />Nhập theo form
              </button>
            </div>
            <div data-scroll-lock-scrollable className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
              {tab === 'ai' ? <>
                <div className="rounded-xl border border-primary/15 bg-primary/5 px-3 py-2.5 text-xs leading-relaxed text-on-surface-variant">
                  Dán nội dung đơn hàng tự nhiên, không cần theo mẫu. Nội dung sẽ được gửi đến Google AI Studio (Gemini) để phân tích; bạn có thể sửa kết quả trước khi điền.
                </div>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-on-surface">Thông tin đơn hàng</span>
                  <ImeTextarea ref={aiInputRef} value={aiInput} onDraftChange={(event) => { setAiInput(event.target.value); setAiText(''); setSelectedOrderIndex(0); setAiMatchedProducts([]); setAiMatchedAccessories([]); setCatalogWarnings([]); setErrors([]) }} rows={8}
                    placeholder="Ví dụ: Khách Nguyễn Thanh Minh, số 0901234567, giao bó hồng đỏ ngày 25/10, đã cọc 100k..." className={textareaClass} />
                </label>
                <button type="button" onClick={generate} disabled={loading || !aiInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50">
                  <MaterialIcon name={loading ? 'progress_activity' : 'auto_awesome'} className={`text-lg ${loading ? 'animate-spin' : ''}`} />
                  {loading ? 'Đang phân tích...' : 'Phân tích bằng AI'}
                </button>
                {aiBlocks.length > 1 && <div className="flex flex-wrap items-center gap-1.5" aria-label="Chọn đơn hàng để điền">
                  <span className="mr-1 text-xs text-on-surface-variant">Điền từng đơn:</span>
                  {aiBlocks.map((_, index) => <button key={index} type="button" onClick={() => { setSelectedOrderIndex(index); setErrors([]) }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${activeOrderIndex === index ? 'border-primary bg-primary/10 text-primary' : 'border-outline-variant/30 text-on-surface-variant hover:bg-surface-container-low'}`}>Đơn {index + 1}</button>)}
                </div>}
                {aiText && <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-on-surface">Kết quả AI · kiểm tra và sửa nếu cần</span>
                  <ImeTextarea value={aiText} onDraftChange={(event) => { setAiText(event.target.value); setCatalogWarnings([]); setErrors([]) }} rows={8} className={`${textareaClass} font-mono`} />
                </label>}
                {catalogWarnings.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <p className="font-semibold">Chưa có trong catalog:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">{catalogWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                </div>}
              </> : <>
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
                  <span className="mb-1 block text-xs font-semibold text-on-surface">Thông tin đơn hàng theo mẫu</span>
                  <ImeTextarea ref={formInputRef} value={formText} onDraftChange={(event) => { setFormText(event.target.value); setErrors([]) }} rows={9}
                    placeholder={'Tên: ...\nSố điện thoại: ...\nĐịa chỉ: ...'} className={`${textareaClass} font-mono`} />
                </label>
                <p className="text-[11px] leading-relaxed text-on-surface-variant">Chỉ dòng Tên là bắt buộc. Lặp lại dòng Sản phẩm hoặc Yêu cầu thêm nếu có nhiều món; đặt Ghi chú SP ngay sau sản phẩm tương ứng. Các thuộc tính có thể ngăn bằng dấu phẩy, gạch ngang hoặc chấm phẩy. Những ô không có trong đoạn dán sẽ giữ nguyên. Giá nhập bằng đồng; ngày có thể là dd/mm/yyyy hoặc dd/mm (tự lấy năm hiện tại).</p>
              </>}
              {errors.length > 0 && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <p className="font-semibold">Kiểm tra lại nội dung:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">{errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}</ul>
              </div>}
            </div>
            <footer className="flex shrink-0 justify-end gap-2 border-t border-outline-variant/20 px-4 py-3 sm:px-5">
              <button type="button" onClick={close} className="rounded-xl border border-outline-variant/30 px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-low">Hủy</button>
              <button type="button" onClick={apply} disabled={loading || !(tab === 'ai' ? aiText : formText).trim()}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50">{tab === 'ai' && aiBlocks.length > 1 ? `Điền đơn ${activeOrderIndex + 1}` : 'Điền vào đơn'}</button>
            </footer>
          </motion.div>
        </motion.div>}
      </AnimatePresence>, document.body)}
  </>
}

export default QuickFillOrderButton

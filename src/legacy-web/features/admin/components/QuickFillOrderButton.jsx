import { useEffect, useRef, useState } from 'react'
import { ImeTextarea } from '../../../components/common/ImeTextField'
import { fetchAccessoriesApi } from '../../../api/accessoriesApi'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Button, Modal, Tabs } from '../../../components/ui'
import { getAuthToken } from '../../../utils/authStorage'
import { parseQuickOrderFill, QUICK_ORDER_SAMPLE } from '../../../utils/quickOrderFill'

const textareaClass = 'w-full resize-y rounded-xl border border-line-strong bg-surface-container-lowest px-3 py-2.5 text-[13px] leading-6 text-on-surface outline-none placeholder:text-outline/60 focus:border-primary/40 focus:ring-2 focus:ring-primary/15'

function QuickFillOrderButton({ products = [], onApply, className = '', variant = 'secondary', size = 'md' }) {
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
    return () => cancelAnimationFrame(frame)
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
      setCatalogWarnings([])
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
    <Button ref={triggerRef} variant={variant} size={size} icon="auto_fix_high" className={className} onClick={() => { setErrors([]); setTab('ai'); setOpen(true) }}>
      Điền nhanh
    </Button>
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Điền nhanh đơn hàng"
      description="Nhập thông tin, xem lại kết quả rồi điền vào đơn."
      footer={
        <>
          <Button variant="secondary" onClick={close}>Hủy</Button>
          <Button onClick={apply} disabled={loading || !(tab === 'ai' ? aiText : formText).trim()}>
            {tab === 'ai' && aiBlocks.length > 1 ? `Điền đơn ${activeOrderIndex + 1}` : 'Điền vào đơn'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Tabs
          label="Cách điền nhanh"
          value={tab}
          onChange={switchTab}
          items={[{ value: 'ai', label: 'Dùng AI' }, { value: 'form', label: 'Nhập theo form' }]}
        />

              {tab === 'ai' ? <>
                <div className="rounded-xl border border-primary/15 bg-primary/5 px-3 py-2.5 text-xs leading-relaxed text-on-surface-variant">
                  Dán nội dung đơn hàng tự nhiên, không cần theo mẫu. Nội dung sẽ được gửi đến Google AI Studio (Gemini) để phân tích; bạn có thể sửa kết quả trước khi điền.
                </div>
                <label className="block">
                  <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Thông tin đơn hàng</span>
                  <ImeTextarea ref={aiInputRef} value={aiInput} onDraftChange={(event) => { setAiInput(event.target.value); setAiText(''); setSelectedOrderIndex(0); setAiMatchedProducts([]); setAiMatchedAccessories([]); setCatalogWarnings([]); setErrors([]) }} rows={8}
                    placeholder="Ví dụ: Khách Nguyễn Thanh Minh, số 0901234567, giao bó hồng đỏ ngày 25/10, đã cọc 100k..." className={textareaClass} />
                </label>
                <button type="button" onClick={generate} disabled={loading || !aiInput.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50">
                  <MaterialIcon name={loading ? 'progress_activity' : 'auto_awesome'} className={`text-lg ${loading ? 'animate-spin' : ''}`} />
                  {loading ? 'Đang phân tích...' : 'Phân tích bằng AI'}
                </button>
                {aiBlocks.length > 1 && <div className="flex flex-wrap items-center gap-1.5" aria-label="Chọn đơn hàng để điền">
                  <span className="mr-1 text-xs text-on-surface-variant">Điền từng đơn:</span>
                  {aiBlocks.map((_, index) => <button key={index} type="button" onClick={() => { setSelectedOrderIndex(index); setErrors([]) }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${activeOrderIndex === index ? 'border-primary bg-primary/10 text-primary' : 'border-line-strong text-on-surface-variant hover:bg-surface-container-low'}`}>Đơn {index + 1}</button>)}
                </div>}
                {aiText && <label className="block">
                  <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Kết quả AI · kiểm tra và sửa nếu cần</span>
                  <ImeTextarea value={aiText} onDraftChange={(event) => { setAiText(event.target.value); setCatalogWarnings([]); setErrors([]) }} rows={8} className={`${textareaClass} font-mono`} />
                </label>}
                {catalogWarnings.length > 0 && <div className="rounded-xl border border-warning/25 bg-warning-soft px-3 py-2 text-[13px] text-warning">
                  <p className="font-semibold">Chưa có trong catalog:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">{catalogWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                </div>}
              </> : <>
                <div className="rounded-xl border border-line bg-surface-container-low p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-on-surface">Mẫu nội dung</h3>
                    <button type="button" onClick={copySample} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10">
                      <MaterialIcon name={copied ? 'check' : 'content_copy'} className="text-sm" />{copied ? 'Đã sao chép' : 'Sao chép mẫu'}
                    </button>
                  </div>
                  <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-5 text-on-surface-variant">{QUICK_ORDER_SAMPLE}</pre>
                </div>
                <label className="block">
                  <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Thông tin đơn hàng theo mẫu</span>
                  <ImeTextarea ref={formInputRef} value={formText} onDraftChange={(event) => { setFormText(event.target.value); setErrors([]) }} rows={9}
                    placeholder={'Tên: ...\nSố điện thoại: ...\nĐịa chỉ: ...'} className={`${textareaClass} font-mono`} />
                </label>
                <p className="text-xs leading-relaxed text-on-surface-variant">Chỉ dòng Tên là bắt buộc. Tên sản phẩm, thiệp và phụ kiện phải khớp danh mục hiện có. Lặp lại dòng Sản phẩm hoặc Yêu cầu thêm nếu có nhiều món; đặt Ghi chú SP ngay sau sản phẩm tương ứng. Những ô không có trong đoạn dán sẽ giữ nguyên. Giá nhập bằng đồng; ngày có thể là dd/mm/yyyy hoặc dd/mm (tự lấy năm hiện tại).</p>
              </>}
              {errors.length > 0 && <div role="alert" className="rounded-xl border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] text-danger">
                <p className="font-semibold">Kiểm tra lại nội dung:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">{errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}</ul>
              </div>}
                  </div>
    </Modal>
  </>
}

export default QuickFillOrderButton

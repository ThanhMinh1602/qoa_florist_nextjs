import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { apiRequest } from '../../../api/client'
import MaterialIcon from '../../../components/common/MaterialIcon'

const SUGGESTIONS = [
  'Hôm nay có bao nhiêu đơn cần giao?',
  'Tháng này sổ quỹ thu chi thế nào?',
  'Có bao nhiêu sản phẩm sắp hết hàng?',
]
const POSITION_KEY = 'qoa-admin-assistant-position'
const ICON_SIZE = 56
const EDGE_GAP = 12
const PANEL_GAP = 12

function bottomNavOffset() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--admin-bottom-nav-offset')) || 0
}

function clampIconPosition(position) {
  return {
    x: Math.min(Math.max(EDGE_GAP, position.x), Math.max(EDGE_GAP, window.innerWidth - ICON_SIZE - EDGE_GAP)),
    y: Math.min(Math.max(EDGE_GAP, position.y), Math.max(EDGE_GAP, window.innerHeight - bottomNavOffset() - ICON_SIZE - EDGE_GAP)),
  }
}

const WELCOME = {
  id: 'welcome', role: 'assistant',
  title: 'Xin chào, mình là trợ lý QOA',
  message: 'Hỏi mình về đơn hàng, giao hàng, sổ quỹ, tồn kho, danh mục, phụ kiện, thiệp QR, thông báo và cài đặt. Câu trả lời lấy từ dữ liệu hiện tại và có nút mở màn hình liên quan.',
  actions: [],
}

function AdminAssistant() {
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([WELCOME])
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [iconPosition, setIconPosition] = useState(null)
  const [panelStyle, setPanelStyle] = useState(null)
  const buttonRef = useRef(null)
  const dragRef = useRef(null)
  const suppressClickRef = useRef(false)
  const messageListRef = useRef(null)
  const inputRef = useRef(null)
  const messageIdRef = useRef(0)
  const locationKeyRef = useRef(`${location.pathname}${location.search}`)
  const nextId = () => `chat-${++messageIdRef.current}`

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(POSITION_KEY))
      if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) {
        setIconPosition(clampIconPosition(saved))
      }
    } catch { /* Trình duyệt có thể chặn bộ nhớ cục bộ. */ }
    setMounted(true)
  }, [])

  useEffect(() => {
    function handleResize() {
      setIconPosition((current) => current ? clampIconPosition(current) : null)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return

    const updatePanelPosition = () => {
      const icon = buttonRef.current.getBoundingClientRect()
      const width = Math.min(390, window.innerWidth - EDGE_GAP * 2)
      const bottomEdge = window.innerHeight - bottomNavOffset() - EDGE_GAP
      const above = Math.max(0, icon.top - PANEL_GAP - EDGE_GAP)
      const below = Math.max(0, bottomEdge - icon.bottom - PANEL_GAP)
      const placeAbove = above >= below
      const height = Math.min(620, Math.max(0, placeAbove ? above : below))
      const left = Math.min(
        Math.max(EDGE_GAP, icon.left < window.innerWidth / 2 ? icon.left : icon.right - width),
        window.innerWidth - width - EDGE_GAP,
      )
      const top = placeAbove ? icon.top - PANEL_GAP - height : icon.bottom + PANEL_GAP
      setPanelStyle({ left, top, width, height, right: 'auto', bottom: 'auto' })
    }

    updatePanelPosition()
    window.addEventListener('resize', updatePanelPosition)
    return () => window.removeEventListener('resize', updatePanelPosition)
  }, [open, iconPosition])

  function handlePointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: rect.left,
      y: rect.top,
      moved: false,
      position: null,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(dx, dy) < 5) return
    drag.moved = true
    drag.position = clampIconPosition({ x: drag.x + dx, y: drag.y + dy })
    setIconPosition(drag.position)
  }

  function finishPointer(event) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (drag.moved) {
      suppressClickRef.current = true
      try { localStorage.setItem(POSITION_KEY, JSON.stringify(drag.position)) } catch { /* Vị trí vẫn dùng được trong phiên này. */ }
      window.setTimeout(() => { suppressClickRef.current = false }, 0)
    }
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  useEffect(() => {
    if (open) {
      const list = messageListRef.current
      if (list) list.scrollTop = list.scrollHeight
    }
  }, [messages, loading, open])

  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    const nextKey = `${location.pathname}${location.search}`
    if (nextKey !== locationKeyRef.current) {
      locationKeyRef.current = nextKey
      setOpen(false)
    }
  }, [location.pathname, location.search])

  async function ask(value) {
    const trimmed = value.trim()
    if (!trimmed || loading) return
    setQuestion('')
    setMessages((current) => [...current, { id: nextId(), role: 'user', message: trimmed }])
    setLoading(true)
    try {
      const response = await apiRequest('/admin-assistant', {
        method: 'POST', body: JSON.stringify({ question: trimmed }),
      })
      setMessages((current) => [...current, { id: nextId(), role: 'assistant', ...response.data }])
    } catch (error) {
      setMessages((current) => [...current, {
        id: nextId(), role: 'assistant', title: 'Chưa lấy được dữ liệu',
        message: error.message || 'Vui lòng thử lại sau.', actions: [], error: true,
      }])
    } finally {
      setLoading(false)
    }
  }

  if (!mounted) return null

  return createPortal(
    <Fragment>
      {open && (
        <section aria-label="Trợ lý QOA" style={panelStyle || undefined} className="fixed bottom-[calc(var(--admin-bottom-nav-offset,0px)+5rem)] right-3 z-[130] flex h-[min(620px,calc(100dvh-var(--admin-bottom-nav-offset,0px)-6rem))] w-[min(390px,calc(100vw-1.5rem))] flex-col overflow-hidden glass-popover rounded-2xl lg:bottom-24 lg:right-6">
          <header className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-primary">
              <MaterialIcon name="smart_toy" className="text-2xl" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-on-surface">Trợ lý QOA</h2>
              <p className="text-xs text-on-surface-variant">Phân tích dữ liệu quản trị</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng chat" className="flex h-11 w-11 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-primary">
              <MaterialIcon name="close" className="text-xl" />
            </button>
          </header>

          <div ref={messageListRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4" role="log" aria-live="polite">
            {messages.map((item) => (
              <div key={item.id} className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[89%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${item.role === 'user' ? 'rounded-br-md bg-primary text-on-primary' : item.error ? 'rounded-bl-md bg-danger-soft text-danger' : 'rounded-bl-md border border-line bg-surface-container-lowest text-on-surface'}`}>
                  {item.title && <p className="mb-1 font-semibold">{item.title}</p>}
                  <p className="whitespace-pre-wrap break-words">{item.message}</p>
                  {item.actions?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-line pt-2.5">
                      {item.actions.map((link) => (
                        <button key={`${item.id}-${link.href}`} type="button" onClick={() => { navigate(link.href); setOpen(false) }}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full bg-primary-fixed px-3 text-xs font-semibold text-primary transition hover:bg-primary-fixed-dim/60">
                          {link.label}<MaterialIcon name="arrow_forward" className="text-sm" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {messages.length === 1 && <div className="flex flex-wrap gap-2 pt-1">
              {SUGGESTIONS.map((suggestion) => <button key={suggestion} type="button" onClick={() => ask(suggestion)} className="min-h-9 rounded-full border border-line-strong bg-surface-container-lowest px-3 py-1.5 text-left text-[13px] font-medium text-primary hover:bg-surface-container-low">{suggestion}</button>)}
            </div>}
            {loading && <div className="w-fit rounded-2xl rounded-bl-md border border-line bg-surface-container-lowest px-4 py-2.5 text-[13px] text-on-surface-variant">Đang kiểm tra dữ liệu…</div>}
          </div>

          <form onSubmit={(event) => { event.preventDefault(); void ask(question) }} className="flex items-end gap-2 border-t border-line p-3">
            <input ref={inputRef} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} placeholder="Hỏi về tình trạng hệ thống…" aria-label="Câu hỏi cho trợ lý" className="min-w-0 flex-1 h-11 rounded-xl border border-line-strong bg-surface-container-lowest px-3.5 text-base text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12 sm:text-sm" />
            <button type="submit" disabled={!question.trim() || loading} aria-label="Gửi câu hỏi" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary transition hover:bg-primary-container disabled:opacity-40">
              <MaterialIcon name="send" className="text-lg" />
            </button>
          </form>
        </section>
      )}
      <button ref={buttonRef} type="button" onClick={() => { if (suppressClickRef.current) return; setOpen((value) => !value) }} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={finishPointer} onPointerCancel={finishPointer}
        style={iconPosition ? { left: iconPosition.x, top: iconPosition.y, right: 'auto', bottom: 'auto' } : undefined}
        aria-label={open ? 'Đóng trợ lý QOA' : 'Mở trợ lý QOA'} aria-expanded={open} title="Kéo để di chuyển trợ lý QOA"
        className="fixed bottom-[calc(var(--admin-bottom-nav-offset,0px)+0.75rem)] right-3 z-[131] flex h-14 w-14 cursor-grab touch-none items-center justify-center rounded-full border-2 border-white bg-primary text-on-primary shadow-pop transition hover:-translate-y-0.5 hover:bg-primary-container active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:bottom-6 lg:right-6">
        <MaterialIcon name={open ? 'close' : 'smart_toy'} className="text-[29px]" />
      </button>
    </Fragment>,
    document.body,
  )
}

export default AdminAssistant

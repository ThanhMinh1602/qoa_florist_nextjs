import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import MaterialIcon from '../common/MaterialIcon'
import { durations, paletteEnter } from '../../lib/motion'
import { useScrollLock } from '../../hooks/useScrollLock'
import { rankFuzzy } from './fuzzy'
import Kbd from './Kbd'
import { useFocusTrap } from './useFocusTrap'
import { cx } from './cx'

const RECENT_LIMIT = 6
const DEBOUNCE_MS = 200
const RECENT_GROUP = 'Gần đây'

function readRecent(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function saveRecent(key, item) {
  try {
    const { id, label, description, meta, icon, to, group } = item
    const next = [{ id, label, description, meta, icon, to, group }, ...readRecent(key).filter((entry) => entry.id !== id)]
    localStorage.setItem(key, JSON.stringify(next.slice(0, RECENT_LIMIT)))
  } catch {
    // localStorage đầy / bị chặn: bỏ qua, không ảnh hưởng điều hướng
  }
}

/**
 * ⌘K / Ctrl+K — tìm nhanh trang, hành động và dữ liệu.
 *
 *   <CommandPalette open={open} onClose={() => setOpen(false)}
 *     items={[{ id: 'nav-ledger', group: 'Điều hướng', label: 'Sổ đơn tháng', icon: 'table_view', to: '/admin/ledger', keywords: ['so', 'thang'] },
 *             { id: 'act-new', group: 'Hành động', label: 'Tạo đơn', icon: 'add', to: '/admin/orders/new', shortcut: 'C' }]}
 *     sources={[{ id: 'orders', group: 'Đơn hàng', minLength: 2, search: (q, { signal }) => fetchOrders(q, signal) }]} />
 *
 * item: { id, group, label, description?, meta? (chữ số bên phải), icon?, keywords?, to? | perform?(), shortcut? }
 * source.search trả mảng item (debounce 200ms, huỷ request cũ). Mục đã chọn lưu vào localStorage (recentKey).
 * Phím: ↑↓ chọn · Enter mở · Esc đóng. Mở bằng phím tắt: useCommandPaletteHotkey(toggle).
 */
function CommandPalette({ open, onClose, items = [], sources = [], recentKey = 'qoa.cmdk.recent', placeholder = 'Tìm đơn, sản phẩm, trang…' }) {
  const navigate = useNavigate()
  const listboxId = useId()
  const panelRef = useRef(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [remote, setRemote] = useState({})
  const [recent, setRecent] = useState([])
  useScrollLock(open)
  useFocusTrap(panelRef, open, { initialFocus: inputRef })

  useEffect(() => {
    if (!open) return
    setQuery('')
    setRemote({})
    setActive(0)
    setRecent(readRecent(recentKey))
  }, [open, recentKey])

  // Nguồn dữ liệu từ xa: debounce + AbortController, bỏ kết quả của query cũ
  useEffect(() => {
    if (!open) return undefined
    const q = query.trim()
    const eligible = sources.filter((source) => q.length >= (source.minLength ?? 2))
    setRemote(Object.fromEntries(eligible.map((source) => [source.id, { status: 'loading', items: [] }])))
    if (!eligible.length) return undefined
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      eligible.forEach((source) => {
        Promise.resolve(source.search(q, { signal: controller.signal }))
          .then((found) => {
            if (!controller.signal.aborted) setRemote((prev) => ({ ...prev, [source.id]: { status: 'done', items: found || [] } }))
          })
          .catch(() => {
            if (!controller.signal.aborted) setRemote((prev) => ({ ...prev, [source.id]: { status: 'error', items: [] } }))
          })
      })
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // sources thường là mảng literal: chỉ chạy lại theo query
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open])

  const groups = useMemo(() => {
    const q = query.trim()
    const result = []
    const push = (name, list, extra) => list.length || extra ? result.push({ name, items: list, ...extra }) : null
    if (!q) {
      const byId = new Map(items.map((item) => [item.id, item]))
      push(RECENT_GROUP, recent.map((entry) => byId.get(entry.id) || (entry.to ? entry : null)).filter(Boolean))
    }
    const ranked = rankFuzzy(q, items, (item) => [item.label, ...(item.keywords || []), item.description || ''])
    const order = [...new Set(items.map((item) => item.group))]
    order.forEach((name) => push(name, ranked.filter((item) => item.group === name).slice(0, q ? 6 : 8)))
    sources.forEach((source) => {
      const state = remote[source.id]
      if (state) push(source.group, state.items, { status: state.status })
    })
    return result
  }, [items, sources, remote, recent, query])

  const flat = useMemo(() => groups.flatMap((group) => group.items.map((item) => ({ ...item, key: `${group.name}:${item.id}` }))), [groups])
  const activeIndex = Math.min(active, Math.max(0, flat.length - 1))

  useEffect(() => setActive(0), [query])
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  function run(item) {
    if (!item) return
    saveRecent(recentKey, item)
    onClose()
    if (item.perform) item.perform()
    else if (item.to) navigate(item.to)
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || (event.ctrlKey && event.key === 'n')) {
      event.preventDefault()
      setActive((activeIndex + 1) % Math.max(1, flat.length))
    } else if (event.key === 'ArrowUp' || (event.ctrlKey && event.key === 'p')) {
      event.preventDefault()
      setActive((activeIndex - 1 + flat.length) % Math.max(1, flat.length))
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      run(flat[activeIndex])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (query) setQuery('')
      else onClose()
    }
  }

  if (typeof document === 'undefined') return null
  const anyLoading = groups.some((group) => group.status === 'loading')
  let index = -1

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[140] flex justify-center px-2 pt-2 font-ui sm:px-4 sm:pt-[12dvh]">
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 bg-warm-900/25"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.fast }}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Tìm nhanh"
            className="relative flex max-h-[min(34rem,calc(100dvh-1rem))] w-full max-w-[640px] flex-col self-start overflow-hidden rounded-panel bg-surface-container-lowest shadow-e3"
            {...paletteEnter}
          >
            <div className="flex h-13 shrink-0 items-center gap-2.5 border-b border-line px-4">
              <MaterialIcon name={anyLoading ? 'progress_activity' : 'search'} className={cx('shrink-0 text-[1.2rem] text-warm-500', anyLoading && 'animate-spin')} />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onKeyDown}
                placeholder={placeholder}
                role="combobox"
                aria-expanded="true"
                aria-controls={listboxId}
                aria-activedescendant={flat.length ? `${listboxId}-${activeIndex}` : undefined}
                aria-autocomplete="list"
                autoComplete="off"
                spellCheck={false}
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-warm-500"
                style={{ outline: 'none' }}
              />
              <button type="button" onClick={onClose} className="hidden shrink-0 sm:block" aria-label="Đóng">
                <Kbd>Esc</Kbd>
              </button>
              <button type="button" onClick={onClose} className="shrink-0 text-body font-medium text-primary sm:hidden">Đóng</button>
            </div>

            <div ref={listRef} id={listboxId} role="listbox" aria-label="Kết quả" data-scroll-lock-scrollable className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
              {groups.map((group) => (
                <div key={group.name} role="group" aria-label={group.name} className="pb-1">
                  <div className="flex items-center gap-2 px-2.5 pb-1 pt-2 text-caption font-medium text-warm-600">
                    {group.name}
                    {group.status === 'loading' ? <span className="text-warm-500">Đang tìm…</span> : null}
                    {group.status === 'error' ? <span className="text-danger">Không tải được</span> : null}
                    {group.status === 'done' && !group.items.length ? <span className="text-warm-500">Không có kết quả</span> : null}
                  </div>
                  {group.items.map((item) => {
                    index += 1
                    const current = index
                    const selected = current === activeIndex
                    return (
                      <div
                        key={`${group.name}:${item.id}`}
                        id={`${listboxId}-${current}`}
                        data-index={current}
                        role="option"
                        aria-selected={selected}
                        onPointerMove={() => active !== current && setActive(current)}
                        onClick={() => run(item)}
                        className={cx(
                          'relative flex min-h-10 cursor-pointer items-center gap-3 rounded-item px-2.5 py-1.5',
                          selected ? 'bg-warm-100' : '',
                        )}
                      >
                        {selected ? <span aria-hidden="true" className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" /> : null}
                        <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-item', selected ? 'bg-surface-container-lowest text-primary shadow-e1' : 'bg-warm-100 text-warm-600')}>
                          <MaterialIcon name={item.icon || (group.name === RECENT_GROUP ? 'history' : 'arrow_outward')} className="text-[1.05rem]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body text-on-surface">{item.label}</span>
                          {item.description ? <span className="block truncate text-dense text-warm-600">{item.description}</span> : null}
                        </span>
                        {item.meta ? <span className="shrink-0 font-num text-dense text-warm-600">{item.meta}</span> : null}
                        {item.shortcut ? <Kbd className="shrink-0">{item.shortcut}</Kbd> : null}
                        {selected ? <MaterialIcon name="keyboard_return" className="hidden shrink-0 text-[1rem] text-warm-500 sm:block" /> : null}
                      </div>
                    )
                  })}
                </div>
              ))}
              {!flat.length && !anyLoading ? (
                <p className="px-3 py-10 text-center text-body text-warm-600">
                  Không thấy “{query.trim()}”. Thử tên khách, số điện thoại hoặc mã vận đơn.
                </p>
              ) : null}
            </div>

            <div className="hidden shrink-0 items-center gap-4 border-t border-line bg-warm-50 px-4 py-2 text-caption text-warm-600 sm:flex">
              <span className="inline-flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> chọn</span>
              <span className="inline-flex items-center gap-1.5"><Kbd>↵</Kbd> mở</span>
              <span className="inline-flex items-center gap-1.5"><Kbd>Esc</Kbd> đóng</span>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

/** Gắn ⌘K / Ctrl+K toàn trang → onToggle(). Dùng 1 lần ở layout. */
export function useCommandPaletteHotkey(onToggle) {
  const ref = useRef(onToggle)
  ref.current = onToggle
  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        ref.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

export default CommandPalette

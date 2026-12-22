import { useRef, useState } from 'react'

/** Ô sửa nhanh: bấm để sửa, Enter/blur lưu, Esc huỷ. numeric → số nguyên >= 0. */
export default function InlineEdit({ value, onCommit, numeric = false, label, children, align = 'right', width = 'w-24' }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const cancelled = useRef(false)

  function start(event) {
    event.stopPropagation()
    cancelled.current = false
    setDraft(value ?? '')
    setEditing(true)
  }

  function commit() {
    setEditing(false)
    if (cancelled.current) return
    const next = numeric ? Math.max(0, Math.round(Number(String(draft).replace(/[^\d.-]/g, '')) || 0)) : String(draft).trim()
    if (String(next) !== String(value ?? '')) onCommit(next)
  }

  if (editing) {
    return (
      <input
        autoFocus
        aria-label={label}
        value={draft}
        inputMode={numeric ? 'numeric' : undefined}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            cancelled.current = true
            event.currentTarget.blur()
          }
        }}
        className={`${width} h-7 rounded-field border border-primary/40 bg-surface-container-lowest px-1.5 text-dense font-num outline-none focus:ring-[3px] focus:ring-primary/12 ${align === 'right' ? 'text-right' : ''}`}
      />
    )
  }
  return (
    <button
      type="button"
      aria-label={`Sửa ${label}`}
      onClick={start}
      className={`min-h-6 w-full rounded-item px-1 transition-colors hover:bg-warm-200/70 focus-visible:bg-warm-200/70 ${align === 'right' ? 'text-right' : 'text-left'}`}
    >
      {children}
    </button>
  )
}

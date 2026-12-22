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
        className={`${width} h-7 rounded-lg border border-primary/40 bg-white px-1.5 text-[13px] tabular-nums outline-none focus:ring-2 focus:ring-primary/20 ${align === 'right' ? 'text-right' : ''}`}
      />
    )
  }
  return (
    <button
      type="button"
      aria-label={`Sửa ${label}`}
      onClick={start}
      className={`min-h-6 w-full rounded-md px-1 hover:bg-primary-fixed/60 ${align === 'right' ? 'text-right' : 'text-left'}`}
    >
      {children}
    </button>
  )
}

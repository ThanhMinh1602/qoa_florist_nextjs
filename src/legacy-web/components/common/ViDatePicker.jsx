import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import MaterialIcon from './MaterialIcon'
import { dmYToIso, isoToDmY, maskDmYInput } from '../../utils/dateFormat'

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const MONTHS = Array.from({ length: 12 }, (_, index) => `Tháng ${index + 1}`)
const isoDay = (year, month, day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

function parts(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return match ? { year: Number(match[1]), month: Number(match[2]) } : null
}

export default function ViDatePicker({ value = '', onChange, className = '', required = false, label = 'Chọn ngày' }) {
  const id = useId()
  const anchorRef = useRef(null)
  const calendarRef = useRef(null)
  const inputRef = useRef(null)
  const composing = useRef(false)
  const [text, setText] = useState(() => isoToDmY(value))
  const [showError, setShowError] = useState(false)
  const [open, setOpen] = useState(false)
  const [selecting, setSelecting] = useState('days')
  const [view, setView] = useState({ year: 2000, month: 1 })
  const [position, setPosition] = useState({ top: 0, left: 0, width: 320 })

  const invalidDraft = Boolean(text.trim() && !dmYToIso(text))

  useEffect(() => {
    if (!composing.current) {
      setText(isoToDmY(value))
      setShowError(false)
    }
  }, [value])
  useEffect(() => {
    inputRef.current?.setCustomValidity(invalidDraft ? 'Nhập ngày hợp lệ theo dạng dd/mm/yyyy.' : '')
  }, [invalidDraft])
  useEffect(() => {
    if (!open) return undefined
    function place() {
      const rect = anchorRef.current?.getBoundingClientRect()
      if (!rect) return
      const width = Math.min(320, window.innerWidth - 24)
      const height = 380
      const below = window.innerHeight - rect.bottom >= height || rect.top < height
      setPosition({ width, left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)), top: below ? Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - height - 8)) : Math.max(8, rect.top - height - 8) })
    }
    function outside(event) {
      if (!anchorRef.current?.contains(event.target) && !calendarRef.current?.contains(event.target)) setOpen(false)
    }
    function escape(event) { if (event.key === 'Escape') setOpen(false) }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const calendar = calendarRef.current
    if (!calendar) return undefined
    let wheelDistance = 0
    let lastWheel = 0
    function handleWheel(event) {
      if (selecting !== 'days') return
      event.preventDefault()
      const now = performance.now()
      if (now - lastWheel > 250) wheelDistance = 0
      lastWheel = now
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 320 : 1)
      wheelDistance += pixels
      if (Math.abs(wheelDistance) < 65) return
      moveMonth(wheelDistance > 0 ? 1 : -1)
      wheelDistance = 0
    }
    calendar.addEventListener('wheel', handleWheel, { passive: false })
    return () => calendar.removeEventListener('wheel', handleWheel)
  }, [open, selecting])

  function commitText() {
    if (!text.trim()) { setShowError(false); onChange(''); return }
    const iso = dmYToIso(text)
    if (iso) { onChange(iso); setText(isoToDmY(iso)); setShowError(false) }
    else setShowError(true)
  }

  function updateText(raw) {
    const masked = maskDmYInput(raw)
    setText(masked)
    const iso = dmYToIso(masked)
    if (iso) { setText(isoToDmY(iso)); setShowError(false); onChange(iso) }
    else if (!masked) { setShowError(false); onChange('') }
    else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(masked)) setShowError(true)
  }

  function toggle() {
    const selected = parts(value)
    const today = new Date()
    setView({ year: selected?.year ?? today.getFullYear(), month: selected?.month ?? today.getMonth() + 1 })
    setSelecting('days')
    setOpen((current) => !current)
  }

  function moveMonth(delta) {
    setView(({ year, month }) => {
      const date = new Date(year, month - 1 + delta, 1)
      return { year: date.getFullYear(), month: date.getMonth() + 1 }
    })
  }

  const today = new Date()
  const todayIso = isoDay(today.getFullYear(), today.getMonth() + 1, today.getDate())
  const offset = (new Date(view.year, view.month - 1, 1).getDay() + 6) % 7
  const count = new Date(view.year, view.month, 0).getDate()
  const days = [...Array(offset).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]

  function choose(iso) { onChange(iso); setText(isoToDmY(iso)); setShowError(false); setOpen(false) }

  return <div ref={anchorRef} className="min-w-0" data-vi-date-picker-open={open || undefined}>
    <div className="relative">
    <input
      ref={inputRef}
      id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy"
      aria-label={label} aria-invalid={invalidDraft && showError} required={required} value={text} className={`${className} pr-9 tabular-nums ${invalidDraft && showError ? 'border-red-400 focus:ring-red-200' : ''}`}
      onChange={(event) => {
        if (composing.current || event.nativeEvent?.isComposing) setText(event.currentTarget.value)
        else updateText(event.currentTarget.value)
      }}
      onCompositionStart={() => { composing.current = true }}
      onCompositionEnd={(event) => { composing.current = false; updateText(event.currentTarget.value) }}
      onBlur={() => { composing.current = false; commitText() }}
      onInvalid={() => setShowError(true)}
    />
    <button type="button" onClick={toggle} aria-label={label} aria-expanded={open} aria-controls={`${id}-calendar`}
      className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary">
      <MaterialIcon name="calendar_month" className="text-lg" />
    </button>
    </div>
    {invalidDraft && showError && <p role="alert" className="mt-1 text-xs text-red-600">Ngày không hợp lệ. Nhập theo dạng dd/mm/yyyy.</p>}
    {open && typeof document !== 'undefined' && createPortal(
      <motion.div ref={calendarRef} id={`${id}-calendar`} role="dialog" aria-label={`Lịch ${label.toLowerCase()}`}
        initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.16, ease: 'easeOut' }} style={position}
        className="fixed z-[120] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl border border-outline-variant/30 bg-white p-3 shadow-[0_18px_50px_rgba(53,37,25,0.18)]">
        <div className="flex items-center justify-between gap-1 px-1 pb-3">
          <button type="button" onClick={() => selecting === 'years' ? setView((old) => ({ ...old, year: old.year - 12 })) : moveMonth(-1)} aria-label={selecting === 'years' ? '12 năm trước' : 'Tháng trước'} className="flex size-8 items-center justify-center rounded-lg text-primary hover:bg-primary/10"><MaterialIcon name="chevron_left" className="text-xl" /></button>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setSelecting(selecting === 'months' ? 'days' : 'months')} aria-label="Chọn tháng" className={`rounded-lg px-2 py-1.5 text-sm font-semibold text-primary hover:bg-primary/10 ${selecting === 'months' ? 'bg-primary/10' : ''}`}>{MONTHS[view.month - 1]}</button>
            <button type="button" onClick={() => setSelecting(selecting === 'years' ? 'days' : 'years')} aria-label="Chọn năm" className={`rounded-lg px-2 py-1.5 text-sm font-semibold text-primary hover:bg-primary/10 ${selecting === 'years' ? 'bg-primary/10' : ''}`}>{view.year}</button>
          </div>
          <button type="button" onClick={() => selecting === 'years' ? setView((old) => ({ ...old, year: old.year + 12 })) : moveMonth(1)} aria-label={selecting === 'years' ? '12 năm sau' : 'Tháng sau'} className="flex size-8 items-center justify-center rounded-lg text-primary hover:bg-primary/10"><MaterialIcon name="chevron_right" className="text-xl" /></button>
        </div>
        {selecting === 'months' ? <div className="grid grid-cols-3 gap-2 py-3">
          {MONTHS.map((month, index) => <button key={month} type="button" onClick={() => { setView((old) => ({ ...old, month: index + 1 })); setSelecting('days') }} className={`rounded-xl px-1 py-3 text-sm transition-colors ${view.month === index + 1 ? 'bg-primary font-semibold text-white' : 'bg-surface-container-low text-on-surface hover:bg-primary/10'}`}>{month}</button>)}
        </div> : selecting === 'years' ? <div className="grid grid-cols-3 gap-2 py-3">
          {Array.from({ length: 12 }, (_, index) => view.year - 5 + index).map((year) => <button key={year} type="button" onClick={() => { setView((old) => ({ ...old, year })); setSelecting('days') }} className={`rounded-xl px-1 py-3 text-sm transition-colors ${view.year === year ? 'bg-primary font-semibold text-white' : 'bg-surface-container-low text-on-surface hover:bg-primary/10'}`}>{year}</button>)}
        </div> : <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((day) => <span key={day} className="py-1 text-[11px] font-semibold text-on-surface-variant">{day}</span>)}
          {days.map((day, index) => {
            if (!day) return <span key={`empty-${index}`} />
            const iso = isoDay(view.year, view.month, day)
            const active = iso === value
            return <button key={iso} type="button" aria-label={`${day} tháng ${view.month} năm ${view.year}`} aria-pressed={active} onClick={() => choose(iso)}
              className={`flex size-8 items-center justify-center rounded-xl text-sm tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-primary md:size-9 ${active ? 'bg-primary font-semibold text-white shadow-sm' : iso === todayIso ? 'bg-primary/10 font-semibold text-primary' : 'text-on-surface hover:bg-surface-container-low'}`}>{day}</button>
          })}
        </div>}
        <div className="mt-3 flex items-center justify-between border-t border-outline-variant/20 pt-2">
          <button type="button" onClick={() => choose('')} className="rounded-lg px-2 py-1 text-xs text-on-surface-variant hover:bg-surface-container-low">Xóa ngày</button>
          <button type="button" onClick={() => choose(todayIso)} className="rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10">Hôm nay</button>
        </div>
      </motion.div>, document.body)}
  </div>
}

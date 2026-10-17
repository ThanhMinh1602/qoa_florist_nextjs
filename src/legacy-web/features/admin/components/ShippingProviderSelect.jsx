import { useEffect, useRef, useState } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { SHIPPING_PROVIDERS } from '../../../constants/customRequestDefaults'
import AdminFloatingMenu from './AdminFloatingMenu'
import { pickerActiveOptionClass, pickerOptionClass, pickerTriggerClass } from './AdminDropdownSearch'

const options = [{ id: '', label: 'Chưa chọn' }, ...SHIPPING_PROVIDERS]

function ShippingProviderSelect({ value = '', onChange, disabled = false, className = '' }) {
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState(value)
  const anchorRef = useRef(null)
  const listRef = useRef(null)
  const selected = options.find((option) => option.id === value)

  useEffect(() => {
    if (!open) return undefined
    const frame = requestAnimationFrame(() => listRef.current?.querySelector('[data-active="true"]')?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])

  function openMenu() {
    setActiveId(options.some((option) => option.id === value) ? value : '')
    setOpen(true)
  }

  function choose(id) {
    onChange(id)
    setOpen(false)
    anchorRef.current?.querySelector('button')?.focus()
  }

  function closeMenu() {
    if (listRef.current?.contains(document.activeElement)) {
      anchorRef.current?.querySelector('button')?.focus()
    }
    setOpen(false)
  }

  function handleOptionKeyDown(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const index = options.findIndex((option) => option.id === activeId)
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    setActiveId(options[nextIndex].id)
    listRef.current?.querySelectorAll('[role="menuitemradio"]')[nextIndex]?.focus()
  }

  return <>
    <div ref={anchorRef} className="min-w-0">
      <button type="button" disabled={disabled} aria-label={`Đơn vị vận chuyển: ${selected?.label || value}`} aria-haspopup="menu" aria-expanded={open} data-open={open}
        onClick={() => open ? setOpen(false) : openMenu()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            openMenu()
          }
        }}
        className={`${pickerTriggerClass} ${className}`}>
        <span className={`min-w-0 truncate ${selected ? 'text-on-surface' : 'text-on-surface-variant'}`}>{selected?.label || value}</span>
        <MaterialIcon name={open ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} className="shrink-0 text-lg text-primary" />
      </button>
    </div>
    <AdminFloatingMenu open={open} anchorRef={anchorRef} onClose={closeMenu} align="left" matchAnchorWidth maxHeight={320} variant="picker">
      <div ref={listRef} className="min-h-0 overflow-y-auto overscroll-contain p-1.5" onKeyDown={handleOptionKeyDown}>
        {options.map((option) => <button key={option.id || 'none'} type="button" role="menuitemradio" aria-checked={value === option.id}
          data-active={activeId === option.id} onMouseEnter={() => setActiveId(option.id)} onClick={() => choose(option.id)}
          className={`${pickerOptionClass} ${activeId === option.id ? pickerActiveOptionClass : ''}`}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <MaterialIcon name={option.id ? 'local_shipping' : 'remove_circle_outline'} className="text-lg" />
          </span>
          <span className="min-w-0 flex-1 truncate font-medium text-on-surface">{option.label}</span>
          {value === option.id && <MaterialIcon name="check" className="shrink-0 text-lg text-primary" />}
        </button>)}
      </div>
    </AdminFloatingMenu>
  </>
}

export default ShippingProviderSelect

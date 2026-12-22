import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../common/MaterialIcon'
import { menuEnter } from '../../lib/motion'
import { useFloatingPosition } from './floating'
import Kbd from './Kbd'
import { cx } from './cx'

/**
 * Menu thả xuống, điều hướng bằng bàn phím (↑↓ Home End, Enter/Space chọn, Esc đóng, gõ chữ để nhảy).
 *
 *   <DropdownMenu
 *     label="Thao tác đơn"
 *     trigger={(props) => <IconButton icon="more_horiz" label="Thao tác" {...props} />}
 *     align="end"
 *     items={[
 *       { label: 'Sửa đơn', icon: 'edit', onSelect: edit, shortcut: 'E' },
 *       { type: 'separator' },
 *       { type: 'label', label: 'Hiển thị' },
 *       { type: 'checkbox', label: 'Cột SĐT', checked: true, onSelect: toggle },
 *       { label: 'Xoá đơn', icon: 'delete', danger: true, onSelect: remove },
 *     ]}
 *   />
 * Mục checkbox giữ menu mở; mục thường đóng menu sau khi chọn.
 */
function DropdownMenu({ trigger, items, label, align = 'start', placement = 'bottom', width = 'w-56', className }) {
  const menuId = useId()
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const style = useFloatingPosition(triggerRef, menuRef, open, { placement, align })
  const actionable = items.map((item, index) => (isActionable(item) ? index : -1)).filter((index) => index >= 0)

  useEffect(() => {
    if (!open) return undefined
    function onPointerDown(event) {
      if (menuRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (open) menuRef.current?.focus({ preventScroll: true })
  }, [open])

  function openMenu(focusLast = false) {
    setActive(focusLast ? actionable[actionable.length - 1] : actionable[0] ?? -1)
    setOpen(true)
  }

  function close(returnFocus = true) {
    setOpen(false)
    if (returnFocus) triggerRef.current?.querySelector('button, a, [tabindex]')?.focus()
  }

  function select(item) {
    if (!item || item.disabled) return
    item.onSelect?.()
    if (item.type !== 'checkbox') close()
  }

  function move(step) {
    if (!actionable.length) return
    const pos = actionable.indexOf(active)
    setActive(actionable[(pos + step + actionable.length) % actionable.length])
  }

  function onMenuKeyDown(event) {
    const { key } = event
    if (key === 'ArrowDown') move(1)
    else if (key === 'ArrowUp') move(-1)
    else if (key === 'Home') setActive(actionable[0])
    else if (key === 'End') setActive(actionable[actionable.length - 1])
    else if (key === 'Enter' || key === ' ') select(items[active])
    else if (key === 'Escape') close()
    else if (key === 'Tab') return setOpen(false)
    else if (key.length === 1 && /\S/.test(key)) {
      const letter = key.toLocaleLowerCase('vi')
      const start = actionable.indexOf(active)
      const ordered = [...actionable.slice(start + 1), ...actionable.slice(0, start + 1)]
      const hit = ordered.find((index) => String(items[index].label).toLocaleLowerCase('vi').startsWith(letter))
      if (hit !== undefined) setActive(hit)
    } else return
    event.preventDefault()
  }

  const triggerProps = {
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    'aria-controls': open ? menuId : undefined,
    onClick: () => (open ? close(false) : openMenu()),
    onKeyDown: (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        openMenu(event.key === 'ArrowUp')
      }
    },
  }

  return (
    <>
      <span ref={triggerRef} className={cx('inline-flex', className)}>{trigger(triggerProps)}</span>
      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={menuRef}
                  id={menuId}
                  role="menu"
                  aria-label={label}
                  tabIndex={-1}
                  aria-activedescendant={active >= 0 ? `${menuId}-${active}` : undefined}
                  onKeyDown={onMenuKeyDown}
                  style={style}
                  className={cx('z-[150] max-h-[min(24rem,calc(100dvh-1rem))] overflow-y-auto rounded-field bg-surface-container-lowest p-1 font-ui shadow-e2 outline-none', width)}
                  {...menuEnter}
                >
                  {items.map((item, index) => {
                    if (item.type === 'separator') return <div key={`sep-${index}`} role="separator" className="-mx-1 my-1 h-px bg-line" />
                    if (item.type === 'label') {
                      return <div key={`label-${index}`} className="px-2 pb-1 pt-2 text-caption font-medium text-warm-600">{item.label}</div>
                    }
                    const checkbox = item.type === 'checkbox'
                    return (
                      <div
                        key={item.id || `${item.label}-${index}`}
                        id={`${menuId}-${index}`}
                        role={checkbox ? 'menuitemcheckbox' : 'menuitem'}
                        aria-checked={checkbox ? Boolean(item.checked) : undefined}
                        aria-disabled={item.disabled || undefined}
                        onPointerMove={() => !item.disabled && setActive(index)}
                        onClick={() => select(item)}
                        className={cx(
                          'flex h-8 pointer-coarse:h-11 cursor-pointer select-none items-center gap-2 rounded-item px-2 text-body',
                          item.danger ? 'text-danger' : 'text-on-surface',
                          active === index && (item.danger ? 'bg-danger-soft' : 'bg-warm-100'),
                          item.disabled && 'cursor-not-allowed opacity-45',
                        )}
                      >
                        {checkbox ? (
                          <span
                            aria-hidden="true"
                            className={cx(
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border',
                              item.checked ? 'border-primary bg-primary text-on-primary' : 'border-warm-400 bg-white',
                            )}
                          >
                            {item.checked ? <MaterialIcon name="check" className="text-[0.8rem]" /> : null}
                          </span>
                        ) : item.icon ? (
                          <MaterialIcon name={item.icon} className={cx('shrink-0 text-[1.05rem]', item.danger ? '' : 'text-warm-600')} />
                        ) : null}
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.shortcut ? <Kbd>{item.shortcut}</Kbd> : null}
                      </div>
                    )
                  })}
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  )
}

function isActionable(item) {
  return item && item.type !== 'separator' && item.type !== 'label' && !item.disabled
}

export default DropdownMenu

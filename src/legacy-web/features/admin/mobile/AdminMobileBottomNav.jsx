import { Fragment, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { overlayFade, sheetEnter, springs } from '../../../lib/motion'
import {
  ADMIN_MOBILE_TABS,
  isAdminMobileTabActive,
  isAdminNavItemActive,
} from '../constants/adminNavItems'

function AdminMobileBottomNav() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const navRef = useRef(null)
  const [sheetTab, setSheetTab] = useState(null)

  useEffect(() => {
    const el = navRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined

    const syncHeight = () => {
      const rect = el.getBoundingClientRect()
      const bottomGap = rect.height > 0 ? window.innerHeight - rect.bottom : 0
      document.documentElement.style.setProperty(
        '--admin-bottom-nav-offset',
        `${Math.ceil(rect.height > 0 ? rect.height + Math.max(0, bottomGap) : 0)}px`,
      )
    }

    syncHeight()
    const observer = new ResizeObserver(syncHeight)
    observer.observe(el)
    window.addEventListener('resize', syncHeight)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncHeight)
      document.documentElement.style.removeProperty('--admin-bottom-nav-offset')
    }
  }, [])

  useEffect(() => {
    setSheetTab(null)
  }, [pathname])

  function handleTabPress(tab) {
    const active = isAdminMobileTabActive(pathname, tab)
    const children = tab.children || []

    if (children.length > 1) {
      if (active) {
        setSheetTab(tab)
        return
      }
      navigate(tab.defaultTo || children[0].to)
      return
    }

    navigate(tab.to || tab.defaultTo, { replace: tab.id === 'sales' })
  }

  return (
    <>
      <div
        ref={navRef}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 lg:hidden"
      >
        <nav
          className="pointer-events-auto relative flex w-full items-stretch justify-between border-t border-line bg-background/95 px-1 pb-[env(safe-area-inset-bottom)] font-ui"
          aria-label="Điều hướng chính"
        >
          {ADMIN_MOBILE_TABS.map((tab, index) => {
            const isActive = isAdminMobileTabActive(pathname, tab)
            const hasChildren = (tab.children || []).length > 1

            return (
              <Fragment key={tab.id}>
                {index === 2 ? (
                  <Link
                    to="/admin/orders/new"
                    aria-label="Tạo đơn"
                    className="relative flex min-h-14 flex-1 flex-col items-center justify-end gap-0.5 pb-1 text-warm-700"
                  >
                    <span className="absolute -top-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-on-primary shadow-e2 ring-4 ring-background transition-transform duration-(--motion-fast) active:scale-95">
                      <MaterialIcon name="add" className="text-[1.6rem]" />
                    </span>
                    <span className="text-[11px] font-medium leading-4">Tạo đơn</span>
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => handleTabPress(tab)}
                  className={[
                    'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 pb-1 pt-1.5 transition-colors duration-200 ease-out active:opacity-80',
                    isActive ? 'text-on-surface' : 'text-warm-600 hover:text-on-surface',
                  ].join(' ')}
                  aria-current={isActive ? 'page' : undefined}
                  aria-haspopup={hasChildren ? 'dialog' : undefined}
                >
                  <span className="relative flex h-7 w-12 items-center justify-center">
                    {isActive ? (
                      <motion.span
                        layoutId="admin-bottom-nav-active"
                        className="absolute inset-0 rounded-full bg-warm-200"
                        transition={springs.snappy}
                      />
                    ) : null}
                    <MaterialIcon
                      name={tab.icon}
                      filled={isActive}
                      className={['relative text-[1.25rem]', isActive ? 'text-accent' : ''].join(' ')}
                    />
                    {hasChildren ? (
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 top-1 h-1 w-1 rounded-full bg-warm-500"
                      />
                    ) : null}
                  </span>
                  <span className={['text-[11px] leading-4', isActive ? 'font-semibold' : 'font-medium'].join(' ')}>
                    {tab.shortLabel || tab.label}
                  </span>
                </button>
              </Fragment>
            )
          })}
        </nav>
      </div>

      <AnimatePresence>
        {sheetTab ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.button
              type="button"
              className="absolute inset-0 bg-inverse-surface/35 backdrop-blur-[2px]"
              aria-label="Đóng"
              onClick={() => setSheetTab(null)}
              {...overlayFade}
            />
            <motion.div
              className="glass-popover absolute inset-x-0 bottom-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
              role="dialog"
              aria-label={sheetTab.label}
              {...sheetEnter}
            >
              <div className="flex justify-center pt-2.5">
                <span className="h-1 w-9 rounded-full bg-outline-variant/70" />
              </div>
              <div className="flex items-center justify-between px-4 pb-2 pt-3">
                <p className="text-base font-semibold text-on-surface">{sheetTab.label}</p>
                <button
                  type="button"
                  onClick={() => setSheetTab(null)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant transition hover:bg-surface-container"
                  aria-label="Đóng"
                >
                  <MaterialIcon name="close" className="text-xl" />
                </button>
              </div>
              <div className="grid gap-1.5 px-3 pb-4">
                {sheetTab.children.map((item) => {
                  const active = isAdminNavItemActive(pathname, item)
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={Boolean(item.end)}
                      onClick={() => setSheetTab(null)}
                      className={[
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                        active
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface hover:bg-surface-container',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'flex h-9 w-9 items-center justify-center rounded-lg',
                          active ? 'bg-white/15' : 'bg-surface-container',
                        ].join(' ')}
                      >
                        <MaterialIcon name={item.icon} className="text-[1.2rem]" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {active ? <MaterialIcon name="check" className="text-[1.1rem]" /> : null}
                    </NavLink>
                  )
                })}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  )
}

export default AdminMobileBottomNav

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { NavLink, useLocation } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { logoSrc } from '../../../components/common/BrandLogo'
import { Avatar, IconButton, Tooltip, cx } from '../../../components/ui'
import { useAuth } from '../../../context/AuthContext'
import { useDialog } from '../../../context/DialogContext'
import { springs } from '../../../lib/motion'
import { ADMIN_NAV_GROUPS, isAdminNavItemActive } from '../constants/adminNavItems'

const RAIL_KEY = 'qoa.admin.sidebar'
const COLLAPSED_KEY = 'qoa.admin.navCollapsed'

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return value ?? fallback
  } catch {
    return fallback
  }
}

function usePersistentState(key, fallback) {
  const [value, setValue] = useState(() => (typeof window === 'undefined' ? fallback : readJson(key, fallback)))
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // tuỳ chọn giao diện — lỗi lưu thì bỏ qua
    }
  }, [key, value])
  return [value, setValue]
}

function isTypingTarget(target) {
  return target?.closest?.('input, textarea, select, [contenteditable="true"]')
}

/** Mục điều hướng: nền trắng trượt theo mục đang chọn (layoutId), icon mục chọn màu accent */
function NavItem({ item, rail, active }) {
  const link = (
    <NavLink
      to={item.to}
      end={Boolean(item.end)}
      aria-label={rail ? item.label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'group relative flex h-8 items-center gap-2.5 rounded-item text-body outline-offset-[-2px] transition-colors duration-(--motion-fast)',
        rail ? 'w-10 justify-center' : 'px-2',
        active ? 'font-medium text-on-surface' : 'text-warm-700 hover:bg-warm-200/60 hover:text-on-surface',
      )}
    >
      {active ? (
        <motion.span
          layoutId="admin-sidebar-active"
          aria-hidden="true"
          className="absolute inset-0 rounded-item bg-surface-container-lowest shadow-e1"
          transition={springs.snappy}
        />
      ) : null}
      <MaterialIcon
        name={item.icon}
        filled={active}
        className={cx('relative shrink-0 text-[1.15rem]', active ? 'text-accent' : 'text-warm-500 group-hover:text-warm-700')}
      />
      {rail ? null : <span className="relative min-w-0 truncate">{item.label}</span>}
    </NavLink>
  )
  return rail ? (
    <Tooltip content={item.label} placement="right" className="flex">
      {link}
    </Tooltip>
  ) : (
    link
  )
}

function AdminSidebar() {
  const { pathname } = useLocation()
  const { logout, username } = useAuth()
  const { confirm } = useDialog()
  const [rail, setRail] = usePersistentState(RAIL_KEY, typeof window !== 'undefined' && window.innerWidth < 1280) // iPad ngang (1024) mặc định rail
  const [collapsed, setCollapsed] = usePersistentState(COLLAPSED_KEY, [])

  // "[" thu gọn / mở sidebar (như Linear) — bỏ qua khi đang gõ
  useEffect(() => {
    function onKeyDown(event) {
      if (event.key !== '[' || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
      event.preventDefault()
      setRail((value) => !value)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setRail])

  // Mục đang mở nằm trong mục khớp dài nhất → chỉ 1 mục active (vd. /admin/products/inventory không sáng cả "Sản phẩm")
  const activeTo = ADMIN_NAV_GROUPS.flatMap((group) => group.items)
    .filter((item) => isAdminNavItemActive(pathname, item))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to

  async function handleLogout() {
    const ok = await confirm({
      title: 'Đăng xuất',
      message: 'Bạn có chắc muốn đăng xuất khỏi trang quản trị?',
      confirmLabel: 'Đăng xuất',
      cancelLabel: 'Ở lại',
      variant: 'danger',
    })
    if (ok) logout()
  }

  function toggleGroup(id) {
    setCollapsed((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]))
  }

  return (
    <aside
      aria-label="Thanh điều hướng"
      className={cx(
        'relative z-30 hidden h-dvh shrink-0 flex-col border-r border-line bg-warm-100 font-ui transition-[width] duration-(--motion-base) ease-standard lg:flex',
        rail ? 'w-rail' : 'w-sidebar',
      )}
    >
      <div className={cx('flex h-topbar shrink-0 items-center gap-2.5', rail ? 'justify-center px-2' : 'pl-3 pr-2')}>
        <img src={logoSrc} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-line-strong" />
        {rail ? null : (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-body font-semibold leading-tight text-on-surface">QOA Florist</p>
              <p className="truncate text-caption text-warm-600">Quản trị cửa hàng</p>
            </div>
            <Tooltip content="Thu gọn" shortcut={['[']} placement="bottom">
              <IconButton icon="left_panel_close" label="Thu gọn thanh bên" size="sm" onClick={() => setRail(true)} />
            </Tooltip>
          </>
        )}
      </div>

      <nav aria-label="Điều hướng chính" data-scroll-lock-scrollable className={cx('min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-3 [scrollbar-width:thin]', rail ? 'px-2' : 'px-2')}>
        {ADMIN_NAV_GROUPS.map((group) => {
          const groupActive = group.items.some((item) => item.to === activeTo)
          const open = rail || !group.label || groupActive || !collapsed.includes(group.id)
          return (
            <div key={group.id} className={cx(group.label ? 'mt-4 first:mt-1' : 'mt-1')}>
              {group.label && !rail ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={open}
                  disabled={groupActive}
                  className="group/label mb-0.5 flex h-7 w-full items-center gap-1 rounded-item px-2 text-left text-caption font-medium text-warm-600 hover:text-on-surface disabled:cursor-default disabled:hover:text-warm-600"
                >
                  <span className="truncate">{group.label}</span>
                  {groupActive ? null : (
                    <MaterialIcon
                      name="arrow_drop_down"
                      className={cx('text-[1.1rem] opacity-0 transition-[opacity,transform] duration-(--motion-fast) group-hover/label:opacity-100 group-focus-visible/label:opacity-100', !open && '-rotate-90 opacity-100')}
                    />
                  )}
                </button>
              ) : null}
              {group.label && rail ? <div aria-hidden="true" className="mx-2 mb-2 mt-3 h-px bg-line" /> : null}
              {open ? (
                <ul className={cx('flex flex-col gap-px', rail && 'items-center')}>
                  {group.items.map((item) => (
                    <li key={item.to}>
                      <NavItem item={item} rail={rail} active={item.to === activeTo} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )
        })}
      </nav>

      <div className={cx('flex shrink-0 items-center gap-2 border-t border-line py-2.5', rail ? 'flex-col px-2' : 'px-3')}>
        {rail ? (
          <Tooltip content="Mở rộng" shortcut={['[']} placement="right">
            <IconButton icon="left_panel_open" label="Mở rộng thanh bên" size="sm" onClick={() => setRail(false)} />
          </Tooltip>
        ) : null}
        <Avatar name={username || 'Quản lý'} size="md" />
        {rail ? null : (
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-medium leading-tight text-on-surface">{username || 'Quản lý'}</p>
            <p className="truncate text-caption text-warm-600">Quản lý</p>
          </div>
        )}
        <Tooltip content="Đăng xuất" placement={rail ? 'right' : 'top'}>
          <IconButton icon="logout" label="Đăng xuất" size="sm" variant="ghost" onClick={() => void handleLogout()} />
        </Tooltip>
      </div>
    </aside>
  )
}

export default AdminSidebar

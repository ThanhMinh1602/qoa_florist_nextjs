import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import {
  ADMIN_SIDEBAR_SECTIONS,
  isAdminNavItemActive,
  isAdminSectionActive,
} from '../constants/adminNavItems'

function linkClass(isActive, nested = false, animatedCompact = false) {
  return [
    'group relative flex items-center gap-3 rounded-xl text-sm font-medium transition-[background-color,color,box-shadow] duration-200',
    nested ? 'px-3 py-2.5' : 'px-4 py-3',
    isActive
      ? animatedCompact ? 'text-on-primary' : 'bg-primary text-on-primary shadow-[0_8px_20px_rgba(74,48,32,0.16)]'
      : animatedCompact ? 'text-on-surface-variant hover:text-primary' : 'text-on-surface-variant hover:bg-surface-container-low hover:text-primary',
  ].join(' ')
}

function insetBackgroundClass(compact, active, group = false) {
  return [
    'pointer-events-none absolute inset-y-0 z-0 transition-[left,width,background-color,box-shadow,border-radius] duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
    compact
      ? '-left-1.5 w-[3.25rem] rounded-tl-2xl rounded-bl-2xl rounded-br-2xl rounded-tr-md'
      : 'left-0 w-full rounded-xl',
    active
      ? group ? 'bg-primary/10' : 'bg-primary shadow-[0_8px_20px_rgba(74,48,32,0.16)]'
      : 'bg-transparent group-hover:bg-surface-container-low',
  ].join(' ')
}

function animatedLabelClass(compact) {
  return `min-w-0 truncate transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none ${compact ? '-translate-x-2 opacity-0' : 'translate-x-0 opacity-100 delay-100'}`
}

function NavItemLink({ item, nested = false, onNavigate, compact = false, animatedCompact = false }) {
  return (
    <NavLink
      to={item.to}
      end={Boolean(item.end)}
      onClick={onNavigate}
      className={({ isActive }) => `${linkClass(isActive, nested, animatedCompact)} ${compact && !animatedCompact ? '!justify-center !gap-0 !px-2' : ''}`}
      title={compact ? item.label : undefined}
      aria-label={compact ? item.label : undefined}
    >
      {({ isActive }) => <>
        {animatedCompact ? <span aria-hidden="true" className={insetBackgroundClass(compact, isActive)} /> : null}
        <MaterialIcon name={item.icon} className={`relative z-10 shrink-0 transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:scale-110 motion-reduce:transition-none ${animatedCompact && compact ? '-translate-x-[7px]' : 'translate-x-0'} ${nested ? 'text-[1.15rem]' : 'text-[1.25rem]'}`} />
        {animatedCompact || !compact ? <span className={`relative z-10 ${animatedCompact ? animatedLabelClass(compact) : 'truncate'}`}>{item.label}</span> : null}
      </>}
    </NavLink>
  )
}

function AccordionGroup({ section, open, onToggle, onNavigate, compact = false, animatedCompact = false }) {
  const location = useLocation()
  const sectionActive = isAdminSectionActive(location.pathname, section)
  const showActive = sectionActive && (compact || !open)

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={compact ? undefined : open}
        className={[
          'group relative flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold transition-colors',
          compact && !animatedCompact ? '!justify-center !gap-0 !px-2' : '',
          showActive
            ? animatedCompact ? 'text-primary' : 'bg-primary/10 text-primary'
            : animatedCompact ? 'text-on-surface hover:text-primary' : 'text-on-surface hover:bg-surface-container-low hover:text-primary',
        ].join(' ')}
        title={compact ? section.label : undefined}
        aria-label={section.label}
      >
        {animatedCompact ? <span aria-hidden="true" className={insetBackgroundClass(compact, showActive, true)} /> : null}
        <MaterialIcon name={section.icon} className={`relative z-10 shrink-0 text-[1.25rem] transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:scale-110 motion-reduce:transition-none ${animatedCompact && compact ? '-translate-x-[7px]' : 'translate-x-0'}`} />
        {animatedCompact || !compact ? <span className={`relative z-10 flex-1 ${animatedCompact ? animatedLabelClass(compact) : 'min-w-0 truncate'}`}>{section.label}</span> : null}
        {animatedCompact || !compact ? <MaterialIcon
          name="expand_more"
          className={[
            'relative z-10 shrink-0 text-[1.25rem] text-outline transition-[opacity,transform] duration-300',
            open && !compact ? 'rotate-180' : '',
            compact ? 'opacity-0' : 'opacity-100 delay-100',
          ].join(' ')}
        /> : null}
      </button>

      {animatedCompact || !compact ? <div
        className={[
          'grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none',
          open && !compact ? 'grid-rows-[1fr] opacity-100 delay-100' : 'grid-rows-[0fr] opacity-0',
        ].join(' ')}
      >
        <div className="overflow-hidden">
          <div className="ml-3 space-y-0.5 border-l border-outline-variant/25 py-0.5 pl-3">
            {section.children.map((item) => (
              <NavItemLink key={item.to} item={item} nested onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      </div> : null}
    </div>
  )
}

function LinkSection({ section, onNavigate, compact = false, animatedCompact = false }) {
  return (
    <div className="space-y-1.5">
      {animatedCompact ? (
        <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${compact ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100 delay-100'}`}>
          <p className="overflow-hidden px-4 text-[10px] font-semibold tracking-[0.14em] text-outline uppercase">{section.label}</p>
        </div>
      ) : !compact ? <p className="px-4 text-[10px] font-semibold tracking-[0.14em] text-outline uppercase">{section.label}</p> : null}
      <NavItemLink item={section.item} onNavigate={onNavigate} compact={compact} animatedCompact={animatedCompact} />
    </div>
  )
}

/** Menu sidebar/drawer dạng nhóm accordion */
function AdminNavMenu({ onNavigate, className = '', sections = ADMIN_SIDEBAR_SECTIONS, compact = false, animatedCompact = false }) {
  const location = useLocation()
  const [openIds, setOpenIds] = useState(() =>
    sections
      .filter(
        (section) =>
          section.type === 'group' && isAdminSectionActive(location.pathname, section),
      )
      .map((section) => section.id),
  )

  useEffect(() => {
    const activeGroupIds = sections
      .filter(
        (section) =>
          section.type === 'group' && isAdminSectionActive(location.pathname, section),
      )
      .map((section) => section.id)

    if (activeGroupIds.length === 0) return
    setOpenIds((previous) => [...new Set([...previous, ...activeGroupIds])])
  }, [location.pathname, sections])

  function toggleGroup(id) {
    setOpenIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    )
  }

  return (
    <nav
      data-scroll-lock-scrollable
      className={['flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain [scrollbar-color:theme(colors.stone.300)_transparent] [scrollbar-width:thin]', animatedCompact ? 'gap-3 p-4' : compact ? 'gap-1 p-2' : 'gap-3 p-4', className].join(' ')}
    >
      {sections.map((section) => {
        if (section.type === 'link') {
          return <LinkSection key={section.id} section={section} onNavigate={onNavigate} compact={compact} animatedCompact={animatedCompact} />
        }

        return (
          <AccordionGroup
            key={section.id}
            section={section}
            open={openIds.includes(section.id)}
            onToggle={() => toggleGroup(section.id)}
            onNavigate={onNavigate}
            compact={compact}
            animatedCompact={animatedCompact}
          />
        )
      })}
    </nav>
  )
}

export default AdminNavMenu
export { isAdminNavItemActive }

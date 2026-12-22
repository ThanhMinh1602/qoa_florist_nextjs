import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import MaterialIcon from '../common/MaterialIcon'
import { cx } from './cx'

/**
 * <PageHeader title="Sổ quỹ" subtitle="Tháng 12" breadcrumbs={[{ label: 'Bán hàng', to: '/admin/manage' }, { label: 'Sổ quỹ' }]} actions={<Button>…</Button>} />
 * Mobile: tiêu đề + actions xuống dòng gọn; desktop: actions căn đáy bên phải.
 */
function PageHeader({ title, subtitle, actions, breadcrumbs, className }) {
  return (
    <header className={cx('flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 lg:items-end', className)}>
      <div className="min-w-0 flex-1 basis-64">
        {breadcrumbs?.length ? (
          <nav aria-label="Breadcrumb" className="mb-1 flex min-w-0 items-center gap-1 text-[13px] text-outline">
            {breadcrumbs.map((crumb, index) => {
              const last = index === breadcrumbs.length - 1
              return (
                <Fragment key={`${crumb.label}-${index}`}>
                  {index > 0 ? <MaterialIcon name="chevron_right" className="shrink-0 text-[1rem]" /> : null}
                  {crumb.to && !last ? (
                    <Link to={crumb.to} className="truncate rounded hover:text-primary hover:underline">{crumb.label}</Link>
                  ) : (
                    <span className="truncate" aria-current={last ? 'page' : undefined}>{crumb.label}</span>
                  )}
                </Fragment>
              )
            })}
          </nav>
        ) : null}
        <h1 className="font-display text-xl leading-tight text-primary lg:text-[1.75rem]">{title}</h1>
        {subtitle ? <p className="mt-1 text-[13px] text-on-surface-variant lg:text-sm">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div> : null}
    </header>
  )
}

export default PageHeader

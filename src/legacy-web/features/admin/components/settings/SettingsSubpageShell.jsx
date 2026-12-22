import { Link } from 'react-router-dom'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Skeleton } from '../../../../components/ui'

export function SettingsLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Đang tải">
      <Skeleton className="h-10 w-full max-w-md" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-10 w-full max-w-sm" />
    </div>
  )
}

/**
 * Khung màn settings: panel trắng bo góc.
 * Cuộn theo main admin (không nested overflow) để trang dài như Hướng dẫn vẫn vuốt được.
 */
function SettingsSubpageShell({
  title,
  description,
  children,
  actions,
  backTo = '/admin/settings',
  backLabel = 'Cài đặt web',
}) {
  const bottomPad = actions
    ? 'pb-[calc(var(--admin-bottom-nav-offset)+4.75rem)]'
    : 'pb-[calc(var(--admin-bottom-nav-offset)+1rem)]'

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <div className={`flex flex-1 flex-col p-2 sm:p-3 lg:p-4 lg:pb-4 ${bottomPad}`}>
        <section className="flex flex-1 flex-col rounded-2xl border border-line bg-surface-container-lowest shadow-card">
          <header className="shrink-0 border-b border-line px-4 py-3 sm:px-5 sm:py-3.5 lg:px-6 lg:py-4">
            <Link
              to={backTo}
              className="mb-1.5 inline-flex min-h-8 items-center gap-1 text-[13px] font-medium text-on-surface-variant transition hover:text-primary"
            >
              <MaterialIcon name="arrow_back" className="text-base" />
              {backLabel}
            </Link>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-xl leading-tight text-primary lg:text-[1.75rem]">
                  {title}
                </h2>
                {description ? (
                  <p className="mt-0.5 text-[13px] text-on-surface-variant lg:text-sm">{description}</p>
                ) : null}
              </div>
              {actions ? (
                <div className="hidden shrink-0 flex-wrap items-center gap-2 lg:flex">{actions}</div>
              ) : null}
            </div>
          </header>

          <div className="flex-1 p-4 sm:p-5 lg:p-6">
            {children}
          </div>
        </section>
      </div>

      {actions ? (
        <div className="glass-chrome fixed inset-x-0 bottom-[var(--admin-bottom-nav-offset)] z-30 border-t px-4 py-2.5 lg:hidden">
          {actions}
        </div>
      ) : null}
    </div>
  )
}

export default SettingsSubpageShell

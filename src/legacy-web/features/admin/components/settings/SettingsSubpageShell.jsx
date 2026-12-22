import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Skeleton } from '../../../../components/ui'
import { easings } from '../../../../lib/motion'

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
 * Khung màn con của Cài đặt (v2): tiêu đề + mô tả, nội dung trong thẻ trắng (bare → trang tự dựng thẻ),
 * thanh lưu dính đáy khi có `actions` (desktop và mobile, nằm trên bottom nav).
 * Cuộn theo main admin — không lồng overflow, trang dài như Hướng dẫn vẫn vuốt được.
 */
function SettingsSubpageShell({
  title,
  description,
  children,
  actions,
  bare = false,
  backTo = '/admin/settings',
  backLabel = 'Cài đặt web',
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <div className="flex-1 px-4 pt-5 lg:px-6">
        <motion.div
          className="mx-auto flex w-full max-w-6xl flex-col gap-5"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: easings.emphasized }}
        >
          <header>
            <Link
              to={backTo}
              className="-ml-1.5 inline-flex min-h-8 items-center gap-1 rounded-item px-1.5 text-dense font-medium text-warm-600 transition-colors hover:bg-warm-100 hover:text-on-surface"
            >
              <MaterialIcon name="arrow_back" className="text-[1.1rem]" />
              {backLabel}
            </Link>
            <h1 className="mt-1 text-heading font-semibold text-on-surface">{title}</h1>
            {description ? <p className="mt-0.5 text-body text-warm-600">{description}</p> : null}
          </header>

          {bare ? (
            children
          ) : (
            <section className="rounded-panel border border-line bg-surface-container-lowest p-4 shadow-e1 sm:p-5 lg:p-6">{children}</section>
          )}
        </motion.div>
      </div>

      {actions ? (
        <div className="sticky bottom-[var(--admin-bottom-nav-offset,0px)] lg:bottom-0 z-20 mt-6 border-t border-line bg-white/85 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-end gap-2 px-4 py-3 lg:px-6 [&>*]:flex-1 sm:[&>*]:flex-none">
            {actions}
          </div>
        </div>
      ) : (
        <div className="h-6 shrink-0 lg:h-8" aria-hidden="true" />
      )}
    </div>
  )
}

export default SettingsSubpageShell

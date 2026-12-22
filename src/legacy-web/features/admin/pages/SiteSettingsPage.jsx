import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import AdminPageHeader from '../components/AdminPageHeader'
import { SETTINGS_MENU_ITEMS } from '../components/settings/settingsHelpers'

function SiteSettingsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // OAuth callback API vẫn redirect về /admin/settings — chuyển sang trang Google Calendar.
  useEffect(() => {
    const google = searchParams.get('google')
    if (!google) return
    const next = new URLSearchParams()
    next.set('google', google)
    const message = searchParams.get('message')
    if (message) next.set('message', message)
    navigate(`/admin/settings/google-calendar?${next.toString()}`, { replace: true })
  }, [navigate, searchParams])

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        bordered
        title="Cài đặt web"
        subtitle="Chọn mục để chỉnh — mỗi phần mở trên màn hình riêng."
      />

      <div className="flex flex-1 flex-col p-4 lg:p-8">
        <nav aria-label="Mục cài đặt" className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3 sm:gap-4">
          {SETTINGS_MENU_ITEMS.map((item) => (
            <Link
              key={item.to}
              to={`/admin/settings/${item.to}`}
              className="group flex min-h-24 min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface-container-lowest p-4 shadow-card transition-[border-color,box-shadow] hover:border-primary/30 hover:shadow-pop sm:p-5"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-fixed text-primary">
                <MaterialIcon name={item.icon} className="text-2xl" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-on-surface">{item.title}</p>
                <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-on-surface-variant">
                  {item.description}
                </p>
              </div>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  )
}

export default SiteSettingsPage

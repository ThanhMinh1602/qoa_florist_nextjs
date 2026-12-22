import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { easings } from '../../../lib/motion'
import { SETTINGS_MENU_ITEMS } from '../components/settings/settingsHelpers'

const byKey = Object.fromEntries(SETTINGS_MENU_ITEMS.map((item) => [item.to, { ...item, href: `/admin/settings/${item.to}` }]))

const GROUPS = [
  { title: 'Vận hành', description: 'Quy trình, sao lưu và kết nối bên ngoài.', items: ['guide', 'backup', 'viettel-post', 'google-calendar'].map((key) => byKey[key]) },
  { title: 'Trang chủ khách hàng', description: 'Nội dung hiển thị trên website bán hàng.', items: ['hero', 'sections', 'price-tiers', 'footer'].map((key) => byKey[key]) },
  {
    title: 'Tài khoản',
    description: 'Bảo mật đăng nhập quản trị.',
    items: [{ icon: 'key', title: 'Đổi mật khẩu', description: 'Cập nhật mật khẩu đăng nhập admin.', href: '/admin/change-password' }],
  },
]

const grid = { hidden: {}, show: { transition: { staggerChildren: 0.045 } } }
const tile = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: easings.emphasized } },
}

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
    <div className="flex flex-1 flex-col gap-7 px-4 py-5 pb-6 lg:px-6 lg:pb-8">
      <header>
        <h1 className="text-heading font-semibold text-on-surface">Cài đặt web</h1>
        <p className="mt-0.5 text-body text-warm-600">Chọn mục để chỉnh — mỗi phần mở trên màn hình riêng.</p>
      </header>

      {GROUPS.map((group) => (
        <section key={group.title} aria-labelledby={`settings-${group.title}`}>
          <h2 id={`settings-${group.title}`} className="text-title-sm font-semibold text-on-surface">{group.title}</h2>
          <p className="mt-0.5 text-dense text-warm-600">{group.description}</p>
          <motion.ul className="mt-3 grid grid-cols-1 gap-3 min-[560px]:grid-cols-2 xl:grid-cols-4" variants={grid} initial="hidden" animate="show">
            {group.items.map((item) => (
              <motion.li key={item.href} variants={tile} className="min-w-0">
                <Link
                  to={item.href}
                  className="group flex h-full min-h-28 flex-col gap-3 rounded-panel border border-line bg-surface-container-lowest p-4 shadow-e1 transition-[border-color,box-shadow,transform] duration-(--motion-base) hover:-translate-y-0.5 hover:border-warm-400 hover:shadow-e2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <span className="flex items-start justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-field bg-warm-100 text-primary transition-colors duration-(--motion-base) group-hover:bg-primary group-hover:text-on-primary">
                      <MaterialIcon name={item.icon} className="text-[1.4rem]" />
                    </span>
                    <MaterialIcon name="arrow_forward" className="text-[1.15rem] text-warm-400 transition-[transform,color] duration-(--motion-base) group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none" />
                  </span>
                  <span className="block min-w-0">
                    <span className="block font-semibold text-on-surface">{item.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-dense text-warm-600">{item.description}</span>
                  </span>
                </Link>
              </motion.li>
            ))}
          </motion.ul>
        </section>
      ))}
    </div>
  )
}

export default SiteSettingsPage

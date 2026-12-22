import { useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import BrandLogo from '../../../components/common/BrandLogo'
import { Button, IconButton } from '../../../components/ui'
import { useAuth } from '../../../context/AuthContext'
import { easings } from '../../../lib/motion'
import { IME_CONTROL } from '../components/ImeField'

const stage = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.08 } } }
const rise = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.42, ease: easings.emphasized } } }

/** Hai vệt sáng ấm trôi rất chậm phía sau — chỉ để nền không chết, tắt khi giảm chuyển động. */
function AmbientGlow({ reduced }) {
  const drift = (x, y, duration) => (reduced ? {} : { animate: { x: [0, x, 0], y: [0, y, 0] }, transition: { duration, repeat: Infinity, ease: 'easeInOut' } })
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div className="absolute -left-24 -top-24 h-[22rem] w-[22rem] rounded-full bg-clay-100/70 blur-3xl" {...drift(40, 30, 16)} />
      <motion.div className="absolute -bottom-32 -right-20 h-[26rem] w-[26rem] rounded-full bg-warm-200/80 blur-3xl" {...drift(-36, -28, 20)} />
    </div>
  )
}

function LoginPage() {
  const { isAuthenticated, isLoading, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const reduced = useReducedMotion()
  const formRef = useRef(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const redirectPath = location.state?.from
    ? `${location.state.from.pathname}${location.state.from.search || ''}`
    : '/admin'

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-warm-50 px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <p className="flex items-center gap-2 text-body text-warm-600" role="status">
          <MaterialIcon name="progress_activity" className="animate-spin text-[1.2rem]" />
          Đang kiểm tra phiên đăng nhập…
        </p>
      </div>
    )
  }

  if (isAuthenticated) {
    return <Navigate to={redirectPath} replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    const result = await login(username.trim(), password)
    setIsSubmitting(false)

    if (!result.success) {
      setError(result.message)
      // lắc nhẹ khi sai mật khẩu (WAAPI để không tranh transform với framer)
      if (!reduced) formRef.current?.animate?.([{ translate: '0' }, { translate: '-8px' }, { translate: '7px' }, { translate: '-5px' }, { translate: '3px' }, { translate: '0' }], { duration: 400, easing: 'ease-out' })
      return
    }

    navigate(redirectPath, { replace: true })
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-warm-50 px-4 py-8 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] font-ui sm:px-5">
      <AmbientGlow reduced={reduced} />
      <motion.main className="relative w-full max-w-[400px]" variants={stage} initial="hidden" animate="show">
        <motion.div variants={rise} className="mb-7 flex flex-col items-center text-center">
          <motion.div
            initial={reduced ? false : { scale: 0.86, rotate: -6 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.1 }}
          >
            <BrandLogo size="md" center className="mb-4" />
          </motion.div>
          <h1 className="font-display text-display text-primary">QOA Florist</h1>
          <p className="mt-1 text-body text-warm-600">Đăng nhập để quản lý đơn hoa và cửa hàng</p>
        </motion.div>

        <motion.form
            ref={formRef}
            variants={rise}
            className="flex flex-col gap-4 rounded-panel border border-line bg-surface-container-lowest p-5 shadow-e2 sm:p-7"
            onSubmit={handleSubmit}
          >
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-on-surface-variant" htmlFor="username">Tên đăng nhập</label>
              <div className="relative">
                <MaterialIcon name="person" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[1.2rem] text-outline" />
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className={`${IME_CONTROL} h-12 pl-11 pr-3`}
                  placeholder="Nhập tên tài khoản"
                  autoComplete="username"
                  autoCapitalize="none"
                  required
                  enterKeyHint="next"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-on-surface-variant" htmlFor="password">Mật khẩu</label>
              <div className="relative">
                <MaterialIcon name="lock" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[1.2rem] text-outline" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={`${IME_CONTROL} h-12 pl-11 pr-12`}
                  placeholder="Nhập mật khẩu"
                  autoComplete="current-password"
                  required
                  enterKeyHint="go"
                />
                <IconButton
                  icon={showPassword ? 'visibility_off' : 'visibility'}
                  label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                />
              </div>
            </div>

            {error ? (
              <p className="flex items-start gap-2 rounded-field bg-danger-soft px-3.5 py-2.5 text-body text-danger" role="alert">
                <MaterialIcon name="error" className="mt-0.5 shrink-0 text-[1.1rem]" />
                {error}
              </p>
            ) : null}

            <Button type="submit" size="lg" block loading={isSubmitting} iconRight="arrow_forward" className="mt-1">
              {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </Button>
          </motion.form>
      </motion.main>
    </div>
  )
}

export default LoginPage

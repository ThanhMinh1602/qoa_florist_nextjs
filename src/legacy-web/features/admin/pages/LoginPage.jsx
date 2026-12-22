import { ImeInput } from '../../../components/common/ImeTextField'
import { useState } from 'react'
import { motion } from 'framer-motion'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import BrandLogo from '../../../components/common/BrandLogo'
import { Button, IconButton } from '../../../components/ui'
import { useAuth } from '../../../context/AuthContext'
import { easeOut } from '../../../lib/motion'

function LoginPage() {
  const { isAuthenticated, isLoading, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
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
      <div className="flex min-h-dvh items-center justify-center bg-background px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <p className="text-sm text-on-surface-variant" role="status">Đang kiểm tra phiên đăng nhập...</p>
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
      return
    }

    navigate(redirectPath, { replace: true })
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] font-body sm:px-5">
      <motion.main
        className="w-full max-w-[400px]"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: easeOut }}
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo size="md" center className="mb-4" />
          <h1 className="font-display text-2xl leading-tight text-primary sm:text-3xl">QOA Florist</h1>
          <p className="mt-1 text-sm text-on-surface-variant">Đăng nhập quản trị</p>
        </div>

        <form
          className="flex flex-col gap-4 rounded-2xl border border-line bg-surface-container-lowest p-5 shadow-card sm:p-7"
          onSubmit={handleSubmit}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-on-surface-variant" htmlFor="username">
              Tên đăng nhập
            </label>
            <div className="relative">
              <MaterialIcon
                name="person"
                className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-[1.2rem] text-outline"
              />
              <ImeInput
                id="username"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="input-glass with-leading-icon !h-12 !py-0 text-base"
                placeholder="Nhập tên tài khoản"
                autoComplete="username"
                required
                enterKeyHint="next"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-on-surface-variant" htmlFor="password">
              Mật khẩu
            </label>
            <div className="relative">
              <MaterialIcon
                name="lock"
                className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-[1.2rem] text-outline"
              />
              <ImeInput
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="input-glass with-leading-icon with-trailing-icon !h-12 !py-0 text-base"
                placeholder="Nhập mật khẩu"
                autoComplete="current-password"
                required
                enterKeyHint="go"
              />
              <IconButton
                icon={showPassword ? 'visibility_off' : 'visibility'}
                label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                onClick={() => setShowPassword((current) => !current)}
                className="absolute top-1/2 right-1 z-10 -translate-y-1/2"
              />
            </div>
          </div>

          {error ? (
            <p className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}

          <Button type="submit" size="lg" block loading={isSubmitting} iconRight="arrow_forward" className="mt-1 !h-12">
            {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </Button>
        </form>
      </motion.main>
    </div>
  )
}

export default LoginPage

import { ImeInput } from '../../../components/common/ImeTextField'
import { useState } from 'react'
import AdminPageHeader from '../components/AdminPageHeader'
import { Button, Card } from '../../../components/ui'
import { useAuth } from '../../../context/AuthContext'

function ChangePasswordPage() {
  const { username, changePassword } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setIsSubmitting(true)

    const result = await changePassword({
      currentPassword,
      newPassword,
      confirmPassword,
    })

    setIsSubmitting(false)

    if (!result.success) {
      setError(result.message)
      return
    }

    setSuccess(result.message || 'Đổi mật khẩu thành công.')
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
  }

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        bordered
        title="Đổi mật khẩu"
        subtitle={<>Tài khoản hiện tại: <span className="font-medium text-on-surface">{username}</span></>}
      />

      <div className="flex flex-1 flex-col p-4 lg:p-8">
        <Card as="div" padding="lg" className="mx-auto w-full max-w-lg">
          <form className="space-y-4" onSubmit={handleSubmit}>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Mật khẩu hiện tại</span>
              <ImeInput
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                className="input-glass !h-11 !py-0 text-base sm:text-sm"
                autoComplete="current-password"
                required
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Mật khẩu mới</span>
              <ImeInput
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                className="input-glass !h-11 !py-0 text-base sm:text-sm"
                autoComplete="new-password"
                minLength={6}
                required
              />
              <p className="mt-1.5 text-xs text-outline">Tối thiểu 6 ký tự.</p>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Xác nhận mật khẩu mới</span>
              <ImeInput
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="input-glass !h-11 !py-0 text-base sm:text-sm"
                autoComplete="new-password"
                minLength={6}
                required
              />
            </label>

            {error ? (
              <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
                {error}
              </p>
            ) : null}

            {success ? (
              <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success" role="status">
                {success}
              </p>
            ) : null}

            <Button type="submit" size="lg" block loading={isSubmitting}>
              {isSubmitting ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}

export default ChangePasswordPage

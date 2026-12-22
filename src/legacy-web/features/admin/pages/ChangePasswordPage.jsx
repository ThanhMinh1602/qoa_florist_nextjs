import { useState } from 'react'
import { Button, Card, IconButton, Input, useToast } from '../../../components/ui'
import { useAuth } from '../../../context/AuthContext'

function ChangePasswordPage() {
  const { username, changePassword } = useAuth()
  const toast = useToast()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const type = visible ? 'text' : 'password'
  const mismatch = Boolean(confirmPassword) && newPassword !== confirmPassword

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (mismatch) {
      setError('Mật khẩu xác nhận chưa khớp.')
      return
    }
    setIsSubmitting(true)

    const result = await changePassword({ currentPassword, newPassword, confirmPassword })

    setIsSubmitting(false)

    if (!result.success) {
      setError(result.message)
      toast.error('Chưa đổi được mật khẩu', { description: result.message })
      return
    }

    toast.success('Đã đổi mật khẩu', { description: result.message })
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
  }

  return (
    <div className="flex flex-1 flex-col gap-5 px-4 py-5 pb-6 lg:px-6 lg:pb-8">
      <header>
        <h1 className="text-heading font-semibold text-on-surface">Đổi mật khẩu</h1>
        <p className="mt-0.5 text-body text-warm-600">Tài khoản hiện tại: <span className="font-medium text-on-surface">{username}</span></p>
      </header>

      <Card as="div" padding="lg" className="w-full max-w-lg">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Input label="Mật khẩu hiện tại" type={type} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" required />
          <Input label="Mật khẩu mới" hint="Tối thiểu 6 ký tự." type={type} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" minLength={6} required />
          <Input label="Xác nhận mật khẩu mới" type={type} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={6} required error={mismatch ? 'Mật khẩu xác nhận chưa khớp.' : undefined} />

          {error && !mismatch ? <p className="rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">{error}</p> : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <IconButton icon={visible ? 'visibility_off' : 'visibility'} label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} variant="ghost" onClick={() => setVisible((value) => !value)} />
            <Button type="submit" loading={isSubmitting} disabled={mismatch}>
              {isSubmitting ? 'Đang lưu…' : 'Cập nhật mật khẩu'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

export default ChangePasswordPage

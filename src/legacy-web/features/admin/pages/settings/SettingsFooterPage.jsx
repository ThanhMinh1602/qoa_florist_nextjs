import { ImeInput } from '../../../../components/common/ImeTextField'
import { useEffect, useRef, useState } from 'react'
import { updateLandingSettingsApi } from '../../../../api/settingsApi'
import { LANDING_COPY_DEFAULTS, mergeLandingCopy } from '../../../../constants/landingCopy'
import { useDialog } from '../../../../context/DialogContext'
import { useLandingSettings } from '../../../../hooks/swr'
import SettingsSubpageShell, { SettingsLoading } from '../../components/settings/SettingsSubpageShell'
import { Button } from '../../../../components/ui'
import { buildLandingPayload, mergeSavedSettings } from '../../components/settings/settingsHelpers'

function SettingsFooterPage() {
  const { alert } = useDialog()
  const {
    settings,
    isLoading,
    isValidating,
    error: settingsError,
    mutate: mutateSettings,
  } = useLandingSettings()

  const [copy, setCopy] = useState(() => ({ ...LANDING_COPY_DEFAULTS }))
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const hydratedRef = useRef(false)

  useEffect(() => {
    // chỉ nạp form khi dữ liệu đã được revalidate, tránh nạp bản cache cũ
    if (!settings || isValidating || hydratedRef.current) return
    hydratedRef.current = true
    setCopy(mergeLandingCopy(settings))
  }, [settings, isValidating])

  useEffect(() => {
    if (settingsError) setError(settingsError.message || 'Không tải được cài đặt.')
  }, [settingsError])

  function updateCopyField(key, value) {
    setCopy((previous) => ({ ...previous, [key]: value }))
  }

  async function handleSave() {
    setIsSaving(true)
    setError('')
    try {
      const payload = buildLandingPayload({
        footerBrand: copy.footerBrand,
        footerTagline: copy.footerTagline,
        footerCopyright: copy.footerCopyright,
        footerEmail: copy.footerEmail,
        footerZaloPhone: copy.footerZaloPhone,
      })
      const result = await updateLandingSettingsApi(payload)
      const nextSettings = mergeSavedSettings(settings, result, payload)
      setCopy(mergeLandingCopy(nextSettings))
      await mutateSettings(nextSettings, { revalidate: false })
      setIsSaving(false)
      await alert({
        title: 'Đã lưu',
        message: 'Footer đã được cập nhật.',
        variant: 'success',
      })
    } catch (err) {
      const message = err.message || 'Không lưu được cài đặt.'
      setError(message)
      setIsSaving(false)
      await alert({ title: 'Lưu thất bại', message, variant: 'error' })
    }
  }

  const saveButton = (
    <Button size="lg" block className="lg:w-auto" onClick={handleSave} loading={isSaving} disabled={isLoading}>
      {isSaving ? 'Đang lưu...' : 'Lưu footer'}
    </Button>
  )

  return (
    <SettingsSubpageShell
      title="Footer"
      description="Brand, tagline, email và số Zalo."
      actions={saveButton}
    >
      {error ? (
        <p className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {isLoading || (!hydratedRef.current && !settingsError) ? (
        <SettingsLoading />
      ) : (
        <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className="text-[13px] font-medium text-on-surface-variant">Tên brand</span>
            <ImeInput
              type="text"
              value={copy.footerBrand}
              onChange={(event) => updateCopyField('footerBrand', event.target.value)}
              placeholder={LANDING_COPY_DEFAULTS.footerBrand}
              className="input-glass mt-1.5"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-on-surface-variant">Dòng copyright</span>
            <ImeInput
              type="text"
              value={copy.footerCopyright}
              onChange={(event) => updateCopyField('footerCopyright', event.target.value)}
              placeholder={LANDING_COPY_DEFAULTS.footerCopyright}
              className="input-glass mt-1.5"
            />
          </label>
          <label className="block md:col-span-2 lg:col-span-3">
            <span className="text-[13px] font-medium text-on-surface-variant">Tagline</span>
            <ImeInput
              type="text"
              value={copy.footerTagline}
              onChange={(event) => updateCopyField('footerTagline', event.target.value)}
              placeholder={LANDING_COPY_DEFAULTS.footerTagline}
              className="input-glass mt-1.5"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-on-surface-variant">Email liên hệ</span>
            <ImeInput
              type="email"
              value={copy.footerEmail}
              onChange={(event) => updateCopyField('footerEmail', event.target.value)}
              placeholder={LANDING_COPY_DEFAULTS.footerEmail}
              className="input-glass mt-1.5"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-on-surface-variant">Số Zalo (để trống = dùng env)</span>
            <ImeInput
              type="text"
              value={copy.footerZaloPhone}
              onChange={(event) => updateCopyField('footerZaloPhone', event.target.value)}
              placeholder="0798334803"
              className="input-glass mt-1.5"
            />
          </label>
        </div>
      )}
    </SettingsSubpageShell>
  )
}

export default SettingsFooterPage

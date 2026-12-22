import { ImeInput, ImeTextarea } from '../../../../components/common/ImeTextField'
import { useEffect, useRef, useState } from 'react'
import { updateLandingSettingsApi } from '../../../../api/settingsApi'
import { LANDING_COPY_DEFAULTS, mergeLandingCopy } from '../../../../constants/landingCopy'
import { useDialog } from '../../../../context/DialogContext'
import { useLandingSettings } from '../../../../hooks/swr'
import SettingsSubpageShell, { SettingsLoading } from '../../components/settings/SettingsSubpageShell'
import { Button } from '../../../../components/ui'
import { buildLandingPayload, mergeSavedSettings } from '../../components/settings/settingsHelpers'

const SECTION_FIELDS = [
  { key: 'priceTiersTitle', label: 'Mức giá', rows: 1 },
  { key: 'featuredTitle', label: 'Bán chạy', rows: 1 },
  { key: 'customCardTitle', label: 'Tiêu đề thiệp số', rows: 1 },
  { key: 'customCardEyebrow', label: 'Eyebrow thiệp số', rows: 1 },
  { key: 'customCardHeading', label: 'Heading trong panel', rows: 2, span: true },
  { key: 'customCardBody', label: 'Mô tả thiệp số', rows: 2, span: true },
  { key: 'customCardCta', label: 'Nút thiệp số', rows: 1 },
]

function SettingsSectionsPage() {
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
        priceTiersTitle: copy.priceTiersTitle,
        featuredTitle: copy.featuredTitle,
        customCardTitle: copy.customCardTitle,
        customCardEyebrow: copy.customCardEyebrow,
        customCardHeading: copy.customCardHeading,
        customCardBody: copy.customCardBody,
        customCardCta: copy.customCardCta,
      })
      const result = await updateLandingSettingsApi(payload)
      const nextSettings = mergeSavedSettings(settings, result, payload)
      setCopy(mergeLandingCopy(nextSettings))
      await mutateSettings(nextSettings, { revalidate: false })
      setIsSaving(false)
      await alert({
        title: 'Đã lưu',
        message: 'Tiêu đề các section đã được cập nhật.',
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
      {isSaving ? 'Đang lưu...' : 'Lưu tiêu đề'}
    </Button>
  )

  return (
    <SettingsSubpageShell
      title="Tiêu đề các section"
      description="Mức giá, bán chạy và khối thiệp số."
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
        <div className="space-y-8">
          <div>
            <h3 className="mb-3 text-[15px] font-semibold text-on-surface">Section trang chủ</h3>
            <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {SECTION_FIELDS.filter((field) =>
                ['priceTiersTitle', 'featuredTitle'].includes(field.key),
              ).map((field) => (
                <label key={field.key} className="block">
                  <span className="text-[13px] font-medium text-on-surface-variant">{field.label}</span>
                  <ImeInput
                    type="text"
                    value={copy[field.key]}
                    onChange={(event) => updateCopyField(field.key, event.target.value)}
                    placeholder={LANDING_COPY_DEFAULTS[field.key]}
                    className="input-glass mt-1.5"
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-[15px] font-semibold text-on-surface">Khối thiệp số</h3>
            <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {SECTION_FIELDS.filter((field) =>
                !['priceTiersTitle', 'featuredTitle'].includes(field.key),
              ).map((field) => (
                <label
                  key={field.key}
                  className={[
                    'block',
                    field.span ? 'md:col-span-2 xl:col-span-3' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span className="text-[13px] font-medium text-on-surface-variant">{field.label}</span>
                  {field.rows > 1 ? (
                    <ImeTextarea
                      rows={field.rows}
                      value={copy[field.key]}
                      onChange={(event) => updateCopyField(field.key, event.target.value)}
                      placeholder={LANDING_COPY_DEFAULTS[field.key]}
                      className="input-glass mt-1.5 resize-y"
                    />
                  ) : (
                    <ImeInput
                      type="text"
                      value={copy[field.key]}
                      onChange={(event) => updateCopyField(field.key, event.target.value)}
                      placeholder={LANDING_COPY_DEFAULTS[field.key]}
                      className="input-glass mt-1.5"
                    />
                  )}
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </SettingsSubpageShell>
  )
}

export default SettingsSectionsPage

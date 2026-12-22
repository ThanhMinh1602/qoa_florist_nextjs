import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, CardHeader, useToast } from '../../../components/ui'
import MobileFrame from '../../../components/common/MobileFrame'
import TopicGreetingScreen from '../../greeting/TopicGreetingScreen'
import TopicPicker, { readLastTheme, saveLastTheme } from '../../greeting/TopicPicker'
import { CollapsiblePreview } from '../../../components/mobile/CollapsiblePreview'
import { getEffectById } from '../../../constants/effects'
import { getOccasionById } from '../../../constants/occasions'
import { carryFormValues, getEmptyFormValues, getTopicQrForm, normalizePhraseList } from '../../../constants/topicQrForms'
import { useCards } from '../../../context/CardsContext'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import CardQrPanel, { PublicUrlWarning } from '../components/CardQrPanel'
import TopicQrForm from '../components/TopicQrForm'

function CreateQrPage() {
  const [theme, setTheme] = useState(readLastTheme)
  const { occasionId, effectId } = theme
  const occasion = getOccasionById(occasionId)
  const formConfig = getTopicQrForm(effectId)
  const [formData, setFormData] = useState(() => getEmptyFormValues(effectId, occasionId))
  const [savedCard, setSavedCard] = useState(null)
  const [saveError, setSaveError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const { createCard } = useCards()
  const toast = useToast()
  const isLgUp = useIsLgUp()

  const handleThemeChange = useCallback((next) => {
    setFormData((previous) => carryFormValues(previous, theme, next))
    setTheme(next)
    saveLastTheme(next)
    setSavedCard(null)
    setSaveError('')
  }, [theme])

  const handleFieldChange = useCallback((field, value) => {
    setSaveError('')
    setFormData((previous) => ({ ...previous, [field]: value }))
  }, [])

  async function handleSave() {
    if (!formConfig) return
    setIsSaving(true)
    setSaveError('')

    const result = await createCard({
      ...formData,
      topicId: occasionId,
      effectId,
    })

    setIsSaving(false)
    if (!result.success) {
      setSaveError(result.message)
      return
    }
    setSavedCard(result.card)
    toast.success('Đã tạo QR', { description: 'Tải ảnh hoặc sao chép link ngay bên dưới.' })
    setFormData(getEmptyFormValues(effectId, occasionId))
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-4 pt-5 lg:px-6">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-heading font-semibold text-on-surface">Tạo QR thiệp</h1>
          <p className="mt-0.5 text-body text-warm-600">Chọn dịp và hiệu ứng, nhập lời chúc, tạo QR gửi khách. Không gắn đơn giao.</p>
        </div>
        <Button as={Link} to="/admin/qr" variant="secondary" icon="list" size="sm">Danh sách</Button>
      </header>

      <div className="grid flex-1 gap-4 px-4 py-5 pb-6 md:gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-8 lg:px-6 lg:pb-8">
        <div className="space-y-4">
          <Card>
            <CardHeader title="1. Chọn dịp & hiệu ứng" subtitle={occasion?.description} />
            <TopicPicker
              className="mt-4"
              occasionId={occasionId}
              effectId={effectId}
              onChange={handleThemeChange}
            />
          </Card>

          {formConfig ? (
            <Card>
              <CardHeader
                title={`2. ${occasion?.name ?? ''} · ${getEffectById(effectId)?.name ?? formConfig.title}`}
                subtitle={formConfig.hint}
              />
              <div className="mt-4">
                <TopicQrForm
                  fields={formConfig.fields}
                  values={formData}
                  onChange={handleFieldChange}
                />
              </div>

              {saveError ? (
                <p className="mt-4 rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">
                  {saveError}
                </p>
              ) : null}

              {!savedCard ? <PublicUrlWarning className="mt-5" /> : null}

              <Button icon="qr_code_2" className="mt-5" onClick={handleSave} loading={isSaving}>
                {isSaving ? 'Đang tạo...' : 'Tạo QR & lưu'}
              </Button>

              {savedCard ? (
                <div className="mt-6">
                  <CardQrPanel card={savedCard} />
                </div>
              ) : null}
            </Card>
          ) : (
            <p className="rounded-field bg-warning-soft px-4 py-3 text-body text-warning">
              Chủ đề này chưa có form tạo QR.
            </p>
          )}
        </div>

        {isLgUp ? (
          <section className="lg:sticky lg:top-6">
            <MobileFrame label="Xem trước thiệp">
              <TopicGreetingScreen
                topicId={occasionId}
                effectId={effectId}
                headline={formData.headline}
                preview
                autoStart
                senderName={formData.senderName}
                recipientName={formData.recipientName}
                message={formData.message}
                keywords={normalizePhraseList(formData.keywords, 6)}
                messages={normalizePhraseList(formData.messages, 10)}
              />
            </MobileFrame>
          </section>
        ) : (
          <CollapsiblePreview label="Xem trước thiệp">
            <MobileFrame label="Xem trước thiệp">
              <TopicGreetingScreen
                topicId={occasionId}
                effectId={effectId}
                headline={formData.headline}
                preview
                autoStart
                senderName={formData.senderName}
                recipientName={formData.recipientName}
                message={formData.message}
                keywords={normalizePhraseList(formData.keywords, 6)}
                messages={normalizePhraseList(formData.messages, 10)}
              />
            </MobileFrame>
          </CollapsiblePreview>
        )}
      </div>
    </div>
  )
}

export default CreateQrPage

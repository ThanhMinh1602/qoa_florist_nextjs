import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import AdminPageHeader from '../components/AdminPageHeader'
import { Button, Card, CardHeader, Select } from '../../../components/ui'
import MobileFrame from '../../../components/common/MobileFrame'
import TopicGreetingScreen from '../../greeting/TopicGreetingScreen'
import { CollapsiblePreview } from '../../../components/mobile/CollapsiblePreview'
import { TOPICS } from '../../../constants/topics'
import { getEmptyFormValues, getTopicQrForm, normalizePhraseList } from '../../../constants/topicQrForms'
import { useCards } from '../../../context/CardsContext'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import CardQrPanel, { PublicUrlWarning } from '../components/CardQrPanel'
import TopicQrForm from '../components/TopicQrForm'

function CreateQrPage() {
  const availableTopics = useMemo(() => TOPICS.filter((topic) => topic.available), [])
  const [topicId, setTopicId] = useState(availableTopics[0]?.id ?? 'birthday')
  const selectedTopic = useMemo(
    () => availableTopics.find((topic) => topic.id === topicId),
    [availableTopics, topicId],
  )
  const formConfig = getTopicQrForm(topicId)
  const [formData, setFormData] = useState(() => getEmptyFormValues(topicId))
  const [savedCard, setSavedCard] = useState(null)
  const [saveError, setSaveError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const { createCard } = useCards()
  const isLgUp = useIsLgUp()

  const handleTopicSelect = useCallback((nextTopicId) => {
    setTopicId(nextTopicId)
    setFormData(getEmptyFormValues(nextTopicId))
    setSavedCard(null)
    setSaveError('')
  }, [])

  const handleFieldChange = useCallback((field, value) => {
    setSaveError('')
    setFormData((previous) => ({ ...previous, [field]: value }))
  }, [])

  async function handleSave() {
    if (!formConfig) return
    setIsSaving(true)
    setSaveError('')

    const result = await createCard({
      topicId,
      ...formData,
    })

    setIsSaving(false)
    if (!result.success) {
      setSaveError(result.message)
      return
    }
    setSavedCard(result.card)
    setFormData(getEmptyFormValues(topicId))
  }

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        bordered
        title="Tạo QR thiệp"
        subtitle="Chọn chủ đề animation, nhập form tương ứng, tạo QR gửi khách. Không gắn đơn giao."
        actions={<Button as={Link} to="/admin/qr" variant="secondary" icon="list">Danh sách</Button>}
      />

      <div className="grid flex-1 gap-4 p-4 md:gap-6 md:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-10">
        <div className="space-y-4">
          <Card>
            <CardHeader title="1. Chọn chủ đề" subtitle={selectedTopic?.description} />
            <Select
              aria-label="Chủ đề thiệp"
              value={topicId}
              onChange={(event) => handleTopicSelect(event.target.value)}
              options={availableTopics.map((topic) => ({ value: topic.id, label: topic.name }))}
              inputClassName="!h-11"
            />
          </Card>

          {formConfig ? (
            <Card>
              <CardHeader title={`2. ${formConfig.title}`} subtitle={formConfig.hint} />
              <div className="mt-4">
                <TopicQrForm
                  fields={formConfig.fields}
                  values={formData}
                  onChange={handleFieldChange}
                />
              </div>

              {saveError ? (
                <p className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
                  {saveError}
                </p>
              ) : null}

              {!savedCard ? <PublicUrlWarning className="mt-5" /> : null}

              <Button size="lg" icon="qr_code_2" className="mt-5" onClick={handleSave} loading={isSaving}>
                {isSaving ? 'Đang tạo...' : 'Tạo QR & lưu'}
              </Button>

              {savedCard ? (
                <div className="mt-6">
                  <CardQrPanel card={savedCard} />
                </div>
              ) : null}
            </Card>
          ) : (
            <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
              Chủ đề này chưa có form tạo QR.
            </p>
          )}
        </div>

        {isLgUp ? (
          <section className="lg:sticky lg:top-6">
            <MobileFrame label="Xem trước thiệp">
              <TopicGreetingScreen
                topicId={topicId}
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
                topicId={topicId}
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

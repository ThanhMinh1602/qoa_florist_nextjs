import { useCallback, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import MobileFrame from '../../../components/common/MobileFrame'
import { easeOut } from '../../../lib/motion'
import { TOPICS } from '../../../constants/topics'
import {
  getEmptyFormValues,
  getTopicQrForm,
  normalizePhraseList,
} from '../../../constants/topicQrForms'
import { useCards } from '../../../context/CardsContext'
import TopicGreetingScreen from '../../greeting/TopicGreetingScreen'
import TopicQrForm from '../../admin/components/TopicQrForm'
import { getAuthToken } from '../../../utils/authStorage'
import { getMusicName } from '../../../constants/galaxyMusic'
import { Input } from '../../../components/ui'
import { submitCardRequest } from '../api/cardRequestApi'

function toPublicFields(fields = []) {
  return fields.map((field) => {
    if (field.name === 'label') {
      return {
        ...field,
        label: 'Tên của bạn',
        placeholder: 'VD: Minh',
        help: undefined,
      }
    }
    if (field.name === 'phone') {
      return {
        ...field,
        label: 'Số điện thoại',
        required: true,
        help: undefined,
      }
    }
    return { ...field, help: undefined }
  })
}

function resolvePublicLabel(formData) {
  const fromLabel = formData.label?.trim()
  if (fromLabel) return `${fromLabel} · web`
  const fromRecipient = formData.recipientName?.trim()
  if (fromRecipient) return `${fromRecipient} · web`
  return `Thiệp web · ${new Date().toLocaleDateString('vi-VN')}`
}

/** Gộp nội dung thiệp thành ghi chú cho shop (đơn công khai không có token nên không tạo thẻ trực tiếp). */
function buildRequestNote(topicName, data) {
  const lines = [`[Yêu cầu thiệp QR từ web] Chủ đề: ${topicName}`]
  if (data.recipientName) lines.push(`Người nhận: ${data.recipientName}`)
  if (data.senderName) lines.push(`Người gửi: ${data.senderName}`)
  if (data.message) lines.push(`Lời chúc: ${data.message}`)
  const keywords = normalizePhraseList(data.keywords, 6)
  if (keywords.length) lines.push(`Keyword: ${keywords.join(' | ')}`)
  const messages = normalizePhraseList(data.messages, 10)
  if (messages.length) lines.push(`Lời nhắn: ${messages.join(' | ')}`)
  if (data.music) lines.push(`Nhạc nền: ${getMusicName(data.music) || data.music}`)
  return lines.join('\n')
}

function CreateCardPage() {
  const availableTopics = useMemo(() => TOPICS.filter((topic) => topic.available), [])
  const [topicId, setTopicId] = useState(availableTopics[0]?.id ?? 'birthday')
  const formConfig = getTopicQrForm(topicId)
  const publicFields = useMemo(() => toPublicFields(formConfig?.fields || []), [formConfig])
  const [formData, setFormData] = useState(() => getEmptyFormValues(topicId))
  const [savedCard, setSavedCard] = useState(null)
  const [saveError, setSaveError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [previewKey, setPreviewKey] = useState(0)
  const { createCard } = useCards()
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [requestSent, setRequestSent] = useState(null)
  const idempotencyKeyRef = useRef(globalThis.crypto?.randomUUID?.() || String(Date.now()))

  const handleTopicSelect = useCallback((nextTopicId) => {
    setTopicId(nextTopicId)
    setFormData(getEmptyFormValues(nextTopicId))
    setSavedCard(null)
    setRequestSent(null)
    setSaveError('')
    setPreviewKey((current) => current + 1)
  }, [])

  const handleFieldChange = useCallback((field, value) => {
    setSaveError('')
    setFormData((previous) => ({ ...previous, [field]: value }))
  }, [])

  async function handleSave() {
    if (!formConfig) return
    setSaveError('')

    // Admin đang đăng nhập: tạo thẻ trực tiếp như trước.
    if (getAuthToken()) {
      setIsSaving(true)
      const result = await createCard({
        topicId,
        ...formData,
        label: resolvePublicLabel(formData),
      })
      setIsSaving(false)
      if (!result.success) {
        setSaveError(result.message)
        return
      }
      setSavedCard(result.card)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    // Khách: gửi yêu cầu qua POST /api/custom-requests (công khai, server tự ép source 'custom').
    const customerName = formData.label?.trim()
    const customerPhone = String(formData.phone || '').trim()
    if (!customerName || !customerPhone || !deliveryAddress.trim()) {
      setSaveError('Vui lòng nhập tên, số điện thoại và địa chỉ nhận hoa.')
      return
    }
    if (topicId === 'galaxy_love' && (!normalizePhraseList(formData.keywords, 6).length || !normalizePhraseList(formData.messages, 10).length)) {
      setSaveError('Vui lòng nhập ít nhất 1 keyword và 1 lời nhắn.')
      return
    }
    if (topicId !== 'galaxy_love' && !(formData.recipientName?.trim() && formData.message?.trim())) {
      setSaveError('Vui lòng nhập tên người nhận và lời chúc.')
      return
    }
    setIsSaving(true)
    try {
      const result = await submitCardRequest({
        topicId,
        customerName,
        customerPhone,
        deliveryAddress: deliveryAddress.trim(),
        senderName: formData.senderName,
        note: buildRequestNote(formConfig.title, formData),
        idempotencyKey: idempotencyKeyRef.current,
      })
      setRequestSent(result.data || {})
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      setSaveError(error.message || 'Không gửi được yêu cầu. Vui lòng thử lại.')
    } finally {
      setIsSaving(false)
    }
  }

  function handleCreateAnother() {
    setSavedCard(null)
    setRequestSent(null)
    idempotencyKeyRef.current = globalThis.crypto?.randomUUID?.() || String(Date.now())
    setCopied(false)
    setFormData(getEmptyFormValues(topicId))
    setSaveError('')
  }

  async function copyCode() {
    const code = savedCard?.code || savedCard?.id
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  function replayPreview() {
    setPreviewKey((current) => current + 1)
  }

  const preview = (
    <TopicGreetingScreen
      key={`${topicId}-${previewKey}`}
      topicId={topicId}
      preview
      autoStart
      senderName={formData.senderName}
      recipientName={formData.recipientName || formData.label}
      message={formData.message}
      keywords={normalizePhraseList(formData.keywords, 6)}
      messages={normalizePhraseList(formData.messages, 10)}
    />
  )

  if (requestSent) {
    return (
      <motion.div
        className="mx-auto max-w-lg px-5 py-14 text-center sm:px-8"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: easeOut }}
      >
        <MaterialIcon name="check_circle" className="text-5xl text-success" />
        <h1 className="font-display mt-3 text-3xl text-on-surface">Đã gửi yêu cầu</h1>
        <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">
          QOA đã nhận nội dung thiệp của bạn và sẽ liên hệ qua số điện thoại để xác nhận bó hoa và gắn QR.
        </p>
        {requestSent.invoiceCode ? (
          <p className="mt-6 text-sm text-on-surface-variant">
            Mã yêu cầu <span className="font-mono text-lg font-semibold text-primary">{requestSent.invoiceCode}</span>
          </p>
        ) : null}
        <div className="mt-8 flex flex-col gap-3">
          <Link to="/shop" className="btn-primary h-12">Chọn hoa kèm thiệp</Link>
          <button type="button" onClick={handleCreateAnother} className="btn-glass h-12">Gửi yêu cầu khác</button>
        </div>
      </motion.div>
    )
  }

  if (savedCard) {
    return (
      <motion.div
        className="mx-auto max-w-lg px-5 py-14 sm:px-8"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: easeOut }}
      >
        <div className="text-center">
          <h1 className="font-display mt-2 text-3xl text-on-surface">Thiệp đã sẵn sàng</h1>
          <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">
            Mua hoa tại QOA và nhắc mã thiệp bên dưới để shop gắn QR lên bó hoa.
          </p>
          <div className="mt-8 border-y border-outline-variant/20 py-6">
            <p className="text-sm text-outline">Mã thiệp</p>
            <p className="mt-2 font-mono text-3xl font-bold tracking-[0.2em] text-primary">
              {savedCard.code || savedCard.id}
            </p>
            <button
              type="button"
              onClick={copyCode}
              className="mt-3 text-sm font-semibold text-primary hover:underline"
            >
              {copied ? 'Đã sao chép' : 'Sao chép mã'}
            </button>
          </div>
          <div className="mt-8 flex flex-col gap-3">
            <Link to="/shop" className="btn-primary h-12">
              Mua hoa kèm thiệp QR
            </Link>
            <button type="button" onClick={handleCreateAnother} className="btn-glass h-12">
              Tạo thiệp khác
            </button>
          </div>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-5 pb-20 pt-6 sm:px-8 lg:px-10">
      <motion.div
        className="mb-8 lg:mb-10"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: easeOut }}
      >
        <h1 className="font-display text-3xl text-on-surface sm:text-4xl">Tạo thiệp</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Soạn lời chúc, xem trước, rồi mua hoa để nhận QR trên bó hoa.
        </p>
      </motion.div>

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <motion.section
          className="order-1 lg:sticky lg:top-28 lg:order-none"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: easeOut }}
        >
          <div className="flex justify-center lg:justify-start">
            <MobileFrame label="">{preview}</MobileFrame>
          </div>
          <button
            type="button"
            onClick={replayPreview}
            className="mx-auto mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-primary hover:underline lg:mx-0"
          >
            <MaterialIcon name="replay" className="text-lg" />
            Chạy lại từ đầu
          </button>
        </motion.section>

        <motion.section
          className="order-2 min-w-0"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.06, ease: easeOut }}
        >
          <div className="flex flex-wrap gap-2">
            {availableTopics.map((topic) => {
              const selected = topic.id === topicId
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => handleTopicSelect(topic.id)}
                  className={[
                    'rounded-full px-4 py-2 text-sm font-semibold transition',
                    selected
                      ? 'bg-primary text-on-primary'
                      : 'border border-line-strong bg-surface-container-lowest text-on-surface-variant hover:text-primary',
                  ].join(' ')}
                >
                  {topic.name}
                </button>
              )
            })}
          </div>

          {formConfig ? (
            <div className="mt-8">
              <TopicQrForm fields={publicFields} values={formData} onChange={handleFieldChange} />

              {!getAuthToken() ? (
                <Input
                  className="mt-5"
                  label="Địa chỉ nhận hoa"
                  required
                  value={deliveryAddress}
                  onChange={(event) => {
                    setSaveError('')
                    setDeliveryAddress(event.target.value)
                  }}
                  placeholder="Số nhà, đường, phường/xã, tỉnh/thành"
                  autoComplete="street-address"
                />
              ) : null}

              {saveError ? (
                <p className="mt-4 text-sm text-danger" role="alert">
                  {saveError}
                </p>
              ) : null}

              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="btn-primary mt-8 h-12 w-full sm:w-auto sm:min-w-[220px] sm:px-8"
              >
                {isSaving ? 'Đang gửi...' : getAuthToken() ? 'Hoàn tất thiệp' : 'Gửi yêu cầu cho shop'}
              </button>
              <p className="mt-3 text-xs text-outline">
                Shop sẽ liên hệ xác nhận, chọn hoa và gắn QR thiệp lên bó hoa cho bạn.
              </p>
            </div>
          ) : (
            <p className="mt-8 text-sm text-warning">Chủ đề này chưa mở tạo thiệp.</p>
          )}
        </motion.section>
      </div>
    </div>
  )
}

export default CreateCardPage

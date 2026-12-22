import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import {
  createCardApi,
  deleteCardApi,
  fetchCardById as fetchCardByIdApi,
  fetchCards as fetchCardsApi,
  updateCardApi,
} from '../api/cardsApi'
import { getTopicQrForm, normalizePhraseList } from '../constants/topicQrForms'
import { resolveCardTheme } from '../constants/occasions'

/**
 * Form → body API theo hiệu ứng. topicId = dịp (hoặc id cũ), effectId = hiệu ứng.
 * Trả { message } khi thiếu dữ liệu, ngược lại { body }.
 */
function buildCardBody({ topicId, effectId: rawEffectId, label, senderName, recipientName, phone, message, keywords, messages, music, headline }) {
  if (!topicId) return { message: 'Vui lòng chọn chủ đề thiệp.' }
  const { effectId } = resolveCardTheme({ topicId, effectId: rawEffectId })
  const trimmedLabel = label?.trim()
  const base = { topicId, effectId, label: trimmedLabel, phone: phone?.trim() ?? '' }

  if (effectId === 'galaxy_love') {
    if (!trimmedLabel) return { message: 'Vui lòng nhập tên khách hàng.' }
    const kw = normalizePhraseList(keywords, 6)
    const msgs = normalizePhraseList(messages, 10)
    if (kw.length === 0) return { message: 'Nhập ít nhất 1 keyword (tối đa 6).' }
    if (msgs.length === 0) return { message: 'Nhập ít nhất 1 lời nhắn (tối đa 10).' }
    return { body: { ...base, keywords: kw, messages: msgs, music: String(music ?? '').trim() } }
  }

  const trimmedRecipient = recipientName?.trim()
  const trimmedMessage = message?.trim()
  if (!trimmedLabel) return { message: 'Vui lòng nhập tên gợi nhớ cho QR.' }
  if (!trimmedRecipient || !trimmedMessage) {
    return { message: 'Vui lòng nhập đầy đủ tên người nhận và lời nhắn theo chủ đề.' }
  }
  const body = {
    ...base,
    senderName: senderName?.trim() ?? '',
    recipientName: trimmedRecipient,
    message: trimmedMessage,
  }
  // Thiệp 3D (GreetingStage): gửi kèm lời nhắn phụ, keyword, nhạc, tiêu đề lớn.
  if (getTopicQrForm(effectId)?.scene) {
    Object.assign(body, {
      keywords: normalizePhraseList(keywords, 6),
      messages: normalizePhraseList(messages, 10),
      music: String(music ?? '').trim(),
      headline: String(headline ?? '').trim(),
    })
  }
  return { body }
}

const CardsContext = createContext(null)

export function CardsProvider({ children }) {
  const [cards, setCards] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const fetchCards = useCallback(async (filters = {}) => {
    setIsLoading(true)
    setError('')

    try {
      const result = await fetchCardsApi(filters)
      setCards(result.data)
      return { success: true, cards: result.data }
    } catch (err) {
      const message = err.message || 'Không thể tải danh sách thiệp.'
      setError(message)
      return { success: false, message }
    } finally {
      setIsLoading(false)
    }
  }, [])

  const createCard = useCallback(async (values) => {
    const { body, message } = buildCardBody(values)
    if (!body) return { success: false, message }

    setError('')
    try {
      const result = await createCardApi(body)
      setCards((previous) => [result.data, ...previous])
      return { success: true, card: result.data }
    } catch (err) {
      const errMessage = err.message || 'Không thể tạo thiệp.'
      setError(errMessage)
      return { success: false, message: errMessage }
    }
  }, [])

  const updateCard = useCallback(async (id, values) => {
    if (!id) {
      return { success: false, message: 'Thiếu mã thiệp.' }
    }
    const { body, message } = buildCardBody({ ...values, topicId: values.topicId || 'birthday' })
    if (!body) return { success: false, message }

    setError('')
    try {
      const result = await updateCardApi(id, body)
      setCards((previous) => previous.map((card) => (card.id === id ? result.data : card)))
      return { success: true, card: result.data }
    } catch (err) {
      const errMessage = err.message || 'Không thể cập nhật thiệp.'
      setError(errMessage)
      return { success: false, message: errMessage }
    }
  }, [])

  const deleteCard = useCallback(async (id) => {
    setError('')

    try {
      await deleteCardApi(id)
      setCards((previous) => previous.filter((card) => card.id !== id))
      return { success: true }
    } catch (err) {
      const message = err.message || 'Không thể xóa thiệp.'
      setError(message)
      return { success: false, message }
    }
  }, [])

  const getCardById = useCallback(
    (id) => cards.find((card) => card.id === id) ?? null,
    [cards],
  )

  const fetchCardById = useCallback(async (id) => {
    const cached = cards.find((card) => card.id === id)
    if (cached) {
      return { success: true, card: cached }
    }

    try {
      const result = await fetchCardByIdApi(id)
      return { success: true, card: result.data }
    } catch (err) {
      return {
        success: false,
        message: err.message || 'Không tìm thấy thiệp.',
      }
    }
  }, [cards])

  const value = useMemo(
    () => ({
      cards,
      isLoading,
      error,
      fetchCards,
      createCard,
      updateCard,
      deleteCard,
      getCardById,
      fetchCardById,
    }),
    [
      cards,
      isLoading,
      error,
      fetchCards,
      createCard,
      updateCard,
      deleteCard,
      getCardById,
      fetchCardById,
    ],
  )

  return <CardsContext.Provider value={value}>{children}</CardsContext.Provider>
}

export function useCards() {
  const context = useContext(CardsContext)

  if (!context) {
    throw new Error('useCards must be used within CardsProvider')
  }

  return context
}

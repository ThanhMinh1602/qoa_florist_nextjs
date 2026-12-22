import { ImeInput } from '../../../components/common/ImeTextField'
import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import AdminPageHeader from '../components/AdminPageHeader'
import { Badge, Button, Card, EmptyState, IconButton, Skeleton, Table, Td, Th, Tr } from '../../../components/ui'
import { overlayFade, sheetEnter } from '../../../lib/motion'
import TopicLabel from '../../../components/common/TopicLabel'
import { getTopicById } from '../../../constants/topics'
import { cardToFormValues, getTopicQrForm } from '../../../constants/topicQrForms'
import { getMusicName } from '../../../constants/galaxyMusic'
import { useCards } from '../../../context/CardsContext'
import { useDialog } from '../../../context/DialogContext'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { formatTimeAgo } from '../../../utils/formatTimeAgo'
import { buildGreetingUrl } from '../../../constants/app'
import CardQrPanel from '../components/CardQrPanel'
import TopicQrForm from '../components/TopicQrForm'

function formatCreatedAt(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function cardSource(card) {
  return String(card.label || '').includes('· web') ? 'Web' : 'Shop'
}

function displayLabel(card) {
  return (card.label || '').replace(/\s*·\s*web$/i, '').trim() || '(Chưa đặt tên)'
}

function messagePreview(card) {
  if (card.topicId === 'galaxy_love') {
    const keywords = (card.keywords || []).filter(Boolean).slice(0, 3).join(' · ')
    const firstMessage = (card.messages || []).filter(Boolean)[0] || card.message || ''
    return [keywords, firstMessage].filter(Boolean).join(' — ') || '—'
  }
  return card.message || '—'
}

function QrDetailModal({ card, onClose, onDelete, onUpdated, startInEdit = false }) {
  useScrollLock(true)
  const { updateCard } = useCards()
  const topic = getTopicById(card.topicId)
  const formConfig = getTopicQrForm(card.topicId)
  const greetingUrl = buildGreetingUrl(card.id)

  const [editing, setEditing] = useState(startInEdit)
  const [formData, setFormData] = useState(() => cardToFormValues(card))
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    setFormData(cardToFormValues(card))
    setEditing(startInEdit)
    setSaveError('')
  }, [card, startInEdit])

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') {
        if (editing) {
          setEditing(false)
          setFormData(cardToFormValues(card))
          setSaveError('')
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, editing, card])

  function handleFieldChange(field, value) {
    setSaveError('')
    setFormData((previous) => ({ ...previous, [field]: value }))
  }

  async function handleSave() {
    setIsSaving(true)
    setSaveError('')
    const result = await updateCard(card.id, {
      topicId: card.topicId,
      ...formData,
    })
    setIsSaving(false)
    if (!result.success) {
      setSaveError(result.message)
      return
    }
    setEditing(false)
    onUpdated?.(result.card)
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 md:items-center md:p-4"
      {...overlayFade}
    >
      <button
        type="button"
        className="absolute inset-0 bg-inverse-surface/40"
        aria-label="Đóng"
        onClick={onClose}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        className="relative z-10 flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-surface-container-lowest shadow-modal md:rounded-2xl"
        {...sheetEnter}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-5 sm:px-8">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-outline">
              {editing ? 'Sửa QR' : 'Chi tiết QR'}
            </p>
            <h3 className="mt-1 truncate text-xl font-semibold text-on-surface sm:text-2xl">
              {card.label || card.recipientName || 'Thiệp QR'}
            </h3>
            <p className="mt-1 text-base text-on-surface-variant">
              {card.code ? (
                <span className="mr-2 font-mono font-semibold tracking-wide text-primary">
                  {card.code}
                </span>
              ) : null}
              {topic?.name ?? card.topicId}
            </p>
          </div>
          <IconButton icon="close" label="Đóng" onClick={onClose} className="shrink-0" />
        </div>

        <div
          data-scroll-lock-scrollable
          className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 py-5 sm:px-8 sm:py-6"
        >
          {editing && formConfig ? (
            <>
              <TopicQrForm
                fields={formConfig.fields}
                values={formData}
                onChange={handleFieldChange}
              />
              {saveError ? (
                <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
                  {saveError}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <dl className="grid gap-4 md:grid-cols-2 md:gap-5">
                <div className="md:col-span-2">
                  <dt className="text-[13px] font-medium text-outline">
                    Mã thiệp
                  </dt>
                  <dd className="mt-1 font-mono text-base font-semibold tracking-wide text-primary">
                    {card.code || '—'}
                  </dd>
                </div>
                <div className="md:col-span-2">
                  <dt className="text-[13px] font-medium text-outline">
                    {card.topicId === 'galaxy_love' ? 'Tên khách hàng' : 'Tên gợi nhớ'}
                  </dt>
                  <dd className="mt-1 text-base font-medium text-on-surface">{card.label || '—'}</dd>
                </div>

                {card.topicId === 'galaxy_love' ? (
                  <>
                    <div className="md:col-span-2">
                      <dt className="text-[13px] font-medium text-outline">
                        Keywords
                      </dt>
                      <dd className="mt-1 text-base text-on-surface">
                        {(card.keywords || []).filter(Boolean).join(' · ') || '—'}
                      </dd>
                    </div>
                    <div className="md:col-span-2">
                      <dt className="text-[13px] font-medium text-outline">
                        Lời nhắn
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-on-surface">
                        {(card.messages || []).filter(Boolean).join('\n') || card.message || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[13px] font-medium text-outline">
                        Nhạc nền
                      </dt>
                      <dd className="mt-1 text-base text-on-surface">
                        {getMusicName(card.music) || '—'}
                      </dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <dt className="text-[13px] font-medium text-outline">
                        Người nhận
                      </dt>
                      <dd className="mt-1 text-base font-medium text-on-surface">
                        {card.recipientName || '—'}
                      </dd>
                    </div>
                    {card.senderName ? (
                      <div>
                        <dt className="text-[13px] font-medium text-outline">
                          Người gửi
                        </dt>
                        <dd className="mt-1 text-base text-on-surface">{card.senderName}</dd>
                      </div>
                    ) : null}
                    <div className="md:col-span-2">
                      <dt className="text-[13px] font-medium text-outline">
                        Lời chúc
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-on-surface">
                        {card.message || '—'}
                      </dd>
                    </div>
                  </>
                )}

                {card.phone ? (
                  <div>
                    <dt className="text-[13px] font-medium text-outline">
                      SĐT
                    </dt>
                    <dd className="mt-1 text-base text-on-surface">{card.phone}</dd>
                  </div>
                ) : null}

                <div>
                  <dt className="text-[13px] font-medium text-outline">
                    Tạo lúc
                  </dt>
                  <dd className="mt-1 text-base text-on-surface">{formatTimeAgo(card.createdAt)}</dd>
                </div>

                <div className="md:col-span-2">
                  <dt className="text-[13px] font-medium text-outline">
                    Link
                  </dt>
                  <dd className="mt-1 break-all text-base text-primary">{greetingUrl}</dd>
                </div>
              </dl>

              <CardQrPanel card={card} embedded qrSize={260} />
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-line px-6 py-4 sm:px-8 sm:py-5">
          {editing ? (
            <>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  setEditing(false)
                  setFormData(cardToFormValues(card))
                  setSaveError('')
                }}
                disabled={isSaving}
              >
                Hủy
              </Button>
              <Button size="lg" onClick={handleSave} loading={isSaving}>
                {isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" size="lg" onClick={onClose}>Đóng</Button>
              <Button
                size="lg"
                icon="edit"
                onClick={() => {
                  setFormData(cardToFormValues(card))
                  setEditing(true)
                  setSaveError('')
                }}
              >
                Sửa
              </Button>
              <Button variant="ghost" size="lg" className="text-danger hover:bg-danger-soft hover:text-danger" onClick={() => onDelete(card)}>
                Xóa QR
              </Button>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

function QrListPage() {
  const { cards, isLoading, error, fetchCards, deleteCard } = useCards()
  const { confirm, alert } = useDialog()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [startInEdit, setStartInEdit] = useState(false)
  const isLgUp = useIsLgUp()

  function openDetail(card, edit = false) {
    setStartInEdit(edit)
    setSelected(card)
  }

  const load = useCallback(async () => {
    await fetchCards(search.trim() ? { search: search.trim() } : {})
  }, [fetchCards, search])

  useEffect(() => {
    load()
  }, [load])

  async function handleDelete(card) {
    const ok = await confirm({
      title: 'Xóa QR',
      message: `Xóa thiệp ${card.code ? `“${card.code}”` : ''} ${card.label || card.recipientName || ''}? Link QR sẽ không còn dùng được.`,
      confirmLabel: 'Xóa',
      variant: 'danger',
    })
    if (!ok) return
    const result = await deleteCard(card.id)
    if (!result.success) {
      await alert({ title: 'Không thể xóa', message: result.message, variant: 'error' })
      return
    }
    if (selected?.id === card.id) setSelected(null)
  }

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        bordered
        title="Danh sách QR"
        subtitle="Quản lý và theo dõi các mã QR thiệp đính kèm hoa."
        actions={<Button as={Link} to="/admin/qr/new" icon="add">Tạo QR</Button>}
      />

      <div className="flex flex-1 flex-col gap-4 p-4 md:p-8">
        <div className="relative w-full max-w-md">
          <MaterialIcon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[1.15rem] text-outline" />
          <ImeInput
            type="search"
            value={search}
            aria-label="Tìm QR"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã thiệp, tên khách, SĐT, lời nhắn..."
            className="input-glass with-leading-icon !h-11 !py-0 !text-base sm:!text-sm"
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>
        ) : null}

        {isLoading ? (
          <Card padding="sm" aria-busy="true" className="space-y-2">
            {[0, 1, 2, 3, 4].map((key) => <Skeleton key={key} className="h-10 w-full" />)}
          </Card>
        ) : cards.length === 0 ? (
          <Card padding="none">
            <EmptyState
              icon="qr_code_2"
              title={search.trim() ? 'Không tìm thấy QR phù hợp' : 'Chưa có QR nào'}
              description={search.trim() ? 'Thử từ khóa khác.' : 'Tạo QR thiệp đầu tiên để gửi khách.'}
              action={search.trim() ? null : <Button as={Link} to="/admin/qr/new" icon="add">Tạo QR đầu tiên</Button>}
            />
          </Card>
        ) : isLgUp ? (
          <Table dense tableClassName="min-w-[1180px]">
            <thead>
              <tr>
                <Th>Mã thiệp</Th>
                <Th>Tên / gợi nhớ</Th>
                <Th>Chủ đề</Th>
                <Th>Người nhận</Th>
                <Th>Người gửi</Th>
                <Th>SĐT</Th>
                <Th>Nội dung</Th>
                <Th>Nguồn</Th>
                <Th>Ngày tạo</Th>
                <Th><span className="sr-only">Thao tác</span></Th>
              </tr>
            </thead>
            <tbody>
              {cards.map((card) => (
                <Tr
                  key={card.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDetail(card)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      openDetail(card)
                    }
                  }}
                  className="align-top"
                >
                  <Td className="whitespace-nowrap font-mono font-semibold text-primary">{card.code || '—'}</Td>
                  <Td className="max-w-[12rem] font-semibold text-on-surface"><p className="truncate">{displayLabel(card)}</p></Td>
                  <Td className="whitespace-nowrap"><TopicLabel topicId={card.topicId} /></Td>
                  <Td className="max-w-[9rem] truncate">{card.recipientName || '—'}</Td>
                  <Td className="max-w-[9rem] truncate text-on-surface-variant">{card.senderName || '—'}</Td>
                  <Td className="whitespace-nowrap tabular-nums text-on-surface-variant">{card.phone || '—'}</Td>
                  <Td className="max-w-[18rem] text-on-surface-variant"><p className="line-clamp-2">{messagePreview(card)}</p></Td>
                  <Td className="whitespace-nowrap">
                    <Badge tone={cardSource(card) === 'Web' ? 'brand' : 'neutral'}>{cardSource(card)}</Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-on-surface-variant">
                    <p className="tabular-nums">{formatCreatedAt(card.createdAt)}</p>
                    <p className="text-xs text-outline">{formatTimeAgo(card.createdAt)}</p>
                  </Td>
                  <Td className="whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                    <div className="flex items-center justify-end gap-0.5">
                      <IconButton icon="edit" label="Sửa" size="sm" onClick={() => openDetail(card, true)} />
                      <IconButton icon="delete" label="Xóa" size="sm" variant="danger" onClick={() => handleDelete(card)} />
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <ul className="space-y-2">
            {cards.map((card) => (
              <li key={card.id} className="rounded-xl border border-line bg-surface-container-lowest p-4">
                <button type="button" onClick={() => openDetail(card)} className="w-full text-left">
                  <p className="font-mono text-sm font-semibold text-primary">{card.code || 'Chưa có mã'}</p>
                  <p className="mt-1 font-semibold text-on-surface">{displayLabel(card)}</p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    <TopicLabel topicId={card.topicId} /> · {cardSource(card)}
                  </p>
                  <p className="mt-2 text-sm text-on-surface">
                    Nhận: {card.recipientName || '—'}
                    {card.senderName ? ` · Gửi: ${card.senderName}` : ''}
                  </p>
                  {card.phone ? <p className="mt-0.5 text-sm tabular-nums text-on-surface-variant">{card.phone}</p> : null}
                  <p className="mt-2 line-clamp-2 text-sm text-on-surface-variant">{messagePreview(card)}</p>
                  <p className="mt-2 text-xs text-outline">
                    {formatCreatedAt(card.createdAt)} · {formatTimeAgo(card.createdAt)}
                  </p>
                </button>
                <div className="mt-3 flex justify-end gap-1">
                  <IconButton icon="edit" label="Sửa" variant="secondary" onClick={() => openDetail(card, true)} />
                  <IconButton icon="delete" label="Xóa" variant="danger" onClick={() => handleDelete(card)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AnimatePresence>
        {selected ? (
          <QrDetailModal
            key={selected.id}
            card={selected}
            startInEdit={startInEdit}
            onClose={() => {
              setSelected(null)
              setStartInEdit(false)
            }}
            onDelete={handleDelete}
            onUpdated={(card) => {
              setSelected(card)
              setStartInEdit(false)
            }}
          />
        ) : null}
      </AnimatePresence>
    </div>
  )
}

export default QrListPage

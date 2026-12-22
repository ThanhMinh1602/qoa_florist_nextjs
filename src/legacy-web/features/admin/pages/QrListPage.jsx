import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, Button, Card, EmptyState, FilterChip, SideSheet, Skeleton, useToast } from '../../../components/ui'
import { bulkDeleteCardsApi } from '../../../api/cardsApi'
import { getTopicById } from '../../../constants/topics'
import { cardToFormValues, getCardQrForm } from '../../../constants/topicQrForms'
import { resolveCardTheme } from '../../../constants/occasions'

// Thiệp mới: topicId = dịp; thiệp cũ: topicId = id hiệu ứng cũ → gom về dịp.
const occasionIdOf = (card) => resolveCardTheme(card).occasion?.id ?? card?.topicId
const isGalaxyCard = (card) => resolveCardTheme(card).effectId === 'galaxy_love'
import { getMusicName } from '../../../constants/galaxyMusic'
import { useCards } from '../../../context/CardsContext'
import { useDialog } from '../../../context/DialogContext'
import { easings, springs } from '../../../lib/motion'
import { formatTimeAgo } from '../../../utils/formatTimeAgo'
import { buildGreetingUrl } from '../../../constants/app'
import CardQrPanel from '../components/CardQrPanel'
import { ImeSearch } from '../components/ImeField'
import TopicQrForm from '../components/TopicQrForm'
import { buildQrZip, cardDisplayName, saveBlob } from '../components/qrZip'

const FALLBACK_THUMB = 'linear-gradient(150deg, #4a3020, #9c8b7b 70%, #ebe4da)'

const cardSource = (card) => (String(card.label || '').includes('· web') ? 'Web' : 'Shop')
const displayLabel = (card) => cardDisplayName(card) || '(Chưa đặt tên)'

function formatCreatedAt(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)
}

function messagePreview(card) {
  if (isGalaxyCard(card)) {
    const keywords = (card.keywords || []).filter(Boolean).slice(0, 3).join(' · ')
    const firstMessage = (card.messages || []).filter(Boolean)[0] || card.message || ''
    return [keywords, firstMessage].filter(Boolean).join(' — ') || '—'
  }
  return card.message || '—'
}

function QrCardTile({ card, index, selected, selecting, onOpen, onToggle }) {
  const topic = getTopicById(card.topicId)
  return (
    <motion.li
      custom={index}
      variants={{
        hidden: { opacity: 0, y: 12 },
        show: (i) => ({ opacity: 1, y: 0, transition: { duration: 0.32, ease: easings.emphasized, delay: Math.min(i, 12) * 0.03 } }),
      }}
      className={`group/tile relative overflow-hidden rounded-panel border bg-surface-container-lowest shadow-e1 transition-[border-color,box-shadow,transform] duration-(--motion-base) motion-reduce:transition-none ${
        selected ? 'border-accent shadow-[0_0_0_2px_var(--color-accent-soft)]' : 'border-line hover:-translate-y-0.5 hover:shadow-e2 motion-reduce:hover:translate-y-0'
      }`}
    >
      <button type="button" onClick={() => onOpen(card)} className="block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-0">
        <span className="relative block aspect-[16/9]" style={{ background: topic?.thumb || FALLBACK_THUMB }}>
          <span className="absolute left-2.5 top-2.5 rounded-item bg-black/35 px-2 py-0.5 font-mono text-dense font-semibold tracking-wide text-white backdrop-blur-sm">{card.code || 'Chưa có mã'}</span>
          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-item bg-black/35 px-2 py-0.5 text-dense font-medium text-white backdrop-blur-sm">
            <MaterialIcon name={topic?.icon || 'style'} className="text-[1rem]" />
            {topic?.name || card.topicId}
          </span>
        </span>
        <span className="block p-3.5">
          <span className="block truncate font-semibold text-on-surface">{displayLabel(card)}</span>
          <span className="mt-0.5 block truncate text-dense text-warm-600">
            {card.recipientName ? `Nhận: ${card.recipientName}` : card.phone || '—'}
            {card.senderName ? ` · Gửi: ${card.senderName}` : ''}
          </span>
          <span className="mt-2 line-clamp-2 min-h-[2.5rem] text-body text-warm-700">{messagePreview(card)}</span>
          <span className="mt-3 flex items-center justify-between gap-2 text-dense text-warm-600">
            <span title={formatCreatedAt(card.createdAt)}>{formatTimeAgo(card.createdAt)}</span>
            <Badge tone={cardSource(card) === 'Web' ? 'brand' : 'neutral'}>{cardSource(card)}</Badge>
          </span>
        </span>
      </button>
      <label
        className={`absolute right-2 top-2 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/90 shadow-e1 backdrop-blur-sm transition-opacity duration-(--motion-fast) focus-within:opacity-100 hover:opacity-100 ${
          selecting || selected ? 'opacity-100' : 'opacity-0 [@media(hover:none)]:opacity-100 group-hover/tile:opacity-100'
        }`}
      >
        <input type="checkbox" checked={selected} onChange={() => onToggle(card.id)} aria-label={`Chọn QR ${displayLabel(card)}`} className="h-4 w-4 cursor-pointer accent-primary" />
      </label>
    </motion.li>
  )
}

function Field({ label, children, wide = false }) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-dense text-warm-600">{label}</dt>
      <dd className="mt-0.5 text-body text-on-surface">{children}</dd>
    </div>
  )
}

function QrDetailSheet({ card, open, onClose, onDelete, onUpdated }) {
  const { updateCard } = useCards()
  const toast = useToast()
  const topic = getTopicById(card?.topicId)
  const formConfig = getCardQrForm(card)
  const [editing, setEditing] = useState(false)
  const [formData, setFormData] = useState({})
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (!card) return
    setFormData(cardToFormValues(card))
    setEditing(false)
    setSaveError('')
  }, [card?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!card) return null
  const greetingUrl = buildGreetingUrl(card.id)

  function cancelEdit() {
    setEditing(false)
    setFormData(cardToFormValues(card))
    setSaveError('')
  }

  async function handleSave() {
    setIsSaving(true)
    setSaveError('')
    const result = await updateCard(card.id, { topicId: card.topicId, ...formData })
    setIsSaving(false)
    if (!result.success) {
      setSaveError(result.message)
      toast.error('Không lưu được QR', { description: result.message })
      return
    }
    setEditing(false)
    toast.success('Đã lưu thay đổi QR')
    onUpdated?.(result.card)
  }

  const footer = editing ? (
    <>
      <Button variant="secondary" onClick={cancelEdit} disabled={isSaving}>Hủy</Button>
      <Button onClick={handleSave} loading={isSaving}>{isSaving ? 'Đang lưu…' : 'Lưu thay đổi'}</Button>
    </>
  ) : (
    <>
      <Button variant="ghost" icon="delete" className="mr-auto text-danger hover:bg-danger-soft hover:text-danger" onClick={() => onDelete(card)}>Xóa QR</Button>
      {formConfig ? <Button icon="edit" onClick={() => { setFormData(cardToFormValues(card)); setEditing(true) }}>Sửa</Button> : null}
    </>
  )

  return (
    <SideSheet
      open={open}
      onClose={editing && !isSaving ? cancelEdit : onClose}
      dismissible={!isSaving}
      size="lg"
      title={displayLabel(card)}
      description={`${card.code ? `${card.code} · ` : ''}${topic?.name ?? card.topicId}`}
      footer={footer}
    >
      <div className="-mx-5 -mt-4 mb-4 h-16" style={{ background: topic?.thumb || FALLBACK_THUMB }} aria-hidden="true" />
      {editing && formConfig ? (
        <div className="space-y-4">
          <TopicQrForm fields={formConfig.fields} values={formData} onChange={(field, value) => { setSaveError(''); setFormData((previous) => ({ ...previous, [field]: value })) }} />
          {saveError ? <p className="rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">{saveError}</p> : null}
        </div>
      ) : (
        <div className="space-y-5">
          <dl className="grid gap-x-5 gap-y-3.5 sm:grid-cols-2">
            <Field label="Mã thiệp" wide><span className="font-mono font-semibold tracking-wide text-primary">{card.code || '—'}</span></Field>
            <Field label={isGalaxyCard(card) ? 'Tên khách hàng' : 'Tên gợi nhớ'} wide><span className="font-medium">{card.label || '—'}</span></Field>
            {isGalaxyCard(card) ? (
              <>
                <Field label="Keywords" wide>{(card.keywords || []).filter(Boolean).join(' · ') || '—'}</Field>
                <Field label="Lời nhắn" wide><span className="whitespace-pre-wrap leading-relaxed">{(card.messages || []).filter(Boolean).join('\n') || card.message || '—'}</span></Field>
                <Field label="Nhạc nền">{getMusicName(card.music) || '—'}</Field>
              </>
            ) : (
              <>
                <Field label="Người nhận"><span className="font-medium">{card.recipientName || '—'}</span></Field>
                {card.senderName ? <Field label="Người gửi">{card.senderName}</Field> : null}
                <Field label="Lời chúc" wide><span className="whitespace-pre-wrap leading-relaxed">{card.message || '—'}</span></Field>
              </>
            )}
            {card.phone ? <Field label="SĐT"><span className="font-num">{card.phone}</span></Field> : null}
            <Field label="Tạo lúc">{formatTimeAgo(card.createdAt)} <span className="text-warm-600">· {formatCreatedAt(card.createdAt)}</span></Field>
            <Field label="Link" wide><span className="break-all text-primary">{greetingUrl}</span></Field>
          </dl>
          <CardQrPanel card={card} embedded qrSize={240} />
        </div>
      )}
    </SideSheet>
  )
}

function QrListPage() {
  const { cards, isLoading, error, fetchCards, deleteCard } = useCards()
  const { confirm } = useDialog()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [topicFilter, setTopicFilter] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])
  const [openCard, setOpenCard] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [zip, setZip] = useState(null) // { done, total } khi đang nén
  const [deleting, setDeleting] = useState(false)
  const lastCard = useRef(null)
  if (openCard) lastCard.current = openCard

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const load = useCallback(() => fetchCards(debounced ? { search: debounced } : {}), [fetchCards, debounced])
  useEffect(() => {
    load()
  }, [load])

  // Bỏ chọn những thiệp không còn trong danh sách (xóa / đổi từ khóa)
  useEffect(() => {
    setSelectedIds((current) => {
      const ids = new Set(cards.map((card) => card.id))
      const next = current.filter((id) => ids.has(id))
      return next.length === current.length ? current : next
    })
  }, [cards])

  const topicCounts = useMemo(() => {
    const counts = new Map()
    cards.forEach((card) => { const id = occasionIdOf(card); counts.set(id, (counts.get(id) || 0) + 1) })
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [cards])
  const visible = useMemo(() => (topicFilter ? cards.filter((card) => occasionIdOf(card) === topicFilter) : cards), [cards, topicFilter])
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const selectedCards = useMemo(() => cards.filter((card) => selectedSet.has(card.id)), [cards, selectedSet])
  const allVisibleSelected = visible.length > 0 && visible.every((card) => selectedSet.has(card.id))

  function toggle(id) {
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }
  function toggleAllVisible() {
    const ids = visible.map((card) => card.id)
    setSelectedIds((current) => (allVisibleSelected ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]))
  }
  function open(card) {
    setOpenCard(card)
    setSheetOpen(true)
  }
  const closeSheet = () => setSheetOpen(false)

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
      toast.error('Không thể xóa QR', { description: result.message })
      return
    }
    if (openCard?.id === card.id) closeSheet()
    toast.success('Đã xóa QR', { description: displayLabel(card) })
  }

  async function handleBulkDelete() {
    const ids = selectedCards.map((card) => card.id)
    const ok = await confirm({
      title: `Xóa ${ids.length} QR`,
      message: `${ids.length} thiệp đã chọn sẽ bị xóa và link QR của chúng không còn dùng được. Không thể hoàn tác.`,
      confirmLabel: `Xóa ${ids.length} QR`,
      variant: 'danger',
    })
    if (!ok) return
    setDeleting(true)
    try {
      const result = await bulkDeleteCardsApi(ids)
      setSelectedIds([])
      if (openCard && ids.includes(openCard.id)) closeSheet()
      await load()
      toast.success(`Đã xóa ${result.data?.deletedCount ?? ids.length} QR`)
    } catch (err) {
      toast.error('Không xóa được QR đã chọn', { description: err.message })
    } finally {
      setDeleting(false)
    }
  }

  async function handleBulkDownload() {
    const picked = selectedCards
    setZip({ done: 0, total: picked.length })
    try {
      const blob = await buildQrZip(picked, (done, total) => setZip({ done, total }))
      const stamp = new Date().toISOString().slice(0, 10)
      saveBlob(blob, `qoa-qr-${stamp}-${picked.length}.zip`)
      toast.success(`Đã tải ${picked.length} mã QR`, { description: 'File ZIP gồm ảnh PNG, mỗi QR kèm tên khách.' })
    } catch (err) {
      toast.error('Không tải được QR', { description: err.message })
    } finally {
      setZip(null)
    }
  }

  const selecting = selectedIds.length > 0
  const showSkeleton = isLoading && cards.length === 0

  return (
    <div className="flex flex-1 flex-col gap-5 px-4 py-5 pb-6 lg:px-6 lg:pb-8">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-heading font-semibold text-on-surface">Danh sách QR</h1>
          <p className="mt-0.5 text-body text-warm-600">Quản lý và theo dõi các mã QR thiệp đính kèm hoa.</p>
        </div>
        <Button as={Link} to="/admin/qr/new" icon="add" size="sm">Tạo QR</Button>
      </header>

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <ImeSearch value={search} aria-label="Tìm QR" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm mã thiệp, tên khách, SĐT, lời nhắn…" className="w-full sm:w-80" />
          {visible.length ? (
            <Button variant="ghost" size="sm" icon={allVisibleSelected ? 'check_box' : 'check_box_outline_blank'} onClick={toggleAllVisible}>
              {allVisibleSelected ? 'Bỏ chọn tất cả' : `Chọn tất cả (${visible.length})`}
            </Button>
          ) : null}
        </div>
        {topicCounts.length > 1 ? (
          <div role="group" aria-label="Lọc theo chủ đề" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            <FilterChip selected={!topicFilter} onClick={() => setTopicFilter(null)} count={cards.length}>Tất cả chủ đề</FilterChip>
            {topicCounts.map(([topicId, count]) => (
              <FilterChip key={topicId} icon={getTopicById(topicId)?.icon} selected={topicFilter === topicId} onClick={() => setTopicFilter(topicFilter === topicId ? null : topicId)} count={count}>
                {getTopicById(topicId)?.name || topicId}
              </FilterChip>
            ))}
          </div>
        ) : null}
      </div>

      {error ? <p role="alert" className="rounded-field bg-danger-soft px-4 py-3 text-body text-danger">{error}</p> : null}

      {showSkeleton ? (
        <div aria-busy="true" className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {[0, 1, 2, 3, 4, 5].map((key) => <Skeleton key={key} className="aspect-[4/3] w-full rounded-panel" />)}
        </div>
      ) : visible.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon="qr_code_2"
            title={debounced || topicFilter ? 'Không tìm thấy QR phù hợp' : 'Chưa có QR nào'}
            description={debounced || topicFilter ? 'Thử từ khóa khác hoặc bỏ lọc chủ đề.' : 'Tạo QR thiệp đầu tiên để gửi khách.'}
            action={debounced || topicFilter ? <Button variant="secondary" onClick={() => { setSearch(''); setTopicFilter(null) }}>Bỏ lọc</Button> : <Button as={Link} to="/admin/qr/new" icon="add">Tạo QR đầu tiên</Button>}
          />
        </Card>
      ) : (
        <motion.ul
          key={`${debounced}-${topicFilter}`}
          initial="hidden"
          animate="show"
          className={`grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 ${isLoading ? 'opacity-60 transition-opacity' : ''}`}
        >
          {visible.map((card, index) => (
            <QrCardTile key={card.id} card={card} index={index} selected={selectedSet.has(card.id)} selecting={selecting} onOpen={open} onToggle={toggle} />
          ))}
        </motion.ul>
      )}

      <AnimatePresence>
        {selecting ? (
          <motion.div
            role="region"
            aria-label="Thao tác với QR đã chọn"
            className="sticky bottom-[calc(var(--admin-bottom-nav-offset,0px)+0.75rem)] z-30 mx-auto mt-auto flex w-full max-w-2xl flex-wrap items-center gap-2 rounded-panel bg-warm-900 px-3.5 py-2.5 text-warm-50 shadow-e3"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: springs.pop }}
            exit={{ opacity: 0, y: 16, transition: { duration: 0.14 } }}
          >
            <span className="mr-auto text-body font-medium">Đã chọn <span className="font-num">{selectedIds.length}</span> QR</span>
            <Button variant="ghost" size="sm" className="text-warm-200 hover:bg-white/10 hover:text-white" onClick={() => setSelectedIds([])} disabled={Boolean(zip) || deleting}>Bỏ chọn</Button>
            <Button variant="secondary" size="sm" icon="folder_zip" loading={Boolean(zip)} onClick={handleBulkDownload} disabled={deleting}>
              {zip ? `Đang nén ${zip.done}/${zip.total}` : 'Tải ZIP'}
            </Button>
            <Button variant="danger" size="sm" icon="delete" loading={deleting} onClick={handleBulkDelete} disabled={Boolean(zip)}>Xóa</Button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <QrDetailSheet
        card={openCard || lastCard.current}
        open={sheetOpen && Boolean(openCard)}
        onClose={closeSheet}
        onDelete={handleDelete}
        onUpdated={(card) => setOpenCard(card)}
      />
    </div>
  )
}

export default QrListPage

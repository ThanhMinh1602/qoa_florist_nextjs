import { useMemo, useState } from 'react'
import { LayoutGroup, motion } from 'framer-motion'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Button, FilterChip, Input, Modal } from '../../../../components/ui'
import { EMPTY_ORDER_FILTERS, serializeOrderFilters } from '../../../../utils/orderFilters'
import { springs } from '../../../../lib/motion'
import { BUILTIN_VIEWS } from './orderMeta'

/** Chữ ký so khớp view đang áp dụng (bỏ qua ô tìm kiếm q). */
export function viewSignature(filters = {}, qf = '') {
  const params = serializeOrderFilters({ ...EMPTY_ORDER_FILTERS, ...filters, q: '' })
  params.sort()
  return `${params.toString()}|${qf || ''}`
}

/** Chuỗi params đã lưu (a=1&b=2) → object filters cho serializeOrderFilters. */
export function filtersFromParams(text) {
  const params = new URLSearchParams(text || '')
  return {
    status: params.get('status') || '',
    shippingStatus: params.get('shippingStatus') || '',
    paymentStatus: params.get('paymentStatus') || '',
    duplicates: params.get('duplicates') === '1',
    dateField: params.get('dateField') || 'shipDate',
    from: params.get('from') || '',
    to: params.get('to') || '',
  }
}

/**
 * Hàng chip "view đã lưu": 6 view có sẵn + view tự lưu (localStorage). Bấm chip đang bật → bỏ lọc.
 * onApply({ filters, qf }) · onClear() · onSave(name) · onRemove(id)
 */
function SavedViews({ filters, qf, customViews, hasActiveFilter, onApply, onClear, onSave, onRemove }) {
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const currentSig = viewSignature(filters, qf)

  const builtin = useMemo(
    () => BUILTIN_VIEWS.map((view) => {
      const resolved = view.build(new Date())
      return { ...view, resolved, sig: viewSignature(resolved.filters, resolved.qf) }
    }),
    [],
  )
  const custom = customViews.map((view) => {
    const resolved = { filters: filtersFromParams(view.params), qf: view.qf || '' }
    return { ...view, resolved, sig: viewSignature(resolved.filters, resolved.qf) }
  })
  const matched = [...builtin, ...custom].some((view) => view.sig === currentSig)

  function toggle(view) {
    if (view.sig === currentSig) onClear()
    else onApply(view.resolved)
  }

  function submit(event) {
    event.preventDefault()
    const label = name.trim()
    if (!label) return
    onSave(label)
    setName('')
    setSaving(false)
  }

  return (
    <>
      <LayoutGroup id="saved-views">
        <div role="group" aria-label="Bộ lọc nhanh" className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
          {builtin.map((view) => (
            <FilterChip key={view.id} icon={view.icon} selected={view.sig === currentSig} onClick={() => toggle(view)}>{view.label}</FilterChip>
          ))}
          {custom.map((view) => (
            <motion.span key={view.id} layout transition={springs.layout} className="group/chip relative inline-flex shrink-0 items-center">
              <FilterChip icon="bookmark" selected={view.sig === currentSig} onClick={() => toggle(view)} className="pr-8">{view.label}</FilterChip>
              <button
                type="button"
                aria-label={`Xóa bộ lọc đã lưu ${view.label}`}
                onClick={() => onRemove(view.id)}
                className="absolute right-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-warm-500 hover:bg-warm-200 hover:text-on-surface"
              >
                <MaterialIcon name="close" className="text-[0.95rem]" />
              </button>
            </motion.span>
          ))}
          {hasActiveFilter && !matched ? (
            <motion.span layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={springs.pop} className="shrink-0">
              <FilterChip icon="bookmark_add" onClick={() => setSaving(true)}>Lưu bộ lọc này</FilterChip>
            </motion.span>
          ) : null}
        </div>
      </LayoutGroup>

      <Modal
        open={saving}
        onClose={() => setSaving(false)}
        size="sm"
        title="Lưu bộ lọc hiện tại"
        description="Bộ lọc được lưu trên trình duyệt này để dùng lại bằng một chạm."
        footer={
          <>
            <Button variant="secondary" onClick={() => setSaving(false)}>Hủy</Button>
            <Button disabled={!name.trim()} onClick={submit}>Lưu</Button>
          </>
        }
      >
        <form onSubmit={submit}>
          <Input label="Tên bộ lọc" value={name} onChange={(event) => setName(event.target.value)} placeholder="vd: Đơn VTP chưa thu" autoFocus maxLength={40} />
        </form>
      </Modal>
    </>
  )
}

export default SavedViews

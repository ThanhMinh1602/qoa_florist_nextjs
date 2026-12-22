import { useEffect, useMemo, useState } from 'react'
import { createCashEntryApi, updateCashEntryApi } from '../../../../api/cashbookApi'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import ViDatePicker from '../../../../components/common/ViDatePicker'
import { Button, FilterChip, Segmented, SideSheet, useToast } from '../../../../components/ui'
import { toDateInputValue } from '../../../../utils/money'
import MoneyInput from '../MoneyInput'
import ImeField, { IME_CONTROL } from '../ImeField'

const TYPE_OPTIONS = [
  { value: 'expense', label: 'Khoản chi', icon: 'south_east' },
  { value: 'income', label: 'Khoản thu', icon: 'north_east' },
]

const blank = (type) => ({ type, date: toDateInputValue(new Date()), amount: '', content: '', note: '', counterparty: '', category: '', isDebt: false })

const fromEntry = (entry) => ({
  type: entry.type,
  date: toDateInputValue(new Date(entry.date)),
  amount: String(entry.amount),
  content: entry.content || '',
  note: entry.note || '',
  counterparty: entry.counterparty || '',
  category: entry.category || '',
  isDebt: Boolean(entry.isDebt),
})

/** Thêm / sửa bút toán trong SideSheet. `entry` null = thêm mới. */
function CashEntrySheet({ open, onClose, entry, initialType = 'expense', categories = [], onSaved, onDelete }) {
  const toast = useToast()
  const [form, setForm] = useState(() => blank(initialType))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const editing = Boolean(entry)

  // Nạp lại form mỗi lần mở (theo id, không theo object để SWR revalidate không xoá dữ liệu đang gõ)
  useEffect(() => {
    if (!open) return
    setForm(entry ? fromEntry(entry) : blank(initialType))
    setError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entry?.id, initialType])

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }))
  const suggestions = useMemo(() => (form.category && !categories.includes(form.category) ? [...categories, form.category] : categories), [categories, form.category])
  const isExpense = form.type === 'expense'

  async function submit(event) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!form.date || !Number.isFinite(amount) || amount <= 0 || !form.content.trim()) {
      setError('Nhập ngày, nội dung và số tiền lớn hơn 0.')
      return
    }
    if (isExpense && form.isDebt && !form.counterparty.trim()) {
      setError('Khoản cần đối soát phải có người mua hoặc đối tượng.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...form,
        amount,
        content: form.content.trim(),
        note: form.note.trim(),
        counterparty: form.counterparty.trim(),
        category: form.category.trim(),
        isDebt: isExpense && form.isDebt,
      }
      if (editing) await updateCashEntryApi(entry.id, payload)
      else await createCashEntryApi(payload)
      toast.success(editing ? 'Đã lưu bút toán' : isExpense ? 'Đã ghi khoản chi' : 'Đã ghi khoản thu')
      await onSaved?.()
      onClose()
    } catch (err) {
      const message = err.message || 'Không thể lưu bút toán.'
      setError(message)
      toast.error('Không lưu được bút toán', { description: message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <SideSheet
      open={open}
      onClose={saving ? undefined : onClose}
      dismissible={!saving}
      title={editing ? 'Sửa bút toán' : 'Thêm bút toán'}
      description="Điền theo các cột trong sổ quỹ."
      footer={
        <>
          {editing ? (
            <Button variant="ghost" icon="delete" className="mr-auto text-danger hover:bg-danger-soft hover:text-danger" disabled={saving} onClick={() => onDelete?.(entry)}>
              Xóa
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose} disabled={saving}>Hủy</Button>
          <Button type="submit" form="cashbook-entry-form" loading={saving}>{saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Thêm vào sổ'}</Button>
        </>
      }
    >
      <form id="cashbook-entry-form" onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Loại bút toán</span>
          <Segmented block label="Loại bút toán" options={TYPE_OPTIONS} value={form.type} onChange={(type) => set({ type, isDebt: type === 'expense' && form.isDebt })} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Thời gian *</span>
            <ViDatePicker required label="Thời gian" value={form.date} onChange={(date) => set({ date })} className={`${IME_CONTROL} h-10 px-3`} />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Số tiền *</span>
            <MoneyInput required value={form.amount} onChange={(value) => set({ amount: value })} placeholder="0" className={`${IME_CONTROL} h-10 px-3 text-right`} />
          </label>
        </div>

        <ImeField required label="Nội dung" value={form.content} onChange={(event) => set({ content: event.target.value })} placeholder="Ví dụ: Mua hoa, nhận cọc đơn…" />

        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Danh mục</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Gợi ý danh mục">
            {suggestions.map((name) => (
              <FilterChip key={name} selected={form.category === name} onClick={() => set({ category: form.category === name ? '' : name })}>{name}</FilterChip>
            ))}
          </div>
          <ImeField className="mt-2" aria-label="Danh mục khác" maxLength={60} value={form.category} onChange={(event) => set({ category: event.target.value })} placeholder="Hoặc gõ danh mục mới" />
        </div>

        <ImeField
          label={isExpense ? 'Người mua / đối tượng' : 'Người giao / nguồn tiền'}
          value={form.counterparty}
          onChange={(event) => set({ counterparty: event.target.value })}
          placeholder={isExpense ? 'Ví dụ: Minh, Ny, Hiếu' : 'Ví dụ: Khách hàng, Ny nhận cọc'}
        />
        <ImeField label="Ghi chú thêm" multiline rows={2} value={form.note} onChange={(event) => set({ note: event.target.value })} placeholder="Chi tiết để đối chiếu về sau" />

        {isExpense ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-field border border-warning-line bg-warning-soft p-3">
            <input type="checkbox" checked={form.isDebt} onChange={(event) => set({ isDebt: event.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--color-warning)]" />
            <span className="text-body text-on-surface">
              <strong className="font-medium">Cần đối soát với người mua</strong>
              <span className="mt-0.5 block text-dense text-warm-600">Khoản này nằm trong phần tổng hợp chi cần đối soát.</span>
            </span>
          </label>
        ) : null}

        {error ? (
          <p role="alert" className="flex items-start gap-2 rounded-field bg-danger-soft px-3 py-2.5 text-body text-danger">
            <MaterialIcon name="error" className="mt-0.5 shrink-0 text-[1.1rem]" />
            {error}
          </p>
        ) : null}
      </form>
    </SideSheet>
  )
}

export default CashEntrySheet

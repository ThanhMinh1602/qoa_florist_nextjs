import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { useSWRConfig } from 'swr'
import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { useDialog } from '../../../context/DialogContext'
import { swrKeys } from '../../../hooks/swr/keys'
import { formatMoney } from '../../../utils/money'
import { createAccessoryApi, deleteAccessoryApi, fetchAccessoriesApi, updateAccessoryApi } from '../../../api/accessoriesApi'
import { findDuplicateName } from '../../../../lib/name-key'
import MoneyInput from '../components/MoneyInput'

const emptyForm = { name: '', price: '', active: true }
const fieldClass = 'w-full rounded-xl border border-outline-variant/35 bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary/20'

function AccessoriesPage() {
  const { alert, confirm } = useDialog()
  const { mutate } = useSWRConfig()
  const { data, error, isLoading } = useSWR(swrKeys.accessories(), () => fetchAccessoriesApi())
  const accessories = data?.data || []
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const duplicateAccessory = findDuplicateName(accessories, form.name, editingId)
  const shown = useMemo(() => accessories.filter((item) => item.name.toLocaleLowerCase('vi-VN').includes(search.trim().toLocaleLowerCase('vi-VN'))), [accessories, search])

  async function refresh() {
    await Promise.all([mutate(swrKeys.accessories()), mutate(swrKeys.accessories(true))])
  }

  async function save(event) {
    event.preventDefault()
    const name = form.name.trim()
    if (!name || form.price === '') {
      await alert({ title: 'Thiếu thông tin', message: 'Nhập tên và giá phụ kiện.', variant: 'error' })
      return
    }
    if (duplicateAccessory) {
      await alert({ title: 'Trùng phụ kiện', message: `Phụ kiện “${duplicateAccessory.name}” đã tồn tại.`, variant: 'error' })
      return
    }
    setBusy(true)
    try {
      const payload = { name, price: Number(form.price), active: form.active }
      if (editingId) await updateAccessoryApi(editingId, payload)
      else await createAccessoryApi(payload)
      setForm(emptyForm)
      setEditingId(null)
      await refresh()
    } catch (err) {
      await alert({ title: 'Không thể lưu phụ kiện', message: err.message, variant: 'error' })
    } finally { setBusy(false) }
  }

  async function toggle(item) {
    setBusy(true)
    try {
      await updateAccessoryApi(item.id, { active: !item.active })
      await refresh()
    } catch (err) {
      await alert({ title: 'Không thể đổi trạng thái', message: err.message, variant: 'error' })
    } finally { setBusy(false) }
  }

  async function remove(item) {
    const ok = await confirm({ title: 'Xóa phụ kiện', message: `Xóa “${item.name}”? Các đơn đã tạo vẫn giữ tên và giá phụ kiện đã lưu.`, confirmLabel: 'Xóa', variant: 'danger' })
    if (!ok) return
    setBusy(true)
    try {
      await deleteAccessoryApi(item.id)
      if (editingId === item.id) { setEditingId(null); setForm(emptyForm) }
      await refresh()
    } catch (err) {
      await alert({ title: 'Không thể xóa phụ kiện', message: err.message, variant: 'error' })
    } finally { setBusy(false) }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 lg:px-10 lg:py-7">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MaterialIcon name="featured_seasonal_and_gifts" className="text-2xl" /></span>
        <div>
          <h1 className="font-display text-2xl text-primary">Phụ kiện</h1>
          <p className="text-sm text-on-surface-variant">Tạo phụ kiện để chọn nhanh trong mục Yêu cầu thêm khi tạo đơn.</p>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
        <form onSubmit={save} className="rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
          <h2 className="mb-4 font-semibold text-on-surface">{editingId ? 'Sửa phụ kiện' : 'Thêm phụ kiện'}</h2>
          <label className="mb-3 block text-sm text-on-surface-variant">Tên phụ kiện
            <ImeInput value={form.name} onDraftChange={(event) => setForm((old) => ({ ...old, name: event.target.value }))} placeholder="Ví dụ: Thiệp viết tay" maxLength={120} aria-invalid={Boolean(duplicateAccessory)} className={`mt-1 ${fieldClass}`} />
            {duplicateAccessory && <span role="alert" className="mt-1 block text-xs text-red-600">Phụ kiện “{duplicateAccessory.name}” đã tồn tại.</span>}
          </label>
          <label className="mb-3 block text-sm text-on-surface-variant">Giá bán
            <MoneyInput value={form.price} onChange={(price) => setForm((old) => ({ ...old, price }))} placeholder="0" aria-label="Giá phụ kiện" className={`mt-1 ${fieldClass}`} />
          </label>
          <label className="mb-4 flex items-center gap-2 text-sm text-on-surface"><input type="checkbox" checked={form.active} onChange={(event) => setForm((old) => ({ ...old, active: event.target.checked }))} /> Hiển thị khi tạo đơn</label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy || Boolean(duplicateAccessory)} className="btn-primary flex-1 disabled:opacity-60">{editingId ? 'Lưu thay đổi' : 'Thêm phụ kiện'}</button>
            {editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm) }} className="rounded-xl border border-outline-variant/35 px-4 text-sm">Hủy</button>}
          </div>
        </form>
        <section className="min-w-0 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-on-surface">Danh sách phụ kiện <span className="text-sm font-normal text-on-surface-variant">({accessories.length})</span></h2>
            <ImeInput type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm phụ kiện..." aria-label="Tìm phụ kiện" className={`${fieldClass} max-w-64`} />
          </div>
          {error && <p role="alert" className="mb-3 text-sm text-red-600">{error.message}</p>}
          {isLoading ? <p className="py-8 text-center text-sm text-on-surface-variant">Đang tải phụ kiện...</p> : shown.length === 0 ? <p className="py-8 text-center text-sm text-on-surface-variant">{search ? 'Không tìm thấy phụ kiện.' : 'Chưa có phụ kiện. Hãy thêm phụ kiện đầu tiên.'}</p> : (
            <div className="space-y-2">
              {shown.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-outline-variant/20 bg-surface-container-low/50 p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><MaterialIcon name="redeem" className="text-xl" /></span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-on-surface">{item.name}</p><p className="text-xs text-on-surface-variant">{item.active ? 'Đang hiển thị' : 'Đang ẩn'}</p></div>
                <strong className="mr-1 whitespace-nowrap text-sm text-primary">{formatMoney(item.price)}</strong>
                <button type="button" disabled={busy} onClick={() => toggle(item)} title={item.active ? 'Ẩn phụ kiện' : 'Hiện phụ kiện'} aria-label={item.active ? `Ẩn ${item.name}` : `Hiện ${item.name}`} className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high"><MaterialIcon name={item.active ? 'visibility' : 'visibility_off'} className="text-lg" /></button>
                <button type="button" disabled={busy} onClick={() => { setEditingId(item.id); setForm({ name: item.name, price: item.price, active: item.active }) }} title="Sửa" aria-label={`Sửa ${item.name}`} className="rounded-lg p-1.5 text-primary hover:bg-surface-container-high"><MaterialIcon name="edit" className="text-lg" /></button>
                <button type="button" disabled={busy} onClick={() => remove(item)} title="Xóa" aria-label={`Xóa ${item.name}`} className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"><MaterialIcon name="delete" className="text-lg" /></button>
              </div>)}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default AccessoriesPage

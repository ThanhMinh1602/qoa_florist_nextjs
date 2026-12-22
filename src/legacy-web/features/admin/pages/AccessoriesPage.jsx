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
import { Button, Card, EmptyState, IconButton, Skeleton } from '../../../components/ui'
import AdminPageHeader from '../components/AdminPageHeader'
import MoneyInput from '../components/MoneyInput'

const emptyForm = { name: '', price: '', active: true }
const fieldClass = 'h-11 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none transition hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12'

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
    <div className="mx-auto w-full max-w-6xl pb-6">
      <AdminPageHeader
        title="Phụ kiện"
        subtitle="Tạo phụ kiện để chọn nhanh trong mục Yêu cầu thêm khi tạo đơn."
      />
      <div className="grid items-start gap-4 px-4 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)] lg:px-8">
        <Card as="form" onSubmit={save} className="space-y-4">
          <h2 className="text-[15px] font-semibold text-on-surface">{editingId ? 'Sửa phụ kiện' : 'Thêm phụ kiện'}</h2>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Tên phụ kiện</span>
            <ImeInput value={form.name} onDraftChange={(event) => setForm((old) => ({ ...old, name: event.target.value }))} placeholder="Ví dụ: Thiệp viết tay" maxLength={120} aria-invalid={Boolean(duplicateAccessory)} className={fieldClass} />
            {duplicateAccessory && <span role="alert" className="mt-1 block text-[13px] text-danger">Phụ kiện “{duplicateAccessory.name}” đã tồn tại.</span>}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Giá bán</span>
            <MoneyInput value={form.price} onChange={(price) => setForm((old) => ({ ...old, price }))} placeholder="0" aria-label="Giá phụ kiện" className={`${fieldClass} text-right tabular-nums`} />
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm text-on-surface"><input type="checkbox" className="h-5 w-5 accent-primary" checked={form.active} onChange={(event) => setForm((old) => ({ ...old, active: event.target.checked }))} /> Hiển thị khi tạo đơn</label>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || Boolean(duplicateAccessory)} className="flex-1">{editingId ? 'Lưu thay đổi' : 'Thêm phụ kiện'}</Button>
            {editingId && <Button variant="secondary" onClick={() => { setEditingId(null); setForm(emptyForm) }}>Hủy</Button>}
          </div>
        </Card>
        <Card className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-on-surface">Danh sách phụ kiện <span className="text-sm font-normal text-on-surface-variant">({accessories.length})</span></h2>
            <ImeInput type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm phụ kiện..." aria-label="Tìm phụ kiện" className={`${fieldClass} max-w-64`} />
          </div>
          {error && <p role="alert" className="mb-3 text-sm text-danger">{error.message}</p>}
          {isLoading ? (
            <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
          ) : shown.length === 0 ? (
            <EmptyState icon="redeem" title={search ? 'Không tìm thấy phụ kiện.' : 'Chưa có phụ kiện. Hãy thêm phụ kiện đầu tiên.'} />
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((item) => (
                <li key={item.id} className={`flex flex-wrap items-center gap-2 py-2.5 ${item.active ? '' : 'opacity-60'}`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-fixed text-primary"><MaterialIcon name="redeem" className="text-xl" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-on-surface">{item.name}</p>
                    <p className="text-xs text-on-surface-variant">{item.active ? 'Đang hiển thị' : 'Đang ẩn'}</p>
                  </div>
                  <strong className="mr-1 whitespace-nowrap text-sm tabular-nums text-primary">{formatMoney(item.price)}</strong>
                  <IconButton icon={item.active ? 'visibility' : 'visibility_off'} label={item.active ? `Ẩn ${item.name}` : `Hiện ${item.name}`} title={item.active ? 'Ẩn phụ kiện' : 'Hiện phụ kiện'} disabled={busy} onClick={() => toggle(item)} />
                  <IconButton icon="edit" label={`Sửa ${item.name}`} title="Sửa" disabled={busy} onClick={() => { setEditingId(item.id); setForm({ name: item.name, price: item.price, active: item.active }) }} />
                  <IconButton icon="delete" label={`Xóa ${item.name}`} title="Xóa" disabled={busy} onClick={() => remove(item)} className="text-danger hover:bg-danger-soft hover:text-danger" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

export default AccessoriesPage

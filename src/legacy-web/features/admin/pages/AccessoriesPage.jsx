import { useMemo, useRef, useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { swrKeys } from '../../../hooks/swr/keys'
import { createAccessoryApi, deleteAccessoryApi, fetchAccessoriesApi, updateAccessoryApi } from '../../../api/accessoriesApi'
import { findDuplicateName } from '../../../../lib/name-key'
import {
  Badge,
  Button,
  DataTable,
  DropdownMenu,
  FilterChip,
  IconButton,
  Input,
  MoneyText,
  SideSheet,
  normalizeVi,
  useSideSheet,
  useToast,
} from '../../../components/ui'
import AdminPageHeader from '../components/AdminPageHeader'
import CatalogConfirmModal from '../components/CatalogConfirmModal'
import MoneyInput from '../components/MoneyInput'

const FORM_ID = 'accessory-form'
const fieldClass =
  'h-11 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none transition hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12 aria-[invalid=true]:border-danger'

function AccessoriesPage() {
  const toast = useToast()
  const { mutate } = useSWRConfig()
  const sheet = useSideSheet({ param: 'accessory' })
  const { data, error, isLoading } = useSWR(swrKeys.accessories(), () => fetchAccessoriesApi())
  const accessories = useMemo(() => data?.data || [], [data])

  const [search, setSearch] = useState('')
  const [hiddenOnly, setHiddenOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ name: '', price: '', cost: '', active: true })
  const [loadedFor, setLoadedFor] = useState(null)
  const [confirmState, setConfirmState] = useState(null)
  const lastTitle = useRef('Thêm phụ kiện')

  const editingId = sheet.value && sheet.value !== 'new' ? sheet.value : null
  const editing = editingId ? accessories.find((item) => item.id === editingId) || null : null
  const duplicate = findDuplicateName(accessories, form.name, editingId)

  // Nạp form một lần mỗi khi mở sheet (không ghi đè khi danh sách tải lại nền).
  if (sheet.value && loadedFor !== sheet.value && (sheet.value === 'new' || editing)) {
    setLoadedFor(sheet.value)
    setForm(editing ? { name: editing.name, price: editing.price, cost: editing.cost || '', active: editing.active !== false } : { name: '', price: '', cost: '', active: true })
  }
  if (!sheet.value && loadedFor !== null) setLoadedFor(null)
  if (sheet.value) lastTitle.current = editingId ? 'Sửa phụ kiện' : 'Thêm phụ kiện'

  const rows = useMemo(() => {
    const q = normalizeVi(search.trim())
    return accessories.filter((item) => (!hiddenOnly || !item.active) && (!q || normalizeVi(item.name).includes(q)))
  }, [accessories, search, hiddenOnly])

  async function refresh() {
    await Promise.all([mutate(swrKeys.accessories()), mutate(swrKeys.accessories(true))])
  }

  async function save(event) {
    event.preventDefault()
    const name = form.name.trim()
    if (!name || form.price === '') return toast.error('Thiếu thông tin', { description: 'Nhập tên và giá phụ kiện.' })
    if (duplicate) return toast.error('Trùng phụ kiện', { description: `Phụ kiện “${duplicate.name}” đã tồn tại.` })
    setBusy(true)
    try {
      const payload = { name, price: Number(form.price), cost: Number(form.cost) || 0, active: form.active }
      if (editingId) await updateAccessoryApi(editingId, payload)
      else await createAccessoryApi(payload)
      await refresh()
      sheet.close()
      toast.success(editingId ? 'Đã lưu phụ kiện' : 'Đã thêm phụ kiện', { description: `“${name}”` })
    } catch (err) {
      toast.error('Không thể lưu phụ kiện', { description: err.message })
    } finally {
      setBusy(false)
    }
  }

  async function toggle(item) {
    if (busy) return
    setBusy(true)
    try {
      await updateAccessoryApi(item.id, { active: !item.active })
      await refresh()
      toast.success(item.active ? `Đã ẩn “${item.name}”` : `Đã hiện “${item.name}”`)
    } catch (err) {
      toast.error('Không thể đổi trạng thái', { description: err.message })
    } finally {
      setBusy(false)
    }
  }

  function askRemove(item) {
    setConfirmState({
      title: 'Xoá phụ kiện?',
      message: `“${item.name}” sẽ bị xoá. Các đơn đã tạo vẫn giữ tên và giá phụ kiện đã lưu.`,
      confirmLabel: 'Xoá',
      onConfirm: async () => {
        setBusy(true)
        try {
          await deleteAccessoryApi(item.id)
          await refresh()
          setConfirmState(null)
          if (editingId === item.id) sheet.close()
          toast.success(`Đã xoá “${item.name}”`)
        } catch (err) {
          toast.error('Không thể xoá phụ kiện', { description: err.message })
        } finally {
          setBusy(false)
        }
      },
    })
  }

  const columns = [
    {
      key: 'name',
      header: 'Phụ kiện',
      minWidth: 220,
      sortable: true,
      hideable: false,
      render: (item) => (
        <div className="flex min-w-0 items-center gap-2.5 py-1">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-fixed text-primary">
            <MaterialIcon name="redeem" className="text-[1.15rem]" />
          </span>
          <span className="truncate font-medium text-on-surface">{item.name}</span>
        </div>
      ),
    },
    { key: 'price', header: 'Giá bán', numeric: true, sortable: true, minWidth: 120, render: (item) => <MoneyText value={item.price} className="font-medium" /> },
    {
      key: 'active',
      header: 'Hiển thị khi tạo đơn',
      minWidth: 160,
      sortable: true,
      sortValue: (item) => (item.active ? 1 : 0),
      render: (item) => (item.active ? <Badge tone="success" dot>Đang hiện</Badge> : <Badge>Đã ẩn</Badge>),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      menuLabel: 'Thao tác',
      hideable: false,
      align: 'right',
      width: 88,
      render: (item) => (
        <div className="flex items-center justify-end gap-1">
          <IconButton icon="edit" label={`Sửa ${item.name}`} size="sm" disabled={busy} onClick={() => sheet.open(item.id)} />
          <DropdownMenu
            label={`Thao tác ${item.name}`}
            align="end"
            items={[
              { label: item.active ? 'Ẩn phụ kiện' : 'Hiện phụ kiện', icon: item.active ? 'visibility_off' : 'visibility', onSelect: () => toggle(item) },
              { type: 'separator' },
              { label: 'Xoá phụ kiện', icon: 'delete', danger: true, onSelect: () => askRemove(item) },
            ]}
            trigger={(props) => <IconButton icon="more_vert" label="Thêm thao tác" size="sm" disabled={busy} {...props} />}
          />
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        title="Phụ kiện"
        subtitle="Tạo phụ kiện để chọn nhanh trong mục Yêu cầu thêm khi tạo đơn."
        actions={<Button icon="add" onClick={() => sheet.open('new')}>Thêm phụ kiện</Button>}
      />

      <div className="flex flex-1 flex-col gap-3 px-4 pb-8 lg:px-8">
        {error ? <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error.message}</p> : null}
        <DataTable
          id="accessories"
          label="Danh sách phụ kiện"
          columns={columns}
          rows={rows}
          loading={isLoading}
          defaultSort={{ key: 'name', dir: 'asc' }}
          onRowOpen={(item) => sheet.open(item.id)}
          rowClassName={(item) => (item.active ? '' : 'opacity-60')}
          toolbar={
            <>
              <Input icon="search" type="search" aria-label="Tìm phụ kiện" placeholder="Tìm phụ kiện…" value={search} onChange={(event) => setSearch(event.target.value)} className="w-full sm:w-64" />
              <FilterChip selected={hiddenOnly} onClick={() => setHiddenOnly((v) => !v)}>Đang ẩn</FilterChip>
              <span className="text-body text-warm-600">{rows.length}/{accessories.length}</span>
            </>
          }
          empty={{
            icon: 'redeem',
            title: search || hiddenOnly ? 'Không tìm thấy phụ kiện' : 'Chưa có phụ kiện',
            description: search || hiddenOnly ? 'Đổi từ khoá hoặc bỏ bộ lọc.' : 'Thêm phụ kiện đầu tiên để chọn nhanh khi tạo đơn.',
            action: search || hiddenOnly ? undefined : <Button icon="add" onClick={() => sheet.open('new')}>Thêm phụ kiện</Button>,
          }}
        />
      </div>

      <SideSheet
        {...sheet.props}
        size="sm"
        title={lastTitle.current}
        description={editing ? editing.name : undefined}
        actions={editing ? <IconButton icon="delete" label={`Xoá ${editing.name}`} size="sm" variant="danger" disabled={busy} onClick={() => askRemove(editing)} /> : null}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={sheet.close}>Hủy</Button>
            <Button type="submit" form={FORM_ID} loading={busy} disabled={Boolean(duplicate)}>{editingId ? 'Lưu thay đổi' : 'Thêm phụ kiện'}</Button>
          </>
        }
      >
        <form id={FORM_ID} onSubmit={save} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Tên phụ kiện</span>
            <ImeInput
              autoFocus
              value={form.name}
              onDraftChange={(event) => setForm((old) => ({ ...old, name: event.target.value }))}
              placeholder="Ví dụ: Thiệp viết tay"
              maxLength={120}
              aria-invalid={Boolean(duplicate)}
              className={fieldClass}
            />
            {duplicate ? <span role="alert" className="mt-1 block text-[13px] text-danger">Phụ kiện “{duplicate.name}” đã tồn tại.</span> : null}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Giá bán</span>
            <MoneyInput value={form.price} onChange={(price) => setForm((old) => ({ ...old, price }))} placeholder="0" aria-label="Giá phụ kiện" className={`${fieldClass} text-right tabular-nums`} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Giá vốn</span>
            <MoneyInput value={form.cost} onChange={(cost) => setForm((old) => ({ ...old, cost }))} placeholder="0" aria-label="Giá vốn phụ kiện" className={`${fieldClass} text-right tabular-nums`} />
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm text-on-surface">
            <input type="checkbox" className="h-5 w-5 accent-primary" checked={form.active} onChange={(event) => setForm((old) => ({ ...old, active: event.target.checked }))} />
            Hiển thị khi tạo đơn
          </label>
        </form>
      </SideSheet>

      <CatalogConfirmModal state={confirmState} busy={busy} onClose={() => !busy && setConfirmState(null)} />
    </div>
  )
}

export default AccessoriesPage

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { useSWRConfig } from 'swr'
import MaterialIcon from '../../../components/common/MaterialIcon'
import {
  bulkDeleteCategoriesApi,
  createCategoryApi,
  deleteCategoryApi,
  reorderCategoriesApi,
  updateCategoryApi,
} from '../../../api/categoriesApi'
import { useAdminCategories, useProducts } from '../../../hooks/swr'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { swrKeys } from '../../../hooks/swr/keys'
import { findDuplicateName } from '../../../../lib/name-key'
import { Button, EmptyState, IconButton, Input, normalizeVi, useToast } from '../../../components/ui'
import AdminMobileOverlayShell from '../components/AdminMobileOverlayShell'
import AdminPageHeader from '../components/AdminPageHeader'
import CatalogConfirmModal from '../components/CatalogConfirmModal'
import CategoryFormDialog, { EMPTY_CATEGORY_FORM } from '../components/CategoryFormDialog'
import CategoriesListMobile, { CategoriesListMobileSkeleton } from '../mobile/CategoriesListMobile'

const sameOrder = (a, b) => a.length === b.length && a.every((item, i) => item.id === b[i].id)

function CategoriesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const isLgUp = useIsLgUp()
  const { mutate: globalMutate } = useSWRConfig()
  const { categories, isLoading, error, mutate: mutateCategories } = useAdminCategories()
  const { products } = useProducts()

  // Thứ tự đang hiển thị (cập nhật lạc quan khi kéo); đồng bộ lại từ server khi không đang lưu.
  const [order, setOrder] = useState([])
  const savedRef = useRef([])
  const orderRef = useRef([])
  const savingRef = useRef(false)
  orderRef.current = order

  useEffect(() => {
    // useAdminCategories trả mảng mới mỗi lần render khi chưa có data — bỏ qua để khỏi lặp.
    if (savingRef.current || (categories.length === 0 && orderRef.current.length === 0)) return
    setOrder(categories)
    savedRef.current = categories
  }, [categories])

  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [busy, setBusy] = useState(false)
  const [confirmState, setConfirmState] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_CATEGORY_FORM)
  const [formError, setFormError] = useState('')
  const duplicateCategory = findDuplicateName(categories, form.name, editingId)

  const counts = useMemo(() => {
    const map = {}
    for (const product of products) for (const id of product.categoryIds || []) map[id] = (map[id] || 0) + 1
    return map
  }, [products])

  const q = normalizeVi(search.trim())
  const shown = useMemo(() => (q ? order.filter((item) => normalizeVi(`${item.name} ${item.slug || ''}`).includes(q)) : order), [order, q])
  const dragDisabled = Boolean(q)

  const reload = useCallback(async () => {
    await Promise.all([mutateCategories(), globalMutate(swrKeys.publicCategories), globalMutate(swrKeys.products('all'))])
  }, [mutateCategories, globalMutate])

  /** Lưu thứ tự hiện tại; lỗi thì trả về thứ tự đã lưu. */
  const commitOrder = useCallback(async () => {
    const next = orderRef.current
    if (!next.length || sameOrder(next, savedRef.current)) return
    const previous = savedRef.current
    savingRef.current = true
    try {
      await reorderCategoriesApi(next.map((item) => item.id))
      savedRef.current = next
      // Ghi thẳng thứ tự mới vào cache SWR, không cần tải lại.
      await mutateCategories(next.map((item, index) => ({ ...item, sortOrder: index })), { revalidate: false })
      globalMutate(swrKeys.publicCategories)
      toast.success('Đã lưu thứ tự danh mục')
    } catch (err) {
      setOrder(previous)
      toast.error('Không lưu được thứ tự', { description: err.message || 'Đã khôi phục thứ tự cũ.' })
    } finally {
      savingRef.current = false
    }
  }, [mutateCategories, globalMutate, toast])

  const moveBy = useCallback(
    (id, delta) => {
      const list = [...orderRef.current]
      const from = list.findIndex((item) => item.id === id)
      const to = from + delta
      if (from < 0 || to < 0 || to >= list.length) return
      ;[list[from], list[to]] = [list[to], list[from]]
      orderRef.current = list
      setOrder(list)
      void commitOrder()
    },
    [commitOrder],
  )

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_CATEGORY_FORM)
    setFormError('')
  }

  function openCreate() {
    if (busy) return
    if (!isLgUp) return navigate('/admin/categories/new')
    setEditingId(null)
    setForm(EMPTY_CATEGORY_FORM)
    setFormError('')
    setShowForm(true)
  }

  function openEdit(category) {
    if (busy) return
    if (!isLgUp) return navigate(`/admin/categories/${category.id}/edit`)
    setEditingId(category.id)
    setForm({ name: category.name || '', showInQuickFilter: category.showInQuickFilter !== false, active: category.active !== false })
    setFormError('')
    setShowForm(true)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    const name = form.name.trim()
    if (!name) return setFormError('Vui lòng nhập tên danh mục.')
    if (duplicateCategory) return setFormError(`Tên danh mục đã tồn tại: “${duplicateCategory.name}”.`)

    const wasEdit = Boolean(editingId)
    const payload = { name, showInQuickFilter: form.showInQuickFilter !== false, active: form.active !== false }
    setBusy(true)
    try {
      if (wasEdit) await updateCategoryApi(editingId, payload)
      else await createCategoryApi({ ...payload, sortOrder: categories.length + 1 })
      await reload()
      closeForm()
      toast.success(wasEdit ? 'Đã cập nhật danh mục' : 'Đã thêm danh mục', { description: `“${name}”` })
    } catch (err) {
      setFormError(err.message || 'Không thể lưu danh mục.')
      toast.error(wasEdit ? 'Không thể cập nhật' : 'Không thể thêm danh mục', { description: err.message || 'Thử lại sau.' })
    } finally {
      setBusy(false)
    }
  }

  async function patch(category, data, message) {
    if (busy) return
    setBusy(true)
    try {
      await updateCategoryApi(category.id, data)
      await reload()
      toast.success(message)
    } catch (err) {
      toast.error('Không thể cập nhật', { description: err.message || 'Thử lại sau.' })
    } finally {
      setBusy(false)
    }
  }

  const toggleQuick = (category) =>
    patch(category, { showInQuickFilter: !category.showInQuickFilter }, category.showInQuickFilter ? `Đã ẩn “${category.name}” khỏi lọc nhanh` : `Đã hiện “${category.name}” ở lọc nhanh`)
  const toggleActive = (category) =>
    patch(category, { active: !category.active }, category.active ? `Đã ẩn “${category.name}”` : `Đã hiện “${category.name}”`)

  function askDelete(category) {
    setConfirmState({
      title: 'Xoá danh mục?',
      message: `“${category.name}” sẽ bị xoá. Sản phẩm gắn danh mục này sẽ bỏ liên kết.`,
      confirmLabel: 'Xoá',
      onConfirm: async () => {
        setBusy(true)
        try {
          await deleteCategoryApi(category.id)
          setSelectedIds((prev) => prev.filter((id) => id !== category.id))
          setConfirmState(null)
          await reload()
          toast.success(`Đã xoá “${category.name}”`)
        } catch (err) {
          toast.error('Không thể xoá', { description: err.message || 'Thử lại sau.' })
        } finally {
          setBusy(false)
        }
      },
    })
  }

  function askBulkDelete() {
    const ids = [...selectedIds]
    setConfirmState({
      title: `Xoá ${ids.length} danh mục?`,
      message: 'Sản phẩm gắn các danh mục này sẽ bỏ liên kết.',
      confirmLabel: `Xoá ${ids.length} danh mục`,
      onConfirm: async () => {
        setBusy(true)
        try {
          await bulkDeleteCategoriesApi(ids)
          setSelectedIds([])
          setConfirmState(null)
          await reload()
          toast.success(`Đã xoá ${ids.length} danh mục`)
        } catch (err) {
          toast.error('Không thể xoá', { description: err.message || 'Thử lại sau.' })
        } finally {
          setBusy(false)
        }
      },
    })
  }

  const list = isLoading ? (
    <CategoriesListMobileSkeleton />
  ) : order.length === 0 ? (
    <EmptyState icon="category" title="Chưa có danh mục" description="Tạo danh mục để gom sản phẩm và lọc nhanh trên shop." action={<Button icon="add" onClick={openCreate}>Thêm danh mục</Button>} />
  ) : shown.length === 0 ? (
    <EmptyState icon="search_off" title="Không tìm thấy danh mục" description="Đổi từ khoá để xem thêm." />
  ) : (
    <CategoriesListMobile
      items={shown}
      counts={counts}
      selectedIds={selectedIds}
      dragDisabled={dragDisabled}
      busy={busy}
      onReorder={setOrder}
      onCommit={commitOrder}
      onMove={moveBy}
      onToggleSelect={toggleSelect}
      onEdit={openEdit}
      onToggleQuick={toggleQuick}
      onToggleActive={toggleActive}
      onDelete={askDelete}
    />
  )

  const searchField = (
    <Input
      icon="search"
      type="search"
      aria-label="Tìm danh mục"
      placeholder="Tìm tên hoặc slug…"
      value={search}
      onChange={(event) => setSearch(event.target.value)}
      className="w-full sm:w-72"
    />
  )

  const hint = (
    <p className="flex items-center gap-1.5 text-dense text-warm-600">
      <MaterialIcon name="drag_indicator" className="text-[1rem]" />
      {dragDisabled ? 'Xoá ô tìm kiếm để kéo đổi thứ tự.' : 'Kéo tay cầm để đổi thứ tự — lưu tự động.'}
    </p>
  )

  const selectionBar =
    selectedIds.length > 0 ? (
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Thao tác hàng loạt">
        <span className="text-body font-medium text-on-surface">Đã chọn <span className="font-num">{selectedIds.length}</span></span>
        <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>Bỏ chọn</Button>
        <Button size="sm" variant="danger" icon="delete" disabled={busy} onClick={askBulkDelete}>Xoá</Button>
      </div>
    ) : null

  const dialogs = (
    <>
      <CategoryFormDialog
        open={showForm}
        title={editingId ? 'Sửa danh mục' : 'Thêm danh mục'}
        values={form}
        onChange={(field, value) => {
          setFormError('')
          setForm((prev) => ({ ...prev, [field]: value }))
        }}
        onSubmit={handleSubmit}
        onClose={closeForm}
        formError={formError}
        duplicateName={duplicateCategory?.name}
        isEditing={Boolean(editingId)}
      />
      <CatalogConfirmModal state={confirmState} busy={busy} onClose={() => !busy && setConfirmState(null)} />
    </>
  )

  if (!isLgUp) {
    return (
      <>
        <AdminMobileOverlayShell backTo="/admin/products">
          {({ requestClose }) => (
            <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
              <header className="shrink-0 border-b border-line bg-surface-container-lowest">
                <div className="flex items-center gap-2 px-3 py-2">
                  <IconButton icon="arrow_back" label="Quay lại" onClick={requestClose} />
                  <h2 className="min-w-0 flex-1 truncate font-display text-base text-primary">Danh mục</h2>
                  <IconButton icon="add" label="Thêm danh mục" variant="primary" onClick={openCreate} />
                </div>
                <div className="space-y-2 border-t border-line px-3 py-2">
                  {searchField}
                  {selectionBar || hint}
                </div>
              </header>
              {error ? <p className="mx-3 mt-2 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error.message || 'Không tải được danh mục.'}</p> : null}
              <div data-scroll-lock-scrollable className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-[calc(var(--admin-bottom-nav-offset,0px)+1rem)] touch-pan-y">
                {list}
              </div>
              {dialogs}
            </div>
          )}
        </AdminMobileOverlayShell>
        <Outlet context={{ reload }} />
      </>
    )
  }

  return (
    <>
      <div className="flex flex-1 flex-col">
        <AdminPageHeader
          title="Danh mục sản phẩm"
          subtitle="Gom sản phẩm và làm bộ lọc nhanh trên shop."
          actions={<Button icon="add" onClick={openCreate}>Thêm danh mục</Button>}
        />
        <div className="flex flex-1 flex-col gap-3 px-4 pb-8 lg:px-8">
          <div className="flex flex-wrap items-center gap-3">
            {searchField}
            <div className="ml-auto">{selectionBar || hint}</div>
          </div>
          {error ? <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error.message || 'Không tải được danh mục.'}</p> : null}
          <div className="max-w-3xl">{list}</div>
        </div>
        {dialogs}
      </div>
      <Outlet context={{ reload }} />
    </>
  )
}

export default CategoriesPage

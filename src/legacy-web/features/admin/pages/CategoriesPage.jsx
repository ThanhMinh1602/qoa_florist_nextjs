import { ImeInput } from '../../../components/common/ImeTextField'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { useSWRConfig } from 'swr'
import MaterialIcon from '../../../components/common/MaterialIcon'
import LoadingOverlay from '../../../components/common/LoadingOverlay'
import {
  bulkDeleteCategoriesApi,
  createCategoryApi,
  deleteCategoryApi,
  fetchCategoriesApi,
  updateCategoryApi,
} from '../../../api/categoriesApi'
import { useDialog } from '../../../context/DialogContext'
import { useAdminCategories } from '../../../hooks/swr'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { swrKeys } from '../../../hooks/swr/keys'
import { findDuplicateName } from '../../../../lib/name-key'
import AdminMobileOverlayShell from '../components/AdminMobileOverlayShell'
import CategoryFormDialog, { EMPTY_CATEGORY_FORM } from '../components/CategoryFormDialog'
import AdminPageHeader from '../components/AdminPageHeader'
import { Badge, Button, EmptyState, Skeleton, Table, Td, Th, Toolbar, Tr } from '../../../components/ui'
import AdminTablePagination from '../components/AdminTablePagination'
import AdminFloatingMenu from '../components/AdminFloatingMenu'
import CategoriesListMobile, {
  CategoriesListMobileSkeleton,
} from '../mobile/CategoriesListMobile'

const PAGE_SIZE = 10
const SEARCH_DEBOUNCE_MS = 300
const SCROLL_TOGGLE_DELTA = 8

const actionBtnClass =
  'inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong bg-surface-container-lowest text-xs font-semibold transition hover:border-primary/30 hover:bg-surface-container-low disabled:opacity-50'

function buildPageButtons(totalPages, safePage) {
  const pages = Array.from({ length: totalPages }, (_, index) => index + 1).filter((page) => {
    if (totalPages <= 5) return true
    if (page === 1 || page === totalPages) return true
    return Math.abs(page - safePage) <= 1
  })
  return pages.reduce((acc, page, index, list) => {
    if (index > 0 && page - list[index - 1] > 1) acc.push('…')
    acc.push(page)
    return acc
  }, [])
}


function CategoryMoreMenu({ category, disabled, onEdit, onToggleQuick, onToggleActive, onDelete }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  return (
    <div className="relative shrink-0" ref={rootRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className={`${actionBtnClass} text-on-surface-variant`}
        title="Thêm"
        aria-label="Thêm thao tác"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <MaterialIcon name="more_vert" className="text-base" />
      </button>
      <AdminFloatingMenu open={open} anchorRef={rootRef} onClose={() => setOpen(false)} className="min-w-[11rem]">
          <button
            type="button"
            role="menuitem"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              onEdit(category)
            }}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
          >
            <MaterialIcon name="edit" className="text-base text-primary" />
            Sửa
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              onToggleQuick(category)
            }}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
          >
            <MaterialIcon
              name={category.showInQuickFilter ? 'filter_alt_off' : 'filter_alt'}
              className="text-base text-on-surface-variant"
            />
            {category.showInQuickFilter ? 'Ẩn lọc nhanh' : 'Hiện lọc nhanh'}
          </button>
          {category.active ? (
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setOpen(false)
                onToggleActive(category)
              }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
            >
              <MaterialIcon name="visibility_off" className="text-base text-on-surface-variant" />
              Ẩn danh mục
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setOpen(false)
                onToggleActive(category)
              }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
            >
              <MaterialIcon name="visibility" className="text-base text-success" />
              Hiện danh mục
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              onDelete(category)
            }}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
          >
            <MaterialIcon name="delete" className="text-base" />
            Xóa danh mục
          </button>
      </AdminFloatingMenu>
    </div>
  )
}

function CategoriesPage() {
  const navigate = useNavigate()
  const { alert, confirm } = useDialog()
  const { mutate: globalMutate } = useSWRConfig()
  const {
    categories,
    isLoading,
    error: categoriesError,
    mutate: mutateCategories,
  } = useAdminCategories()

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_CATEGORY_FORM)
  const duplicateCategory = findDuplicateName(categories, form.name, editingId)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [busyMessage, setBusyMessage] = useState('Đang xử lý...')
  const [selectedIds, setSelectedIds] = useState([])
  const [desktopPage, setDesktopPage] = useState(1)
  const error = categoriesError?.message || ''
  const isLgUp = useIsLgUp()

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagedCategories, setPagedCategories] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [isLoadingPage, setIsLoadingPage] = useState(true)
  const [pageError, setPageError] = useState('')
  const [mobileReloadToken, setMobileReloadToken] = useState(0)
  const loadSeqRef = useRef(0)
  const listScrollRef = useRef(null)
  const skipScrollOnMount = useRef(true)
  const lastScrollTopRef = useRef(0)
  const [toolsOpen, setToolsOpen] = useState(true)

  const desktopPageCount = Math.max(1, Math.ceil(categories.length / PAGE_SIZE))
  const desktopSafePage = Math.min(desktopPage, desktopPageCount)
  const desktopCategories = categories.slice((desktopSafePage - 1) * PAGE_SIZE, desktopSafePage * PAGE_SIZE)
  const desktopIds = desktopCategories.map((item) => item.id)
  const allSelected =
    desktopIds.length > 0 && desktopIds.every((id) => selectedIds.includes(id))
  const selectedCount = selectedIds.length

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = search.trim()
      setDebouncedSearch(next)
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadMobileCategories = useCallback(async () => {
    if (isLgUp) return
    const seq = ++loadSeqRef.current
    setIsLoadingPage(true)
    setPageError('')
    try {
      const result = await fetchCategoriesApi({
        page,
        limit: PAGE_SIZE,
        q: debouncedSearch,
      })
      if (seq !== loadSeqRef.current) return
      const rows = Array.isArray(result.data) ? result.data : []
      setPagedCategories(rows)
      const pagination = result.pagination || {}
      const nextTotal = pagination.total != null ? Number(pagination.total) : rows.length
      const nextTotalPages =
        pagination.totalPages != null
          ? Math.max(1, Number(pagination.totalPages))
          : Math.max(1, Math.ceil(nextTotal / PAGE_SIZE))
      setTotal(Number.isFinite(nextTotal) ? nextTotal : rows.length)
      setTotalPages(Number.isFinite(nextTotalPages) ? nextTotalPages : 1)
      if (page > nextTotalPages) setPage(nextTotalPages)
    } catch (err) {
      if (seq !== loadSeqRef.current) return
      setPageError(err.message || 'Không thể tải danh mục.')
    } finally {
      if (seq === loadSeqRef.current) setIsLoadingPage(false)
    }
  }, [isLgUp, page, debouncedSearch])

  useEffect(() => {
    void loadMobileCategories()
  }, [loadMobileCategories, mobileReloadToken])

  const reload = useCallback(async () => {
    await Promise.all([
      mutateCategories(),
      globalMutate(swrKeys.publicCategories),
      globalMutate(swrKeys.products('all')),
    ])
    setMobileReloadToken((token) => token + 1)
  }, [mutateCategories, globalMutate])

  const safePage = Math.min(page, totalPages)
  const pageFrom = total ? (safePage - 1) * PAGE_SIZE + 1 : 0
  const pageTo = Math.min(safePage * PAGE_SIZE, total)
  const pageButtons = useMemo(
    () => buildPageButtons(totalPages, safePage),
    [totalPages, safePage],
  )

  const mobileIds = useMemo(() => pagedCategories.map((item) => item.id), [pagedCategories])
  const allMobileSelected =
    mobileIds.length > 0 && mobileIds.every((id) => selectedIds.includes(id))

  useEffect(() => {
    if (isLgUp || skipScrollOnMount.current) {
      skipScrollOnMount.current = false
      return
    }
    listScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    setToolsOpen(true)
    lastScrollTopRef.current = 0
  }, [safePage, isLgUp])

  useEffect(() => {
    if (isLgUp) {
      setToolsOpen(true)
      return undefined
    }
    const el = listScrollRef.current
    if (!el) return undefined
    const onScroll = () => {
      const top = el.scrollTop
      const delta = top - lastScrollTopRef.current
      lastScrollTopRef.current = top
      if (top <= 12) {
        setToolsOpen(true)
        return
      }
      if (delta > SCROLL_TOGGLE_DELTA) setToolsOpen(false)
      else if (delta < -SCROLL_TOGGLE_DELTA) setToolsOpen(true)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [isLgUp, isLoadingPage])

  function toggleSelect(id) {
    setSelectedIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    )
  }

  function toggleSelectAll() {
    setSelectedIds((previous) =>
      allSelected
        ? previous.filter((id) => !desktopIds.includes(id))
        : [...new Set([...previous, ...desktopIds])],
    )
  }

  function toggleSelectAllMobile() {
    setSelectedIds((previous) => {
      if (allMobileSelected) return previous.filter((id) => !mobileIds.includes(id))
      return [...new Set([...previous, ...mobileIds])]
    })
  }

  function clearSelection() {
    setSelectedIds([])
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_CATEGORY_FORM)
    setFormError('')
  }

  function handleChange(field, value) {
    setFormError('')
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  function openCreate() {
    if (busy) return
    if (!isLgUp) {
      navigate('/admin/categories/new')
      return
    }
    setEditingId(null)
    setForm(EMPTY_CATEGORY_FORM)
    setFormError('')
    setShowForm(true)
  }

  function openEdit(category) {
    if (busy) return
    if (!isLgUp) {
      navigate(`/admin/categories/${category.id}/edit`)
      return
    }
    setEditingId(category.id)
    setForm({
      name: category.name || '',
      showInQuickFilter: category.showInQuickFilter !== false,
      active: category.active !== false,
    })
    setFormError('')
    setShowForm(true)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return

    const trimmed = form.name.trim()
    if (!trimmed) {
      setFormError('Vui lòng nhập tên danh mục.')
      return
    }
    if (duplicateCategory) {
      setFormError(`Tên danh mục đã tồn tại: “${duplicateCategory.name}”.`)
      return
    }

    const wasEdit = Boolean(editingId)
    const categoryId = editingId
    const payload = {
      name: trimmed,
      showInQuickFilter: form.showInQuickFilter !== false,
      active: form.active !== false,
    }

    setBusyMessage(wasEdit ? 'Đang cập nhật danh mục...' : 'Đang thêm danh mục...')
    setBusy(true)

    try {
      if (wasEdit) {
        await updateCategoryApi(categoryId, payload)
      } else {
        await createCategoryApi({
          ...payload,
          sortOrder: (categories?.length || 0) + 1,
        })
      }
      await reload()
      setBusy(false)
      closeForm()
      await alert({
        title: wasEdit ? 'Đã cập nhật' : 'Đã thêm danh mục',
        message: wasEdit
          ? 'Thông tin danh mục đã được lưu.'
          : 'Danh mục mới đã được thêm.',
        variant: 'success',
      })
    } catch (err) {
      setBusy(false)
      await alert({
        title: wasEdit ? 'Không thể cập nhật' : 'Không thể thêm danh mục',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    }
  }

  async function handleToggleQuick(category) {
    if (busy) return
    setBusyMessage('Đang cập nhật...')
    setBusy(true)
    try {
      await updateCategoryApi(category.id, {
        showInQuickFilter: !category.showInQuickFilter,
      })
      await reload()
    } catch (err) {
      await alert({
        title: 'Không thể cập nhật',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleActive(category) {
    if (busy) return
    setBusyMessage('Đang cập nhật...')
    setBusy(true)
    try {
      await updateCategoryApi(category.id, { active: !category.active })
      await reload()
    } catch (err) {
      await alert({
        title: 'Không thể cập nhật',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(category) {
    if (busy) return
    const ok = await confirm({
      title: 'Xóa danh mục',
      message: `Xóa “${category.name}”? Sản phẩm gắn danh mục này sẽ bỏ liên kết.`,
      confirmLabel: 'Xóa',
      variant: 'danger',
    })
    if (!ok) return

    setBusyMessage('Đang xóa danh mục...')
    setBusy(true)
    try {
      await deleteCategoryApi(category.id)
      setSelectedIds((previous) => previous.filter((id) => id !== category.id))
      await reload()
      setBusy(false)
      await alert({
        title: 'Đã xóa',
        message: `“${category.name}” đã được xóa.`,
        variant: 'success',
      })
    } catch (err) {
      setBusy(false)
      await alert({
        title: 'Không thể xóa',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    }
  }

  async function handleBulkDelete() {
    if (busy || selectedCount === 0) return
    const ok = await confirm({
      title: 'Xóa nhiều danh mục',
      message: `Xóa ${selectedCount} danh mục đã chọn? Sản phẩm gắn các danh mục này sẽ bỏ liên kết.`,
      confirmLabel: `Xóa ${selectedCount} danh mục`,
      variant: 'danger',
    })
    if (!ok) return

    if (editingId && selectedIds.includes(editingId)) {
      closeForm()
    }

    const ids = [...selectedIds]
    setBusyMessage(`Đang xóa ${ids.length} danh mục...`)
    setBusy(true)
    try {
      const result = await bulkDeleteCategoriesApi(ids)
      clearSelection()
      await reload()
      setBusy(false)
      await alert({
        title: 'Đã xóa',
        message: result.message || `Đã xóa ${ids.length} danh mục.`,
        variant: 'success',
      })
    } catch (err) {
      setBusy(false)
      await alert({
        title: 'Không thể xóa',
        message: err.message || 'Thử lại sau.',
        variant: 'error',
      })
    }
  }

  function renderMobile(requestClose) {
    const showTools = toolsOpen
    const listError = pageError || error

    return (
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
        <header className="shrink-0 border-b border-line bg-surface-container-lowest">
          <div className="flex items-center gap-2 px-3 py-2">
            {requestClose ? (
              <button
                type="button"
                onClick={requestClose}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-low"
                aria-label="Quay lại"
              >
                <MaterialIcon name="arrow_back" className="text-xl" />
              </button>
            ) : null}
            <h2 className="min-w-0 flex-1 truncate font-display text-base text-primary">
              Danh mục
            </h2>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-on-primary hover:bg-primary-container"
              title="Thêm danh mục"
              aria-label="Thêm danh mục"
            >
              <MaterialIcon name="add" className="text-lg" />
            </button>
          </div>

          <div
            className={[
              'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
              showTools
                ? 'grid-rows-[1fr] opacity-100'
                : 'pointer-events-none grid-rows-[0fr] opacity-0',
            ].join(' ')}
            aria-hidden={!showTools}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="space-y-1.5 border-t border-line px-2 pb-2 pt-1.5">
                {selectedCount > 0 ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-on-surface-variant">{selectedCount} chọn</span>
                    <button
                      type="button"
                      onClick={clearSelection}
                      className="min-h-10 rounded-lg px-3 text-xs text-on-surface-variant hover:bg-surface-container-low"
                    >
                      Bỏ
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleBulkDelete()}
                      className="min-h-10 rounded-lg bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-50"
                    >
                      Xóa
                    </button>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-1.5">
                  <ImeInput
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Tên / slug danh mục…"
                    tabIndex={showTools ? 0 : -1}
                    aria-label="Tìm danh mục"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
                  />
                  {pagedCategories.length > 0 ? (
                    <label className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1.5 text-xs text-on-surface-variant">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-primary"
                        checked={allMobileSelected}
                        onChange={toggleSelectAllMobile}
                      />
                      Tất cả
                    </label>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </header>

        {listError ? (
          <p className="mx-2 mt-2 shrink-0 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
            {listError}
          </p>
        ) : null}

        <div
          ref={listScrollRef}
          data-scroll-lock-scrollable
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-2 touch-pan-y [-webkit-overflow-scrolling:touch]"
          aria-busy={isLoadingPage || undefined}
        >
          {isLoadingPage ? (
            <CategoriesListMobileSkeleton rows={8} />
          ) : (
            <CategoriesListMobile
              categories={pagedCategories}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
              onEdit={openEdit}
              onToggleQuick={handleToggleQuick}
              onToggleActive={handleToggleActive}
              onDelete={handleDelete}
              busy={busy}
            />
          )}
        </div>

        {total > 0 ? (
          <div className="relative z-10 mt-auto shrink-0 glass-chrome border-t">
            <div className="flex items-center justify-between gap-2 px-2 py-2">
              <p className="text-xs tabular-nums text-on-surface-variant">
                {pageFrom}–{pageTo}/{total}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1 || isLoadingPage}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="h-11 min-w-11 rounded-xl border border-line-strong px-3 text-sm disabled:opacity-40"
                >
                  ‹
                </button>
                {pageButtons.map((item, index) =>
                  item === '…' ? (
                    <span key={`gap-${index}`} className="px-0.5 text-xs text-outline">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      disabled={isLoadingPage}
                      onClick={() => setPage(item)}
                      className={[
                        'h-11 min-w-11 rounded-xl px-2 text-sm font-medium tabular-nums',
                        item === safePage
                          ? 'bg-primary text-on-primary'
                          : 'border border-line-strong text-on-surface',
                      ].join(' ')}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  disabled={safePage >= totalPages || isLoadingPage}
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  className="h-11 min-w-11 rounded-xl border border-line-strong px-3 text-sm disabled:opacity-40"
                >
                  ›
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <LoadingOverlay open={busy} message={busyMessage} />
      </div>
    )
  }

  function renderDesktop() {
    return (
      <div className="flex flex-1 flex-col">
        <AdminPageHeader
          title="Danh mục sản phẩm"
          subtitle="Quản lý danh mục — gán cho sản phẩm và dùng làm lọc nhanh trên shop."
          actions={<Button icon="add" onClick={openCreate}>Thêm danh mục</Button>}
        />
        <div className="flex flex-1 flex-col gap-4 px-4 pb-4 lg:px-8 lg:pb-8">
          <Toolbar>
            {selectedCount > 0 ? (
              <>
                <Badge tone="brand">Đã chọn {selectedCount}</Badge>
                <Button variant="ghost" onClick={clearSelection}>Bỏ chọn</Button>
                <Button variant="danger" icon="delete" onClick={handleBulkDelete}>Xóa đã chọn</Button>
              </>
            ) : (
              <p className="text-sm text-on-surface-variant">{categories.length} danh mục</p>
            )}
          </Toolbar>

          {error ? (
            <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}

          {isLoading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-xl" />)}
            </div>
          ) : categories.length === 0 ? (
            <EmptyState
              icon="category"
              title="Chưa có danh mục"
              action={<Button icon="add" onClick={openCreate}>Thêm danh mục</Button>}
            />
          ) : (
            <Table dense>
              <thead>
                <tr>
                  <Th className="w-10">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Chọn tất cả"
                    />
                  </Th>
                  <Th>Icon</Th>
                  <Th>Tên</Th>
                  <Th>Slug</Th>
                  <Th>Lọc nhanh</Th>
                  <Th>Trạng thái</Th>
                  <Th><span className="sr-only">Thao tác</span></Th>
                </tr>
              </thead>
              <tbody>
                {desktopCategories.map((category) => {
                  const checked = selectedIds.includes(category.id)
                  return (
                    <Tr
                      key={category.id}
                      tabIndex={0}
                      onClick={() => openEdit(category)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          openEdit(category)
                        }
                      }}
                      className={[!category.active ? 'opacity-55' : '', checked ? 'bg-primary/5' : ''].join(' ')}
                    >
                      <Td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primary"
                          checked={checked}
                          onChange={() => toggleSelect(category.id)}
                          aria-label={`Chọn ${category.name}`}
                        />
                      </Td>
                      <Td>
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container text-primary">
                          <MaterialIcon name="label" className="text-lg" />
                        </div>
                      </Td>
                      <Td className="font-medium text-on-surface">{category.name}</Td>
                      <Td className="whitespace-nowrap font-mono text-xs text-on-surface-variant">{category.slug || '—'}</Td>
                      <Td>
                        {category.showInQuickFilter ? (
                          <Badge tone="brand">Có</Badge>
                        ) : (
                          <span className="text-xs text-on-surface-variant">Không</span>
                        )}
                      </Td>
                      <Td>
                        {category.active ? <Badge tone="success" dot>Đang hiện</Badge> : <Badge>Đã ẩn</Badge>}
                      </Td>
                      <Td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <CategoryMoreMenu
                          category={category}
                          disabled={busy}
                          onEdit={openEdit}
                          onToggleQuick={handleToggleQuick}
                          onToggleActive={handleToggleActive}
                          onDelete={handleDelete}
                        />
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </Table>
          )}
        </div>

        {!isLoading && categories.length > 0 ? (
          <div className="glass-chrome sticky bottom-0 z-10 mt-auto border-t px-4 py-3 lg:px-8">
            <AdminTablePagination page={desktopSafePage} total={categories.length} pageSize={PAGE_SIZE} onPageChange={setDesktopPage} />
          </div>
        ) : null}

        <CategoryFormDialog
          open={showForm}
          title={editingId ? 'Sửa danh mục' : 'Thêm danh mục'}
          values={form}
          onChange={handleChange}
          onSubmit={handleSubmit}
          onClose={closeForm}
          formError={formError}
          duplicateName={duplicateCategory?.name}
          isEditing={Boolean(editingId)}
        />

        <LoadingOverlay open={busy} message={busyMessage} />
      </div>
    )
  }

  if (!isLgUp) {
    return (
      <>
        <AdminMobileOverlayShell backTo="/admin/products">
          {({ requestClose }) => renderMobile(requestClose)}
        </AdminMobileOverlayShell>
        <Outlet context={{ reload }} />
      </>
    )
  }

  return (
    <>
      {renderDesktop()}
      <Outlet context={{ reload }} />
    </>
  )
}

export default CategoriesPage

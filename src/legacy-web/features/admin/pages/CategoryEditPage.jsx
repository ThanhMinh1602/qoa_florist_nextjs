import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { useSWRConfig } from 'swr'
import LoadingOverlay from '../../../components/common/LoadingOverlay'
import {
  createCategoryApi,
  deleteCategoryApi,
  updateCategoryApi,
} from '../../../api/categoriesApi'
import { useToast } from '../../../components/ui'
import CatalogConfirmModal from '../components/CatalogConfirmModal'
import { useAdminCategories } from '../../../hooks/swr'
import { swrKeys } from '../../../hooks/swr/keys'
import { findDuplicateName } from '../../../../lib/name-key'
import AdminMobileOverlayShell from '../components/AdminMobileOverlayShell'
import CategoryFormDialog, { EMPTY_CATEGORY_FORM } from '../components/CategoryFormDialog'

function toForm(category) {
  return {
    name: category?.name || '',
    showInQuickFilter: category?.showInQuickFilter !== false,
    active: category?.active !== false,
  }
}

function CategoryEditPage() {
  const { categoryId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [confirmState, setConfirmState] = useState(null)
  const { mutate: globalMutate } = useSWRConfig()
  // Parent CategoriesPage reload also refreshes its non-SWR mobile list.
  const outlet = useOutletContext()
  const {
    categories,
    isLoading,
    mutate: mutateCategories,
  } = useAdminCategories()

  const isCreate = !categoryId
  const category = useMemo(
    () => (isCreate ? null : categories.find((item) => item.id === categoryId) || null),
    [isCreate, categoryId, categories],
  )

  const [form, setForm] = useState(() =>
    isCreate ? { ...EMPTY_CATEGORY_FORM } : EMPTY_CATEGORY_FORM,
  )
  const duplicateCategory = findDuplicateName(categories, form.name, categoryId)
  const [formReady, setFormReady] = useState(isCreate)
  const [formError, setFormError] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [busyMessage, setBusyMessage] = useState('Đang xử lý...')
  const initializedIdRef = useRef(isCreate ? 'new' : null)

  useEffect(() => {
    if (isCreate) {
      if (initializedIdRef.current !== 'new') {
        setForm({ ...EMPTY_CATEGORY_FORM })
        setFormError('')
        setFormReady(true)
        initializedIdRef.current = 'new'
      }
      return
    }

    if (!category) return
    if (initializedIdRef.current === category.id) return

    setForm(toForm(category))
    setFormError('')
    setFormReady(true)
    initializedIdRef.current = category.id
  }, [isCreate, category])

  function handleChange(field, value) {
    setFormError('')
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  async function reloadLists() {
    if (outlet?.reload) {
      await outlet.reload()
      return
    }
    await Promise.all([
      mutateCategories(),
      globalMutate(swrKeys.publicCategories),
      globalMutate(swrKeys.products('all')),
    ])
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isBusy) return

    const trimmed = form.name.trim()
    if (!trimmed) {
      setFormError('Vui lòng nhập tên danh mục.')
      return
    }
    if (duplicateCategory) {
      setFormError(`Tên danh mục đã tồn tại: “${duplicateCategory.name}”.`)
      return
    }

    const payload = {
      name: trimmed,
      showInQuickFilter: form.showInQuickFilter !== false,
      active: form.active !== false,
    }

    setFormError('')
    setBusyMessage(isCreate ? 'Đang thêm danh mục...' : 'Đang cập nhật danh mục...')
    setIsBusy(true)
    await new Promise((resolve) => setTimeout(resolve, 80))

    try {
      if (isCreate) {
        await createCategoryApi({
          ...payload,
          sortOrder: (categories?.length || 0) + 1,
        })
      } else {
        await updateCategoryApi(categoryId, payload)
      }
      await reloadLists()
      setIsBusy(false)
      toast.success(isCreate ? 'Đã thêm danh mục' : 'Đã cập nhật danh mục', { description: `“${trimmed}”` })
      navigate('/admin/categories')
    } catch (err) {
      setIsBusy(false)
      setFormError(err.message || 'Không thể lưu danh mục.')
      toast.error(isCreate ? 'Không thể thêm danh mục' : 'Không thể cập nhật', { description: err.message || 'Thử lại sau.' })
    }
  }

  function handleDelete() {
    if (isBusy || isCreate || !category) return
    setConfirmState({
      title: 'Xoá danh mục?',
      message: `“${category.name}” sẽ bị xoá. Sản phẩm gắn danh mục này sẽ bỏ liên kết.`,
      confirmLabel: 'Xoá',
      onConfirm: async () => {
        setIsBusy(true)
        try {
          await deleteCategoryApi(category.id)
          await reloadLists()
          setConfirmState(null)
          toast.success(`Đã xoá “${category.name}”`)
          navigate('/admin/categories')
        } catch (err) {
          toast.error('Không thể xoá', { description: err.message || 'Thử lại sau.' })
        } finally {
          setIsBusy(false)
        }
      },
    })
  }

  return (
    <>
      <AdminMobileOverlayShell backTo="/admin/categories" zIndexClass="z-[90]">
        {({ requestClose }) => {
          if (!isCreate && isLoading && !category) {
            return (
              <p className="flex flex-1 items-center justify-center p-6 text-sm text-on-surface-variant">
                Đang tải...
              </p>
            )
          }

          if (!isCreate && !isLoading && !category) {
            return (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
                <p className="text-sm text-on-surface-variant">Không tìm thấy danh mục.</p>
                <button type="button" className="btn-primary" onClick={requestClose}>
                  Quay lại danh sách
                </button>
              </div>
            )
          }

          if (!formReady) {
            return (
              <p className="flex flex-1 items-center justify-center p-6 text-sm text-on-surface-variant">
                Đang tải...
              </p>
            )
          }

          return (
            <CategoryFormDialog
              mode="page"
              open
              values={form}
              onChange={handleChange}
              onSubmit={handleSubmit}
              onClose={requestClose}
              onDelete={isCreate ? undefined : handleDelete}
                formError={formError}
                duplicateName={duplicateCategory?.name}
              isEditing={!isCreate}
              title={isCreate ? 'Thêm danh mục' : 'Sửa danh mục'}
            />
          )
        }}
      </AdminMobileOverlayShell>
      <CatalogConfirmModal state={confirmState} busy={isBusy} onClose={() => !isBusy && setConfirmState(null)} />
      <LoadingOverlay open={isBusy} message={busyMessage} />
    </>
  )
}

export default CategoryEditPage

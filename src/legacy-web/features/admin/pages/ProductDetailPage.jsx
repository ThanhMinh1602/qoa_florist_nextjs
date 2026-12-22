import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import LoadingOverlay from '../../../components/common/LoadingOverlay'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Button, Tabs, useToast } from '../../../components/ui'
import {
  createProductApi,
  deleteProductApi,
  updateProductApi,
} from '../../../api/productsApi'
import { createCategoryApi } from '../../../api/categoriesApi'
import { deleteUploadedImageApi } from '../../../api/uploadsApi'
import { useAdminCategories, useProducts } from '../../../hooks/swr'
import { MoneyText } from '../../../components/ui'
import { findDuplicateName } from '../../../../lib/name-key'
import CatalogConfirmModal from '../components/CatalogConfirmModal'
import ProductStockHistory from '../components/ProductStockHistory'
import { AnimatedNumber, ColorStockChips, StockBadges, productTotalStock } from '../components/productStock'
import ProductFormDialog, {
  EMPTY_FORM,
  codeFromProductName,
  generateProductCode,
  normalizeCodeInput,
  prepareColorsPayload,
  prepareImagesPayload,
  revokeFormMedia,
  revokeLocalPreviews,
  toForm,
} from '../components/ProductFormDialog'

const FORM_ID = 'product-detail-form'

function ProductDetailPage() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const toast = useToast()
  const [tab, setTab] = useState('info')
  const [confirmState, setConfirmState] = useState(null)
  const { products, isLoading, mutate: mutateProducts } = useProducts()
  const { categories, mutate: mutateCategories } = useAdminCategories()

  const isCreate = !productId
  const product = useMemo(
    () => (isCreate ? null : products.find((item) => item.id === productId) || null),
    [isCreate, productId, products],
  )

  const editFromQuery = searchParams.get('edit') === '1'
  const [isEditing, setIsEditing] = useState(isCreate || editFromQuery)
  const [form, setForm] = useState(() => (isCreate ? { ...EMPTY_FORM } : EMPTY_FORM))
  const duplicateProduct = findDuplicateName(products, form.name, productId)
  const [formReady, setFormReady] = useState(isCreate)
  const [formError, setFormError] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [busyMessage, setBusyMessage] = useState('Đang xử lý...')
  const removedPublicIdsRef = useRef([])
  const initializedIdRef = useRef(isCreate ? 'new' : null)
  const formImagesRef = useRef(form.images)
  /** true khi user tự nhập mã hoặc bấm Random — không ghi đè bằng tên */
  const codeManualRef = useRef(false)
  formImagesRef.current = form.images

  useEffect(() => {
    if (isCreate) {
      setIsEditing(true)
      return
    }
    if (editFromQuery) setIsEditing(true)
  }, [editFromQuery, isCreate, productId])

  useEffect(() => {
    if (isCreate) {
      if (initializedIdRef.current !== 'new') {
        revokeFormMedia({ images: formImagesRef.current, colors: form?.colors })
        removedPublicIdsRef.current = []
        codeManualRef.current = false
        setForm({ ...EMPTY_FORM })
        setFormError('')
        setFormReady(true)
        initializedIdRef.current = 'new'
      }
      return
    }

    if (!product) return
    if (initializedIdRef.current === product.id) return

    revokeFormMedia({ images: formImagesRef.current, colors: form?.colors })
    removedPublicIdsRef.current = []
    codeManualRef.current = true
    setForm(toForm(product))
    setFormError('')
    setFormReady(true)
    initializedIdRef.current = product.id
  }, [isCreate, product])

  useEffect(() => {
    return () => {
      revokeFormMedia({ images: formImagesRef.current, colors: form?.colors })
    }
  }, [])


  function clearEditQuery() {
    if (!searchParams.has('edit')) return
    const next = new URLSearchParams(searchParams)
    next.delete('edit')
    setSearchParams(next, { replace: true })
  }

  function enterEdit() {
    if (product) setForm(toForm(product))
    codeManualRef.current = true
    setFormError('')
    removedPublicIdsRef.current = []
    setIsEditing(true)
    const next = new URLSearchParams(searchParams)
    next.set('edit', '1')
    setSearchParams(next, { replace: true })
  }

  function exitEdit() {
    setIsEditing(false)
    clearEditQuery()
  }

  function handleCancel() {
    if (isCreate) {
      revokeFormMedia(form)
      navigate('/admin/products')
      return
    }
    revokeFormMedia(form)
    removedPublicIdsRef.current = []
    if (product) setForm(toForm(product))
    codeManualRef.current = true
    setFormError('')
    exitEdit()
  }

  function handleChange(field, value) {
    setFormError('')
    if (field === 'code') {
      codeManualRef.current = String(value || '').trim().length > 0
      setForm((previous) => ({ ...previous, code: value }))
      return
    }
    if (field === 'name') {
      setForm((previous) => {
        const next = { ...previous, name: value }
        if (!codeManualRef.current) {
          next.code = codeFromProductName(value)
        }
        return next
      })
      return
    }
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  function queueRemovedCloudImage(publicId) {
    if (!publicId) return
    if (!removedPublicIdsRef.current.includes(publicId)) {
      removedPublicIdsRef.current.push(publicId)
    }
  }

  function regenerateCode() {
    codeManualRef.current = true
    setForm((previous) => ({ ...previous, code: generateProductCode() }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isBusy) return
    if (duplicateProduct) {
      setFormError(`Tên sản phẩm đã tồn tại: “${duplicateProduct.name}”.`)
      return
    }

    const resolvedCode =
      normalizeCodeInput(form.code) ||
      codeFromProductName(form.name) ||
      generateProductCode()

    const snapshot = {
      ...form,
      code: resolvedCode,
      images: [...(form.images || [])],
      colors: (form.colors || []).map((color) => ({
        ...color,
        images: [...(color.images || [])],
      })),
    }
    const toDelete = [...removedPublicIdsRef.current]

    setFormError('')
    setBusyMessage(isCreate ? 'Đang thêm sản phẩm...' : 'Đang cập nhật sản phẩm...')
    setIsBusy(true)
    await new Promise((resolve) => setTimeout(resolve, 80))

    try {
      const colors = await prepareColorsPayload(snapshot.colors, prepareImagesPayload)
      const images = colors.length
        ? colors.flatMap((color, colorIndex) =>
            (color.images || []).map((image, imageIndex) => ({
              ...image,
              isMain: colorIndex === 0 && imageIndex === 0,
            })),
          )
        : await prepareImagesPayload(snapshot.images)
      const payload = {
        ...snapshot,
        colors,
        images,
        categoryIds: Array.isArray(snapshot.categoryIds) ? snapshot.categoryIds : [],
        costPrice: Number(snapshot.costPrice) || 0,
        makeMinutes: Number(snapshot.makeMinutes) || 0,
        listPrice: Number(snapshot.listPrice) || 0,
        sellPrice: Number(snapshot.sellPrice) || 0,
        otherCost: Number(snapshot.otherCost) || 0,
        soldCount: Math.max(0, Math.floor(Number(snapshot.soldCount) || 0)),
        stock: colors.reduce(
          (sum, color) => sum + (Number.isFinite(Number(color.stock)) ? Math.trunc(Number(color.stock)) : 0),
          0,
        ),
      }

      if (isCreate) {
        await createProductApi(payload)
      } else {
        // Chỉ gửi updateStock khi người dùng thực sự sửa tồn kho (tránh ghi đè tồn đã đổi bởi đơn hàng).
        const originalColors = Array.isArray(product?.colors) ? product.colors : []
        const stockEdited =
          originalColors.length !== colors.length ||
          colors.some((color) => {
            const old = originalColors.find((item) => item.id === color.id)
            return !old || (Math.trunc(Number(old.stock)) || 0) !== (Math.trunc(Number(color.stock)) || 0)
          })
        await updateProductApi(productId, { ...payload, updateStock: stockEdited })
      }

      await Promise.all(
        toDelete.map((publicId) => deleteUploadedImageApi(publicId).catch(() => null)),
      )
      await mutateProducts()

      removedPublicIdsRef.current = []
      revokeFormMedia(snapshot)
      setIsBusy(false)

      initializedIdRef.current = null
      navigate('/admin/products', {
        replace: true,
        state: {
          notice: {
            title: isCreate ? 'Thêm sản phẩm thành công' : 'Cập nhật sản phẩm thành công',
            message: isCreate
              ? 'Sản phẩm mới đã được thêm vào danh sách.'
              : 'Thông tin sản phẩm đã được cập nhật.',
            variant: 'success',
          },
        },
      })
    } catch (err) {
      setIsBusy(false)
      setFormError(err.message || 'Không thể lưu sản phẩm.')
      toast.error(isCreate ? 'Không thể thêm sản phẩm' : 'Không thể cập nhật', {
        description: err.message || 'Không thể lưu sản phẩm.',
      })
    }
  }

  function handleDelete() {
    if (isBusy || isCreate || !product) return
    setConfirmState({
      title: 'Xoá sản phẩm?',
      message: `“${product.name}” sẽ biến mất khỏi danh sách quản lý và shop (xoá mềm, không xoá vĩnh viễn).`,
      confirmLabel: 'Xoá',
      onConfirm: async () => {
        setIsBusy(true)
        try {
          await deleteProductApi(product.id)
          await mutateProducts()
          revokeFormMedia(form)
          removedPublicIdsRef.current = []
          setConfirmState(null)
          navigate('/admin/products', {
            state: { notice: { title: 'Đã xoá sản phẩm', message: `“${product.name}” đã được xoá mềm.` } },
          })
        } catch (err) {
          toast.error('Không thể xoá', { description: err.message || 'Không thể xoá sản phẩm.' })
        } finally {
          setIsBusy(false)
        }
      },
    })
  }

  const showForm = isCreate || isEditing
  const headerTitle = isCreate
    ? 'Thêm sản phẩm'
    : product?.name || (isLoading ? 'Đang tải…' : 'Chi tiết sản phẩm')

  const deleteButton =
    !isCreate && product ? (
      <Button variant="danger" icon="delete" onClick={handleDelete} disabled={isBusy} title="Xoá sản phẩm">
        Xoá
      </Button>
    ) : null

  const primaryActions = showForm ? (
    <div key="edit-actions" className="flex items-center gap-2">
      <Button onClick={(event) => void handleSubmit(event)} disabled={!formReady} loading={isBusy}>
        {isBusy ? 'Đang lưu...' : 'Lưu'}
      </Button>
      <Button variant="secondary" onClick={handleCancel} disabled={isBusy}>
        Hủy
      </Button>
    </div>
  ) : (
    <Button key="view-edit" icon="edit" onClick={enterEdit} disabled={!product}>
      Sửa
    </Button>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col p-2 pb-[calc(var(--admin-bottom-nav-offset)+1rem)] sm:p-3 lg:p-4 lg:pb-4">
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-surface-container-lowest shadow-card">
          <header className="shrink-0 border-b border-line bg-surface-container-lowest px-4 py-3 sm:px-5 sm:py-3.5 lg:px-6 lg:py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  to="/admin/products"
                  className="mb-1.5 inline-flex min-h-8 items-center gap-1 text-[13px] font-medium text-on-surface-variant transition hover:text-primary"
                >
                  <MaterialIcon name="arrow_back" className="text-base" />
                  Sản phẩm
                </Link>

                {!isCreate && isLoading && !product ? (
                  <p className="text-sm text-on-surface-variant">Đang tải sản phẩm…</p>
                ) : !isCreate && !isLoading && !product ? (
                  <div>
                    <p className="text-sm text-danger">Không tìm thấy sản phẩm.</p>
                    <Button variant="secondary" className="mt-2" onClick={() => navigate('/admin/products')}>
                      Về danh sách
                    </Button>
                  </div>
                ) : (
                  <>
                    {!isCreate && product?.code ? (
                      <p className="font-mono text-xs font-semibold text-on-surface-variant">
                        {product.code}
                      </p>
                    ) : null}
                    <h2 className="mt-0.5 truncate font-display text-lg leading-tight text-primary sm:text-xl lg:text-2xl">
                      {headerTitle}
                    </h2>
                    {!isCreate && product && !showForm ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-on-surface-variant">
                        <MoneyText value={product.sellPrice} className="font-semibold text-on-surface" />
                        <span>
                          Tồn <AnimatedNumber from={0} value={productTotalStock(product)} className={productTotalStock(product) < 0 ? 'font-semibold text-danger' : 'font-semibold text-on-surface'} />
                        </span>
                        <StockBadges product={product} />
                        <ColorStockChips product={product} max={6} />
                      </div>
                    ) : null}
                    {showForm ? (
                      <p className="mt-1 text-[13px] text-on-surface-variant">
                        {isCreate ? 'Nhập thông tin rồi bấm Lưu.' : 'Đang chỉnh sửa — bấm Lưu để áp dụng.'}
                      </p>
                    ) : null}
                  </>
                )}
              </div>

              {isCreate || product ? (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {deleteButton}
                  {primaryActions}
                </div>
              ) : null}
            </div>
          </header>

          {!isCreate && product ? (
            <div className="shrink-0 px-4 sm:px-5 lg:px-6">
              <Tabs
                label="Chi tiết sản phẩm"
                value={tab}
                onChange={setTab}
                items={[
                  { value: 'info', label: 'Thông tin' },
                  { value: 'history', label: 'Lịch sử kho' },
                ]}
              />
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 lg:p-6">
            {!isCreate && product && tab === 'history' ? <ProductStockHistory productId={product.id} /> : null}
            <div className={tab === 'history' && !isCreate ? 'hidden' : undefined}>
            {formReady && (isCreate || product) ? (
              <ProductFormDialog
                mode="embedded"
                open
                readOnly={!showForm}
                formId={FORM_ID}
                values={form}
                onChange={handleChange}
                onSubmit={handleSubmit}
                onClose={handleCancel}
                onRegenerateCode={regenerateCode}
                onRemoveCloudImage={queueRemovedCloudImage}
                onQuickCreateCategory={async (name) => {
                  const result = await createCategoryApi({
                    name,
                    showInQuickFilter: true,
                    active: true,
                  })
                  await mutateCategories()
                  return result.data
                }}
                categoryOptions={categories}
                isEditing={!isCreate}
                formError={formError}
                duplicateName={duplicateProduct?.name}
                title={headerTitle}
              />
            ) : null}
            </div>
          </div>
        </section>
      </div>
      <CatalogConfirmModal state={confirmState} busy={isBusy} onClose={() => !isBusy && setConfirmState(null)} />
      <LoadingOverlay open={isBusy} message={busyMessage} />
    </div>
  )
}

export default ProductDetailPage

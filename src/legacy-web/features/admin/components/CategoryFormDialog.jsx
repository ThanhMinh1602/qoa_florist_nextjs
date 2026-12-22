import { ImeInput } from '../../../components/common/ImeTextField'
import { useEffect, useRef } from 'react'
import { Button, Card, IconButton, Modal } from '../../../components/ui'
import AdminMobileFormActions from './AdminMobileFormActions'

const fieldClass =
  'h-11 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-[15px] text-on-surface outline-none transition placeholder:text-outline/75 hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12 aria-[invalid=true]:border-danger'

const labelClass = 'mb-1.5 block text-[13px] font-medium text-on-surface-variant'
const checkRowClass = 'flex min-h-11 items-center gap-3 text-sm text-on-surface'

export const EMPTY_CATEGORY_FORM = {
  name: '',
  showInQuickFilter: true,
  active: true,
}

function CategoryFormDialog({
  open,
  title,
  values,
  onChange,
  onSubmit,
  onClose,
  onDelete,
  formError,
  duplicateName,
  isEditing,
  /** `dialog` = sheet (desktop). `page` = màn full (mobile). */
  mode = 'dialog',
}) {
  const isPage = mode === 'page'
  const nameRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => nameRef.current?.focus(), 50)
    return () => window.clearTimeout(timer)
  }, [open])

  if (isPage) {
    if (!open) return null
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
        <header className="flex shrink-0 items-center gap-2 border-b border-line bg-surface-container-lowest px-3 py-2">
          <IconButton icon="arrow_back" label="Quay lại" onClick={onClose} />
          <h2
            id="category-form-page-title"
            className="min-w-0 flex-1 truncate font-display text-lg text-primary"
          >
            {title}
          </h2>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch]">
          <form id="category-form-page" onSubmit={onSubmit} className="space-y-3 px-3 py-3 pb-4">
            <Card padding="sm" className="space-y-4">
              {renderFields()}
            </Card>
            {formError ? (
              <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
                {formError}
              </p>
            ) : null}
          </form>
        </div>

        <AdminMobileFormActions className="px-3 pt-2">
          <div className="grid grid-cols-2 gap-2">
            {onDelete ? (
              <Button variant="danger" size="lg" onClick={onDelete}>Xóa</Button>
            ) : (
              <span />
            )}
            <Button
              type="submit"
              form="category-form-page"
              size="lg"
              className={onDelete ? '' : 'col-span-2'}
            >
              Lưu
            </Button>
          </div>
        </AdminMobileFormActions>
      </div>
    )
  }

  function renderFields() {
    return (
      <>
        <label className="block">
          <span className={labelClass}>
            Tên danh mục <span className="text-danger" aria-hidden="true">*</span>
          </span>
          <ImeInput
            ref={nameRef}
            required
            value={values.name}
            onChange={(e) => onChange('name', e.target.value)}
            placeholder="Ví dụ: Hoa sáp"
            aria-invalid={Boolean(duplicateName)}
            className={fieldClass}
          />
          {duplicateName && (
            <span role="alert" className="mt-1 block text-[13px] text-danger">
              Tên danh mục đã tồn tại: “{duplicateName}”.
            </span>
          )}
        </label>

        <div className="space-y-1">
          <label className={checkRowClass}>
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={values.showInQuickFilter}
              onChange={(e) => onChange('showInQuickFilter', e.target.checked)}
            />
            Hiện trong lọc nhanh shop
          </label>
          <label className={checkRowClass}>
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={values.active}
              onChange={(e) => onChange('active', e.target.checked)}
            />
            Đang dùng
          </label>
        </div>
      </>
    )
  }

  return (
    <Modal
      open={Boolean(open)}
      onClose={onClose}
      size="sm"
      title={title}
      description={isEditing ? 'Cập nhật thông tin danh mục.' : 'Thêm danh mục mới vào hệ thống.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Hủy</Button>
          <Button type="submit" form="category-form-dialog">Lưu</Button>
        </>
      }
    >
      <form id="category-form-dialog" onSubmit={onSubmit} className="space-y-4">
        {renderFields()}
        {formError ? (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
            {formError}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}

export default CategoryFormDialog

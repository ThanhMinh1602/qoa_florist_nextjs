import Field from '../../../components/ui/Field'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { ImeInput, ImeTextarea } from '../../../components/common/ImeTextField'
import { cx } from '../../../components/ui/cx'

/** Cùng diện mạo với ui/Input (v2) nhưng bọc ImeInput để gõ Telex/VNI không bị nhảy chữ. */
export const IME_CONTROL =
  'w-full rounded-xl border border-line-strong bg-surface-container-lowest text-base sm:text-sm text-on-surface transition-[border-color,box-shadow] duration-150 placeholder:text-outline/75 hover:border-primary/30 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/12 disabled:cursor-not-allowed disabled:bg-surface-container-low aria-[invalid=true]:border-danger'

export function ImeField({ id, label, hint, error, required, multiline = false, rows = 3, className, inputClassName, ...props }) {
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      {({ id: fieldId, describedBy, invalid }) =>
        multiline ? (
          <ImeTextarea id={fieldId} rows={rows} required={required} aria-invalid={invalid || undefined} aria-describedby={describedBy}
            className={cx(IME_CONTROL, 'min-h-20 resize-y px-3 py-2.5 leading-relaxed', inputClassName)} {...props} />
        ) : (
          <ImeInput id={fieldId} required={required} aria-invalid={invalid || undefined} aria-describedby={describedBy}
            className={cx(IME_CONTROL, 'h-10 px-3', inputClassName)} {...props} />
        )
      }
    </Field>
  )
}

/** Ô tìm kiếm có icon, IME-safe. */
export function ImeSearch({ className, inputClassName, ...props }) {
  return (
    <div className={cx('relative', className)}>
      <MaterialIcon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[1.15rem] text-outline" />
      <ImeInput type="search" className={cx(IME_CONTROL, 'h-10 pl-10 pr-3 [&::-webkit-search-cancel-button]:appearance-none', inputClassName)} {...props} />
    </div>
  )
}

export default ImeField

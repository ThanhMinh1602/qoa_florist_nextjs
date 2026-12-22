import { useId } from 'react'
import MaterialIcon from '../common/MaterialIcon'
import { cx } from './cx'

const CONTROL =
  'w-full rounded-xl border bg-surface-container-lowest text-sm text-on-surface transition-[border-color,box-shadow] duration-150 placeholder:text-outline/75 hover:border-primary/30 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/12 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-on-surface-variant'

/**
 * Khung nhãn + gợi ý + lỗi. Tự nối id, aria-describedby, aria-invalid cho control con.
 * children là render-prop nhận { id, describedBy, invalid }.
 */
function Field({ id: idProp, label, hint, error, required, className, children }) {
  const autoId = useId()
  const id = idProp || autoId
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label ? (
        <label htmlFor={id} className="text-[13px] font-medium text-on-surface-variant">
          {label}
          {required ? <span className="ml-0.5 text-danger" aria-hidden="true">*</span> : null}
        </label>
      ) : null}
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={errorId} className="flex items-center gap-1 text-[13px] text-danger">
          <MaterialIcon name="error" className="text-[1rem]" />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-outline">{hint}</p>
      ) : null}
    </div>
  )
}

function borderClass(invalid) {
  return invalid ? 'border-danger focus:border-danger focus:ring-danger/15' : 'border-line-strong'
}

/**
 * <Input label="Tên khách" hint="..." error="..." icon="search" numeric />
 * numeric: căn phải + tabular-nums (ô tiền/số lượng).
 */
export function Input({ id: idProp, label, hint, error, required, icon, numeric = false, className, inputClassName, ...props }) {
  return (
    <Field id={idProp} label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          {icon ? (
            <MaterialIcon name={icon} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[1.15rem] text-outline" />
          ) : null}
          <input
            id={id}
            required={required}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            inputMode={numeric ? 'numeric' : undefined}
            className={cx(CONTROL, borderClass(invalid), 'h-10 pointer-coarse:h-11 px-3', icon && 'pl-10', numeric && 'text-right tabular-nums', inputClassName)}
            {...props}
          />
        </div>
      )}
    </Field>
  )
}

export function Textarea({ id: idProp, label, hint, error, required, rows = 3, className, inputClassName, ...props }) {
  return (
    <Field id={idProp} label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          rows={rows}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cx(CONTROL, borderClass(invalid), 'min-h-20 resize-y px-3 py-2.5 leading-relaxed', inputClassName)}
          {...props}
        />
      )}
    </Field>
  )
}

/** <Select options={[{ value, label }]} /> hoặc truyền <option> làm children */
export function Select({ id: idProp, label, hint, error, required, options, placeholder, className, inputClassName, children, ...props }) {
  return (
    <Field id={idProp} label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <select
            id={id}
            required={required}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cx(CONTROL, borderClass(invalid), 'h-10 pointer-coarse:h-11 cursor-pointer appearance-none pl-3 pr-9', inputClassName)}
            {...props}
          >
            {placeholder ? <option value="">{placeholder}</option> : null}
            {options
              ? options.map((option) => (
                  <option key={option.value} value={option.value} disabled={option.disabled}>
                    {option.label}
                  </option>
                ))
              : children}
          </select>
          <MaterialIcon name="expand_more" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[1.2rem] text-outline" />
        </div>
      )}
    </Field>
  )
}

export default Field

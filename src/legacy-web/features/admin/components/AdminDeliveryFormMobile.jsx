import { ImeInput, ImeTextarea } from '../../../components/common/ImeTextField'
import DateDmYField from './DateDmYField'
import ShippingProviderSelect from './ShippingProviderSelect'
import TrackingCodeField from './TrackingCodeField'

// text-base (16px) tránh iOS tự zoom khi focus; h-11 = vùng chạm 44px.
const fieldClassName =
  'h-11 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-base text-on-surface outline-none transition-[border-color,box-shadow] placeholder:text-outline/75 focus:border-primary focus:ring-[3px] focus:ring-primary/12'
const textareaClassName = `${fieldClassName} h-auto min-h-20 resize-y py-2.5 leading-relaxed`
const labelClassName = 'mb-1 block text-[13px] font-medium text-on-surface-variant'

function makeFieldChange(onChange) {
  return (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    onChange(field, value)
  }
}

export function OrderCustomerFieldsMobile({ values, onChange }) {
  const handleChange = makeFieldChange(onChange)

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="block">
          <span className={labelClassName}>
            Tên KH <span className="text-danger" aria-hidden="true">*</span>
          </span>
          <ImeInput
            type="text"
            value={values.customerName}
            onChange={handleChange('customerName')}
            className={fieldClassName}
            placeholder="Tên KH"
            autoComplete="name"
            required
          />
        </label>
        <label className="block">
          <span className={labelClassName}>SĐT</span>
          <ImeInput
            type="tel"
            value={values.customerPhone}
            onChange={handleChange('customerPhone')}
            className={fieldClassName}
            placeholder="SĐT"
            inputMode="tel"
          />
        </label>
      </div>
      <label className="block">
        <span className={labelClassName}>Địa chỉ</span>
        <ImeTextarea
          value={values.deliveryAddress}
          onChange={handleChange('deliveryAddress')}
          rows={2}
          className={textareaClassName}
          placeholder="Địa chỉ giao"
        />
      </label>
    </div>
  )
}

export function OrderScheduleFieldsMobile({ values, onChange }) {
  const dateClassName =
    `${fieldClassName} min-w-0 max-w-full pr-9 tabular-nums`

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="block min-w-0">
          <span className={labelClassName}>Ngày đặt</span>
          <DateDmYField
            value={values.orderDate || ''}
            onChange={(next) => onChange('orderDate', next)}
            className={dateClassName}
          />
        </label>
        <label className="block min-w-0">
          <span className={labelClassName}>Ngày cần</span>
          <DateDmYField
            value={values.deliveryDate || ''}
            onChange={(next) => onChange('deliveryDate', next)}
            className={dateClassName}
          />
        </label>
      </div>
      <label className="block">
        <span className={labelClassName}>Thời gian ship</span>
        <DateDmYField
          value={values.shipDate || ''}
          onChange={(next) => onChange('shipDate', next)}
          className={dateClassName}
        />
        <span className="mt-1 block text-xs text-outline">Tự gợi ý: sau ngày đặt 2 ngày, hoặc trước ngày cần 5 ngày. Xóa trống để không đặt ngày ship.</span>
      </label>
    </div>
  )
}

export function OrderNoteFieldsMobile({ values, onChange }) {
  const handleChange = makeFieldChange(onChange)

  return (
    <label className="block">
      <span className={labelClassName}>Note đơn</span>
      <ImeTextarea
        value={values.note}
        onChange={handleChange('note')}
        rows={2}
        className={textareaClassName}
        placeholder="Note cho cả đơn hàng"
      />
    </label>
  )
}

export function OrderTrackingFieldsMobile({ values, onChange, onTrackingDuplicateChange }) {
  return (
    <div className="grid gap-3">
      <div className="block">
        <span className={labelClassName}>Đơn vị vận chuyển</span>
        <ShippingProviderSelect
          value={values.shippingProvider || ''}
          onChange={(value) => onChange('shippingProvider', value)}
        />
      </div>
      <TrackingCodeField
        value={values.shippingTrackingCode || ''}
        onChange={(next) => onChange('shippingTrackingCode', next)}
        className={fieldClassName}
        labelClassName={labelClassName}
        placeholder="GHN / GHTK…"
        onDuplicateChange={onTrackingDuplicateChange}
      />
    </div>
  )
}

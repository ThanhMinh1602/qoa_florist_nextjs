import { ImeInput, ImeTextarea } from '../../../components/common/ImeTextField'
import DateDmYField from './DateDmYField'
import ShippingProviderSelect from './ShippingProviderSelect'
import TrackingCodeField from './TrackingCodeField'

const fieldClassName =
  'h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none transition-[border-color,box-shadow] placeholder:text-outline/75 hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12'
const textareaClassName = `${fieldClassName} h-auto min-h-20 resize-y py-2.5 leading-relaxed`
const labelClassName = 'mb-1 block text-[13px] font-medium text-on-surface-variant'

function makeFieldChange(onChange) {
  return (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    onChange(field, value)
  }
}

export function OrderCustomerFields({ values, onChange }) {
  const handleChange = makeFieldChange(onChange)

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <label className="block">
        <span className={labelClassName}>
          Tên KH <span className="text-danger" aria-hidden="true">*</span>
        </span>
        <ImeInput
          type="text"
          value={values.customerName}
          onChange={handleChange('customerName')}
          className={fieldClassName}
          placeholder="vd: My, Thu Phương"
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
          placeholder="vd: 0907 155 210"
        />
      </label>
      <label className="block md:col-span-2">
        <span className={labelClassName}>Địa chỉ</span>
        <ImeTextarea
          value={values.deliveryAddress}
          onChange={handleChange('deliveryAddress')}
          rows={2}
          className={textareaClassName}
          placeholder="vd: 14 Lê Hoàng Phái, P.17, Gò Vấp"
        />
      </label>
    </div>
  )
}

export function OrderScheduleFields({ values, onChange }) {
  const handleChange = makeFieldChange(onChange)

  return (
    <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
      <label className="block">
        <span className={labelClassName}>Ngày đặt</span>
        <DateDmYField
          value={values.orderDate || ''}
          onChange={(value) => onChange('orderDate', value)}
          className={fieldClassName}
        />
      </label>
      <label className="block">
        <span className={labelClassName}>Ngày cần</span>
        <DateDmYField
          value={values.deliveryDate || ''}
          onChange={(value) => onChange('deliveryDate', value)}
          className={fieldClassName}
        />
      </label>
      <label className="block">
        <span className={labelClassName}>
          Thời gian ship
        </span>
        <DateDmYField
          value={values.shipDate || ''}
          onChange={(value) => onChange('shipDate', value)}
          className={fieldClassName}
        />
        <span className="mt-1 block text-xs text-outline">Tự gợi ý: sau ngày đặt 2 ngày, hoặc trước ngày cần 5 ngày. Xóa trống để không đặt ngày ship.</span>
      </label>
    </div>
  )
}

export function OrderNoteFields({ values, onChange }) {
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

export function OrderTrackingFields({ values, onChange, excludeOrderId = '', onTrackingDuplicateChange }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="block">
        <span className={labelClassName}>
          Đơn vị vận chuyển
        </span>
        <ShippingProviderSelect
          value={values.shippingProvider || ''}
          onChange={(value) => onChange('shippingProvider', value)}
        />
      </div>
      <TrackingCodeField
        value={values.shippingTrackingCode || ''}
        onChange={(next) => onChange('shippingTrackingCode', next)}
        excludeId={excludeOrderId}
        className={fieldClassName}
        onDuplicateChange={onTrackingDuplicateChange}
      />
    </div>
  )
}

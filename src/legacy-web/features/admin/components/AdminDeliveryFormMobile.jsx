import { ImeInput, ImeTextarea } from '../../../components/common/ImeTextField'
import { normalizeTrackingCode } from '../../../utils/trackingCode'
import DateDmYField from './DateDmYField'
import ShippingProviderSelect from './ShippingProviderSelect'

const fieldClassName =
  'w-full rounded-lg border border-outline-variant/25 px-3 py-2.5 text-[15px] text-on-surface outline-none transition placeholder:text-outline/55 focus:border-primary/40 focus:ring-2 focus:ring-primary/20'

function makeFieldChange(onChange) {
  return (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    onChange(field, value)
  }
}

export function OrderCustomerFieldsMobile({ values, onChange }) {
  const handleChange = makeFieldChange(onChange)

  return (
    <div className="grid gap-2.5">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-on-surface">
            Tên KH <span className="text-primary">*</span>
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
          <span className="mb-1 block text-xs font-medium text-on-surface">SĐT</span>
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
        <span className="mb-1 block text-xs font-medium text-on-surface">Địa chỉ</span>
        <ImeTextarea
          value={values.deliveryAddress}
          onChange={handleChange('deliveryAddress')}
          rows={2}
          className={`${fieldClassName} resize-y leading-snug`}
          placeholder="Địa chỉ giao"
        />
      </label>
    </div>
  )
}

export function OrderScheduleFieldsMobile({ values, onChange }) {
  const dateClassName =
    `${fieldClassName} min-w-0 max-w-full py-2 pl-2.5 pr-8 text-[13px] tabular-nums`

  return (
    <div className="grid gap-2.5">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-on-surface">Ngày đặt</span>
          <DateDmYField
            value={values.orderDate || ''}
            onChange={(next) => onChange('orderDate', next)}
            className={dateClassName}
          />
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-on-surface">Ngày cần</span>
          <DateDmYField
            value={values.deliveryDate || ''}
            onChange={(next) => onChange('deliveryDate', next)}
            className={dateClassName}
          />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-on-surface">Thời gian ship</span>
        <DateDmYField
          value={values.shipDate || ''}
          onChange={(next) => onChange('shipDate', next)}
          className={dateClassName}
        />
        <span className="mt-1 block text-[11px] text-on-surface-variant">Tự tính: sau ngày đặt 2 ngày, hoặc trước ngày cần 5 ngày.</span>
      </label>
    </div>
  )
}

export function OrderNoteFieldsMobile({ values, onChange }) {
  const handleChange = makeFieldChange(onChange)

  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-on-surface">Note đơn</span>
      <ImeTextarea
        value={values.note}
        onChange={handleChange('note')}
        rows={2}
        className={`${fieldClassName} resize-y leading-snug`}
        placeholder="Note cho cả đơn hàng"
      />
    </label>
  )
}

export function OrderTrackingFieldsMobile({ values, onChange }) {
  const handleChange = makeFieldChange(onChange)

  return (
    <div className="grid gap-2.5">
      <div className="block">
        <span className="mb-1 block text-xs font-medium text-on-surface">Đơn vị vận chuyển</span>
        <ShippingProviderSelect
          value={values.shippingProvider || ''}
          onChange={(value) => onChange('shippingProvider', value)}
        />
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-on-surface">Mã vận đơn</span>
        <ImeInput
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          value={values.shippingTrackingCode || ''}
          onChange={handleChange('shippingTrackingCode')}
          onBlur={(event) => {
            const next = normalizeTrackingCode(event.target.value)
            if (next !== (values.shippingTrackingCode || '')) {
              onChange('shippingTrackingCode', next)
            }
          }}
          className={`${fieldClassName} font-mono`}
          placeholder="GHN / GHTK…"
        />
      </label>
    </div>
  )
}

function AdminDeliveryFormMobile({ values, onChange }) {
  return (
    <div className="space-y-3">
      <section className="rounded-xl border border-outline-variant/25 bg-surface-container-lowest p-3 shadow-sm">
        <h4 className="text-xs font-semibold text-on-surface">Khách hàng</h4>
        <div className="mt-2">
          <OrderCustomerFieldsMobile values={values} onChange={onChange} />
        </div>
      </section>
      <section className="rounded-xl border border-outline-variant/25 bg-surface-container-lowest p-3 shadow-sm">
        <h4 className="text-xs font-semibold text-on-surface">Lịch giao</h4>
        <div className="mt-2">
          <OrderScheduleFieldsMobile values={values} onChange={onChange} />
        </div>
      </section>
      <section className="rounded-xl border border-outline-variant/25 bg-surface-container-lowest p-3 shadow-sm">
        <h4 className="text-xs font-semibold text-on-surface">Note đơn</h4>
        <div className="mt-2">
          <OrderNoteFieldsMobile values={values} onChange={onChange} />
        </div>
      </section>
      <section className="rounded-xl border border-outline-variant/25 bg-surface-container-lowest p-3 shadow-sm">
        <h4 className="text-xs font-semibold text-on-surface">Vận đơn</h4>
        <div className="mt-2">
          <OrderTrackingFieldsMobile values={values} onChange={onChange} />
        </div>
      </section>
    </div>
  )
}

export default AdminDeliveryFormMobile

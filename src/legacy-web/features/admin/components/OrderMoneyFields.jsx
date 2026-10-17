import { useState } from 'react'
import { Link } from 'react-router-dom'
import useSWR from 'swr'
import { ImeInput } from '../../../components/common/ImeTextField'
import { fetchAccessoriesApi } from '../../../api/accessoriesApi'
import { swrKeys } from '../../../hooks/swr/keys'
import { formatMoney } from '../../../utils/money'
import { calcOrderMoney } from '../../../utils/orderMoney'
import { sumAddOnItems } from '../../../../lib/order-add-ons'
import MoneyInput from './MoneyInput'

const inputClass =
  'w-full rounded-md border border-outline-variant/25 px-2 py-1.5 text-sm outline-none placeholder:text-outline/55 focus:ring-2 focus:ring-primary/20'

function OrderMoneyFields({ values, onChange, productsTotal = 0, readOnlyPayment = false }) {
  const [selectedAccessoryId, setSelectedAccessoryId] = useState('')
  const { data: accessoryResponse, error: accessoriesError } = useSWR(swrKeys.accessories(true), () => fetchAccessoriesApi(true))
  const accessories = accessoryResponse?.data || []
  const money = calcOrderMoney({
    productsTotal,
    addOnAmount: sumAddOnItems(values.addOnItems),
    deposit: values.deposit,
    shippingFee: values.shippingFee,
    actualShippingFee: values.actualShippingFee,
    incidentalAmount: values.incidentalAmount,
    codOverride: values.codManual ? values.codAmount : undefined,
  })

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-surface-container-low/70 px-2.5 py-1.5 text-xs">
        <span className="text-on-surface-variant">
          SP <strong className="text-on-surface">{formatMoney(money.productsTotal)}</strong>
        </span>
        <span className="text-on-surface-variant">
          Tổng{' '}
          <strong className="text-primary">{formatMoney(money.orderTotal)}</strong>
        </span>
        <span className="text-on-surface-variant">
          Thu app{' '}
          <strong className="text-emerald-800">{formatMoney(money.appReceive)}</strong>
        </span>
      </div>

      <div className="rounded-lg border border-outline-variant/25 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-on-surface">Yêu cầu thêm</span>
          <button
            type="button"
            onClick={() => onChange('addOnItems', [...(values.addOnItems || []), { name: '', amount: '' }])}
            className="rounded-md border border-outline-variant/40 px-2 py-1 text-xs font-medium text-primary hover:bg-surface-container-low"
          >
            + Thêm mục
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select
            value={selectedAccessoryId}
            onChange={(event) => setSelectedAccessoryId(event.target.value)}
            aria-label="Chọn phụ kiện"
            className={`${inputClass} min-w-40 flex-1 bg-surface-container-lowest`}
          >
            <option value="">{accessories.length ? 'Chọn phụ kiện có sẵn...' : 'Chưa có phụ kiện'}</option>
            {accessories.map((item) => <option key={item.id} value={item.id}>{item.name} — {formatMoney(item.price)}</option>)}
          </select>
          <button
            type="button"
            disabled={!selectedAccessoryId}
            onClick={() => {
              const item = accessories.find((entry) => entry.id === selectedAccessoryId)
              if (!item) return
              onChange('addOnItems', [...(values.addOnItems || []), { name: item.name, amount: item.price }])
              setSelectedAccessoryId('')
            }}
            className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-container disabled:opacity-40"
          >
            Thêm phụ kiện
          </button>
          <Link to="/admin/accessories" className="text-xs text-primary underline-offset-2 hover:underline">Quản lý</Link>
        </div>
        {accessoriesError && <p className="mt-1 text-xs text-red-600">Không tải được phụ kiện; vẫn có thể thêm mục thủ công.</p>}
        {(values.addOnItems || []).length === 0 ? (
          <p className="mt-2 text-xs text-on-surface-variant">Chưa có yêu cầu thêm.</p>
        ) : (
          <div className="mt-2 space-y-2">
            {values.addOnItems.map((item, index) => (
              <div key={index} className="flex items-center gap-1.5">
                <ImeInput
                  value={item.name}
                  onChange={(event) => onChange('addOnItems', values.addOnItems.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry))}
                  placeholder="Tên yêu cầu (vd: thiệp viết tay)"
                  aria-label={`Tên yêu cầu thêm ${index + 1}`}
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <MoneyInput
                  value={item.amount}
                  onChange={(amount) => onChange('addOnItems', values.addOnItems.map((entry, i) => i === index ? { ...entry, amount } : entry))}
                  placeholder="Số tiền"
                  aria-label={`Số tiền yêu cầu thêm ${index + 1}`}
                  className={`${inputClass} w-28 shrink-0`}
                />
                <button
                  type="button"
                  onClick={() => onChange('addOnItems', values.addOnItems.filter((_, i) => i !== index))}
                  aria-label={`Xóa yêu cầu thêm ${index + 1}`}
                  className="shrink-0 rounded-md px-1.5 py-1 text-red-600 hover:bg-red-50"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-right text-xs text-on-surface-variant">
          Tổng yêu cầu thêm: <strong className="text-on-surface">{formatMoney(money.addOnAmount)}</strong>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-0.5 block text-[11px] text-on-surface-variant">{readOnlyPayment ? 'Đã thu (sổ quỹ)' : 'Cọc / CK'}</span>
          <MoneyInput
            value={values.deposit}
            onChange={(next) => onChange('deposit', next)}
            disabled={readOnlyPayment}
            placeholder="0"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-0.5 block text-[11px] text-on-surface-variant">Ship báo KH</span>
          <MoneyInput
            value={values.shippingFee}
            onChange={(next) => onChange('shippingFee', next)}
            placeholder="0"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-0.5 block text-[11px] text-on-surface-variant">Ship thực</span>
          <MoneyInput
            value={values.actualShippingFee}
            onChange={(next) => onChange('actualShippingFee', next)}
            placeholder="0"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-0.5 block text-[11px] text-on-surface-variant">Phát sinh</span>
          <MoneyInput
            value={values.incidentalAmount}
            onChange={(next) => onChange('incidentalAmount', next)}
            placeholder="0"
            className={inputClass}
          />
        </label>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-surface-container-low/50 px-2 py-1.5 text-[11px]">
          <div>
            <p className="text-on-surface-variant">Chênh ship</p>
            <p className="font-semibold text-on-surface">{formatMoney(money.shipDiff)}</p>
          </div>
          <div>
            <p className="text-on-surface-variant">Cọc net</p>
            <p className="font-semibold text-on-surface">{formatMoney(money.netDeposit)}</p>
          </div>
        </div>
      </div>

      <label className="block">
        <span className="mb-0.5 flex items-center justify-between text-[11px] text-on-surface-variant">
          <span>COD</span>
          <label className="inline-flex items-center gap-1 font-normal">
            <input
              type="checkbox"
              disabled={readOnlyPayment}
              checked={Boolean(values.codManual)}
              onChange={(e) => {
                onChange('codManual', e.target.checked)
                if (!e.target.checked) onChange('codAmount', '')
              }}
            />
            Sửa tay
          </label>
        </span>
        <MoneyInput
          value={values.codManual ? values.codAmount : money.autoCod}
          disabled={readOnlyPayment}
          onChange={(next) => {
            if (!values.codManual) onChange('codManual', true)
            onChange('codAmount', next)
          }}
          placeholder="Tổng + ship − cọc"
          className={inputClass}
        />
      </label>

      <label className="block">
        <span className="mb-0.5 block text-[11px] text-on-surface-variant">Ghi chú TT</span>
        <ImeInput
          value={values.paymentNote}
          onChange={(e) => onChange('paymentNote', e.target.value)}
          placeholder="vd: Đã ck 300k MB"
          className={inputClass}
        />
      </label>
    </div>
  )
}

export default OrderMoneyFields

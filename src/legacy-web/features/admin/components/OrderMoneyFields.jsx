import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import useSWR, { useSWRConfig } from 'swr'
import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { createAccessoryApi, fetchAccessoriesApi } from '../../../api/accessoriesApi'
import { swrKeys } from '../../../hooks/swr/keys'
import { formatMoney } from '../../../utils/money'
import { calcOrderMoney } from '../../../utils/orderMoney'
import { sumAddOnItems } from '../../../../lib/order-add-ons'
import MoneyInput from './MoneyInput'

const inputClass =
  'w-full rounded-md border border-outline-variant/25 px-2 py-1.5 text-sm outline-none placeholder:text-outline/55 focus:ring-2 focus:ring-primary/20'

function OrderMoneyFields({ values, onChange, productsTotal = 0, readOnlyPayment = false }) {
  const [quickCreateOpen, setQuickCreateOpen] = useState(false)
  const [quickName, setQuickName] = useState('')
  const [quickPrice, setQuickPrice] = useState('')
  const [quickError, setQuickError] = useState('')
  const [quickBusy, setQuickBusy] = useState(false)
  const addOnItemsRef = useRef(values.addOnItems || [])
  addOnItemsRef.current = values.addOnItems || []
  const { mutate } = useSWRConfig()
  const { data: accessoryResponse, error: accessoriesError, isLoading: accessoriesLoading } = useSWR(swrKeys.accessories(true), () => fetchAccessoriesApi(true))
  const accessories = accessoryResponse?.data || []

  async function createQuickAccessory() {
    const name = quickName.trim()
    if (!name || quickPrice === '') {
      setQuickError('Nhập tên và giá phụ kiện.')
      return
    }
    setQuickBusy(true)
    setQuickError('')
    try {
      const response = await createAccessoryApi({ name, price: Number(quickPrice), active: true })
      const item = response.data
      onChange('addOnItems', [...addOnItemsRef.current, { name: item.name, amount: item.price, accessoryId: item.id }])
      setQuickName('')
      setQuickPrice('')
      setQuickCreateOpen(false)
      void Promise.allSettled([mutate(swrKeys.accessories(true)), mutate(swrKeys.accessories())])
    } catch (error) {
      setQuickError(error.message || 'Không thể tạo phụ kiện.')
    } finally {
      setQuickBusy(false)
    }
  }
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

      <section className="min-w-0 rounded-lg border border-outline-variant/25 bg-surface-container-lowest p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-on-surface">Yêu cầu thêm</h3>
          <button
            type="button"
            onClick={() => onChange('addOnItems', [...addOnItemsRef.current, { name: '', amount: '' }])}
            className="inline-flex items-center gap-1 rounded-md border border-outline-variant/40 px-2 py-1 text-xs font-medium text-primary hover:bg-surface-container-low"
          >
            <MaterialIcon name="add" className="text-sm" /> Thêm phụ kiện riêng
          </button>
        </div>

        <div className="mt-2 rounded-lg bg-surface-container-low/70 p-2.5">
          <label htmlFor="order-accessory-select" className="mb-1 block text-[11px] font-semibold text-on-surface-variant">Phụ kiện có sẵn</label>
          <select
            id="order-accessory-select"
            value=""
            onChange={(event) => {
              const accessory = accessories.find((item) => item.id === event.target.value)
              if (accessory) onChange('addOnItems', [...addOnItemsRef.current, { name: accessory.name, amount: accessory.price, accessoryId: accessory.id }])
            }}
            className={`${inputClass} min-w-0 bg-surface-container-lowest`}
          >
            <option value="">{accessoriesLoading ? 'Đang tải phụ kiện...' : accessories.length ? 'Chọn phụ kiện để thêm ngay' : 'Chưa có phụ kiện'}</option>
            {accessories.map((item) => <option key={item.id} value={item.id}>{item.name} — {formatMoney(item.price)}</option>)}
          </select>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="button" onClick={() => { setQuickCreateOpen((open) => !open); setQuickError('') }} aria-expanded={quickCreateOpen} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-primary transition-colors duration-150 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
              <MaterialIcon name={quickCreateOpen ? 'close' : 'add_circle'} className="text-base" />
              {quickCreateOpen ? 'Đóng tạo nhanh' : 'Tạo phụ kiện nhanh'}
            </button>
            <Link to="/admin/accessories" className="inline-flex min-h-8 items-center rounded-lg px-2 text-xs text-on-surface-variant transition-colors duration-150 hover:bg-surface-container-high hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">Quản lý phụ kiện</Link>
          </div>
          {quickCreateOpen && <div className="mt-2 rounded-lg border border-primary/20 bg-surface-container-lowest p-2.5">
            <p className="mb-2 text-xs text-on-surface-variant">Lưu vào danh mục và thêm ngay vào đơn.</p>
            <div className="grid min-w-0 gap-2">
              <ImeInput value={quickName} onChange={(event) => setQuickName(event.target.value)} placeholder="Tên phụ kiện" aria-label="Tên phụ kiện mới" maxLength={120} className={`${inputClass} min-w-0`} />
              <div className="flex min-w-0 gap-2">
                <MoneyInput value={quickPrice} onChange={setQuickPrice} placeholder="Giá bán" aria-label="Giá phụ kiện mới" className={`${inputClass} min-w-0 flex-1`} />
                <button type="button" disabled={quickBusy} onClick={createQuickAccessory} className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-container disabled:opacity-50">{quickBusy ? 'Đang lưu...' : 'Lưu & thêm'}</button>
              </div>
            </div>
            {quickError && <p role="alert" className="mt-1.5 text-xs text-red-600">{quickError}</p>}
          </div>}
          {accessoriesError && <p role="alert" className="mt-1.5 text-xs text-red-600">Không tải được phụ kiện có sẵn.</p>}
        </div>

        {(values.addOnItems || []).length === 0 ? (
          <p className="py-3 text-center text-xs text-on-surface-variant">Chưa có phụ kiện trong đơn.</p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {values.addOnItems.map((item, index) => item.accessoryId ? (
              <div key={index} className="flex min-w-0 items-center gap-2 rounded-lg border border-outline-variant/20 px-2 py-1.5">
                <MaterialIcon name="redeem" className="shrink-0 text-base text-primary" />
                <span className="min-w-0 flex-1 break-words text-xs font-medium text-on-surface">{item.name}</span>
                <strong className="shrink-0 whitespace-nowrap text-xs text-primary">{formatMoney(item.amount)}</strong>
                <button type="button" onClick={() => onChange('addOnItems', values.addOnItems.filter((_, i) => i !== index))} aria-label={`Bỏ ${item.name} khỏi đơn`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-600 hover:bg-red-50"><MaterialIcon name="close" className="text-base" /></button>
              </div>
            ) : (
              <div key={index} className="min-w-0 rounded-lg border border-outline-variant/25 p-2">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-on-surface-variant">Phụ kiện riêng</span>
                  <button type="button" onClick={() => onChange('addOnItems', values.addOnItems.filter((_, i) => i !== index))} aria-label={`Xóa phụ kiện riêng ${index + 1}`} className="flex h-6 w-6 items-center justify-center rounded-md text-red-600 hover:bg-red-50"><MaterialIcon name="close" className="text-base" /></button>
                </div>
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
                  <ImeInput value={item.name} onChange={(event) => onChange('addOnItems', values.addOnItems.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry))} placeholder="Tên phụ kiện" aria-label={`Tên phụ kiện riêng ${index + 1}`} className={`${inputClass} min-w-0`} />
                  <MoneyInput value={item.amount} onChange={(amount) => onChange('addOnItems', values.addOnItems.map((entry, i) => i === index ? { ...entry, amount } : entry))} placeholder="Giá" aria-label={`Giá phụ kiện riêng ${index + 1}`} className={`${inputClass} min-w-0`} />
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-2 flex items-center justify-between border-t border-outline-variant/20 pt-2 text-xs">
          <span className="text-on-surface-variant">Tổng phụ kiện</span>
          <strong className="text-primary">{formatMoney(money.addOnAmount)}</strong>
        </div>
      </section>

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

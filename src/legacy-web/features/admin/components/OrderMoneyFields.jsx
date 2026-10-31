import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import useSWR, { useSWRConfig } from 'swr'
import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import NumericInput from '../../../components/common/NumericInput'
import { createAccessoryApi, fetchAccessoriesApi } from '../../../api/accessoriesApi'
import { swrKeys } from '../../../hooks/swr/keys'
import { formatMoney } from '../../../utils/money'
import { matchesSearch } from '../../../utils/searchText'
import { calcOrderMoney } from '../../../utils/orderMoney'
import { addOnLineTotal, addOnQuantity, sumAddOnItems } from '../../../../lib/order-add-ons'
import { findDuplicateName, nameKey } from '../../../../lib/name-key'
import AdminDropdownSearch, { pickerActiveOptionClass, pickerEmptyClass, pickerOptionClass, pickerTriggerClass } from './AdminDropdownSearch'
import AdminFloatingMenu from './AdminFloatingMenu'
import MoneyInput from './MoneyInput'

const inputClass =
  'w-full rounded-md border border-outline-variant/25 px-2 py-1.5 text-sm outline-none placeholder:text-outline/55 focus:ring-2 focus:ring-primary/20'

function OrderMoneyFields({ values, onChange, productsTotal = 0, readOnlyPayment = false }) {
  const [accessoryMenuOpen, setAccessoryMenuOpen] = useState(false)
  const [accessorySearch, setAccessorySearch] = useState('')
  const [activeAccessoryId, setActiveAccessoryId] = useState(null)
  const accessorySelectRef = useRef(null)
  const accessorySearchRef = useRef(null)
  const accessoryListRef = useRef(null)
  const [quickCreateOpen, setQuickCreateOpen] = useState(false)
  const [quickName, setQuickName] = useState('')
  const [quickPrice, setQuickPrice] = useState('')
  const [quickError, setQuickError] = useState('')
  const [quickBusy, setQuickBusy] = useState(false)
  const addOnItemsRef = useRef(values.addOnItems || [])
  addOnItemsRef.current = values.addOnItems || []
  const { mutate } = useSWRConfig()
  const { data: accessoryResponse, error: accessoriesError, isLoading: accessoriesLoading } = useSWR(swrKeys.accessories(true), () => fetchAccessoriesApi(true))
  const { data: allAccessoryResponse } = useSWR(swrKeys.accessories(), () => fetchAccessoriesApi())
  const accessories = accessoryResponse?.data || []
  const allAccessories = allAccessoryResponse?.data || accessories
  const filteredAccessories = accessories.filter((accessory) => matchesSearch(accessorySearch, accessory.name))
  const activeAccessory = filteredAccessories.find((accessory) => accessory.id === activeAccessoryId) || filteredAccessories[0]

  useEffect(() => {
    if (!accessoryMenuOpen) return undefined
    const frame = window.requestAnimationFrame(() => accessorySearchRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [accessoryMenuOpen])

  useEffect(() => {
    if (accessoryMenuOpen) accessoryListRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [accessoryMenuOpen, activeAccessoryId])

  function handleAccessorySearch(event) {
    const query = event.target.value
    setAccessorySearch(query)
    setActiveAccessoryId(accessories.find((accessory) => matchesSearch(query, accessory.name))?.id ?? null)
  }

  function handleAccessorySearchKeyDown(event) {
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (activeAccessory) addAccessory(activeAccessory)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!filteredAccessories.length) return
      const index = filteredAccessories.findIndex((accessory) => accessory.id === activeAccessoryId)
      const offset = event.key === 'ArrowDown' ? 1 : -1
      const nextIndex = index < 0 ? 0 : (index + offset + filteredAccessories.length) % filteredAccessories.length
      setActiveAccessoryId(filteredAccessories[nextIndex].id)
    }
  }

  function updateAddOn(index, patch) {
    onChange('addOnItems', addOnItemsRef.current.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)))
  }

  function addAccessory(accessory) {
    onChange('addOnItems', [...addOnItemsRef.current, { name: accessory.name, amount: accessory.price, quantity: 1, accessoryId: accessory.id }])
    setAccessoryMenuOpen(false)
  }
  const privateAccessoryErrors = addOnItemsRef.current.map((item, index) => {
    if (item.accessoryId) return null
    const amount = String(item.amount ?? '').trim()
    const duplicate = findDuplicateName(allAccessories, item.name)?.name ||
      addOnItemsRef.current.find((other, otherIndex) => otherIndex !== index && nameKey(other.name) && nameKey(other.name) === nameKey(item.name))?.name
    return {
      name: !String(item.name ?? '').trim(),
      amount: !amount || !Number.isFinite(Number(amount)) || Number(amount) < 0,
      duplicate,
    }
  })
  const hasIncompletePrivateAccessory = privateAccessoryErrors.some((errors) => errors?.name || errors?.amount || errors?.duplicate)
  const duplicateQuickAccessory = findDuplicateName(allAccessories, quickName)

  async function createQuickAccessory() {
    const name = quickName.trim()
    if (!name || quickPrice === '') {
      setQuickError('Nhập tên và giá phụ kiện.')
      return
    }
    if (duplicateQuickAccessory) {
      setQuickError(`Phụ kiện “${duplicateQuickAccessory.name}” đã tồn tại. Hãy chọn trong danh sách có sẵn.`)
      return
    }
    setQuickBusy(true)
    setQuickError('')
    try {
      const response = await createAccessoryApi({ name, price: Number(quickPrice), active: true })
      const item = response.data
      onChange('addOnItems', [...addOnItemsRef.current, { name: item.name, amount: item.price, quantity: 1, accessoryId: item.id }])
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
            disabled={hasIncompletePrivateAccessory}
            onClick={() => {
              if (hasIncompletePrivateAccessory) return
              onChange('addOnItems', [...addOnItemsRef.current, { name: '', amount: '', quantity: 1 }])
            }}
            className="inline-flex items-center gap-1 rounded-md border border-outline-variant/40 px-2 py-1 text-xs font-medium text-primary hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <MaterialIcon name="add" className="text-sm" /> Thêm phụ kiện riêng
          </button>
        </div>
        {hasIncompletePrivateAccessory && <p role="status" aria-live="polite" className="mt-1.5 text-xs text-amber-700">Hoàn tất phụ kiện riêng và xử lý tên trùng trước khi thêm mục mới.</p>}

        <div className="mt-2 rounded-lg bg-surface-container-low/70 p-2.5">
          <span className="mb-1 block text-[11px] font-semibold text-on-surface-variant">Phụ kiện có sẵn</span>
          <div ref={accessorySelectRef}>
            <button
              type="button"
              disabled={accessoriesLoading || accessories.length === 0}
              aria-label="Chọn phụ kiện có sẵn"
              aria-haspopup="menu"
              aria-expanded={accessoryMenuOpen}
              data-open={accessoryMenuOpen}
              onClick={() => {
                if (!accessoryMenuOpen) {
                  setAccessorySearch('')
                  setActiveAccessoryId(accessories[0]?.id ?? null)
                }
                setAccessoryMenuOpen((open) => !open)
              }}
              className={pickerTriggerClass}
            >
              <span className="min-w-0 truncate">{accessoriesLoading ? 'Đang tải phụ kiện...' : accessories.length ? 'Chọn phụ kiện để thêm ngay' : 'Chưa có phụ kiện'}</span>
              <MaterialIcon name={accessoryMenuOpen ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} className="shrink-0 text-lg" />
            </button>
          </div>
          <AdminFloatingMenu open={accessoryMenuOpen} anchorRef={accessorySelectRef} onClose={() => setAccessoryMenuOpen(false)} align="left" matchAnchorWidth maxHeight={320} variant="picker">
            <AdminDropdownSearch
              inputRef={accessorySearchRef}
              value={accessorySearch}
              onChange={handleAccessorySearch}
              onKeyDown={handleAccessorySearchKeyDown}
              placeholder="Tìm phụ kiện..."
              label="Phụ kiện có sẵn"
              count={filteredAccessories.length}
            />
            <div ref={accessoryListRef} className="min-h-0 overflow-y-auto overscroll-contain p-1.5">
            {filteredAccessories.length === 0 && <div className={pickerEmptyClass}><MaterialIcon name="search_off" className="text-xl text-outline" /><span>Không tìm thấy phụ kiện.</span></div>}
            {filteredAccessories.map((accessory) => <button
              key={accessory.id}
              type="button"
              role="menuitem"
              data-active={accessory.id === activeAccessory?.id}
              onMouseEnter={() => setActiveAccessoryId(accessory.id)}
              onClick={() => addAccessory(accessory)}
              className={`${pickerOptionClass} ${accessory.id === activeAccessory?.id ? pickerActiveOptionClass : ''}`}
            >
              <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:flex"><MaterialIcon name="redeem" className="text-lg" /></span>
              <span className="min-w-0 flex-1 break-words text-xs font-semibold text-on-surface">{accessory.name}</span>
              <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums text-xs font-semibold text-primary">{formatMoney(accessory.price)}</span>
            </button>)}
            </div>
          </AdminFloatingMenu>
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
              <ImeInput value={quickName} onDraftChange={(event) => { setQuickName(event.target.value); setQuickError('') }} placeholder="Tên phụ kiện" aria-label="Tên phụ kiện mới" maxLength={120} aria-invalid={Boolean(duplicateQuickAccessory)} className={`${inputClass} min-w-0`} />
              {duplicateQuickAccessory && <p role="alert" className="text-xs text-red-600">Phụ kiện “{duplicateQuickAccessory.name}” đã tồn tại. Hãy chọn trong danh sách có sẵn.</p>}
              <div className="flex min-w-0 gap-2">
                <MoneyInput value={quickPrice} onChange={setQuickPrice} placeholder="Giá bán" aria-label="Giá phụ kiện mới" className={`${inputClass} min-w-0 flex-1`} />
                <button type="button" disabled={quickBusy || Boolean(duplicateQuickAccessory)} onClick={createQuickAccessory} className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-container disabled:opacity-50">{quickBusy ? 'Đang lưu...' : 'Lưu & thêm'}</button>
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
            {values.addOnItems.map((item, index) => {
              const qty = item.quantity === '' || item.quantity == null ? '' : addOnQuantity(item)
              const lineTotal = addOnLineTotal({ ...item, quantity: qty || 1 })
              const quantityInput = (
                <NumericInput
                  autoComplete="off"
                  value={qty}
                  onChange={(raw) => {
                    const digits = raw.replace(/[^\d]/g, '')
                    updateAddOn(index, { quantity: digits === '' ? '' : Math.max(1, Number(digits)) })
                  }}
                  onBlur={() => {
                    if (!item.quantity) updateAddOn(index, { quantity: 1 })
                  }}
                  className={`${inputClass} min-w-0 w-full text-center tabular-nums`}
                  title="Số lượng"
                  placeholder="SL"
                  aria-label={item.accessoryId ? `Số lượng ${item.name}` : `Số lượng phụ kiện riêng ${index + 1}`}
                />
              )
              return item.accessoryId ? (
              <div key={index} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_3.25rem_auto_auto] items-center gap-1.5 rounded-lg border border-outline-variant/20 px-2 py-1.5">
                <MaterialIcon name="redeem" className="shrink-0 text-base text-primary" />
                <span className="min-w-0 break-words text-xs font-medium text-on-surface">{item.name}</span>
                {quantityInput}
                <strong className="shrink-0 whitespace-nowrap text-xs text-primary" title={addOnQuantity(item) > 1 ? `${formatMoney(item.amount)} × ${addOnQuantity(item)}` : undefined}>{formatMoney(lineTotal)}</strong>
                <button type="button" onClick={() => onChange('addOnItems', values.addOnItems.filter((_, i) => i !== index))} aria-label={`Bỏ ${item.name} khỏi đơn`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-600 hover:bg-red-50"><MaterialIcon name="close" className="text-base" /></button>
              </div>
            ) : (
              <div key={index} className="min-w-0 rounded-lg border border-outline-variant/25 p-2">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-on-surface-variant">Phụ kiện riêng</span>
                  <button type="button" onClick={() => onChange('addOnItems', values.addOnItems.filter((_, i) => i !== index))} aria-label={`Xóa phụ kiện riêng ${index + 1}`} className="flex h-6 w-6 items-center justify-center rounded-md text-red-600 hover:bg-red-50"><MaterialIcon name="close" className="text-base" /></button>
                </div>
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_3.25rem_6.5rem] gap-2">
                  <ImeInput value={item.name} onDraftChange={(event) => updateAddOn(index, { name: event.target.value })} placeholder="Tên phụ kiện" aria-label={`Tên phụ kiện riêng ${index + 1}`} aria-invalid={Boolean(privateAccessoryErrors[index]?.name || privateAccessoryErrors[index]?.duplicate)} className={`${inputClass} min-w-0 ${privateAccessoryErrors[index]?.name || privateAccessoryErrors[index]?.duplicate ? 'border-red-300' : ''}`} />
                  {quantityInput}
                  <MoneyInput value={item.amount} onChange={(amount) => updateAddOn(index, { amount })} placeholder="Giá" aria-label={`Giá phụ kiện riêng ${index + 1}`} aria-invalid={privateAccessoryErrors[index]?.amount || undefined} className={`${inputClass} min-w-0 ${privateAccessoryErrors[index]?.amount ? 'border-red-300' : ''}`} />
                </div>
                {addOnQuantity(item) > 1 && Number.isFinite(Number(item.amount)) && (
                  <p className="mt-1 text-right text-[11px] tabular-nums text-on-surface-variant">Thành tiền: <strong className="text-primary">{formatMoney(lineTotal)}</strong></p>
                )}
                {(privateAccessoryErrors[index]?.name || privateAccessoryErrors[index]?.amount || privateAccessoryErrors[index]?.duplicate) && (
                  <p role="status" aria-live="polite" className="mt-1 text-[11px] text-red-600">
                    {privateAccessoryErrors[index]?.duplicate ? `Phụ kiện “${privateAccessoryErrors[index].duplicate}” đã tồn tại.` : privateAccessoryErrors[index]?.name && privateAccessoryErrors[index]?.amount
                      ? 'Nhập tên và giá phụ kiện.'
                      : privateAccessoryErrors[index]?.name ? 'Nhập tên phụ kiện.' : 'Nhập giá hợp lệ.'}
                  </p>
                )}
              </div>
            )
            })}
          </div>
        )}
        <div className="mt-2 flex items-center justify-between border-t border-outline-variant/20 pt-2 text-xs">
          <span className="text-on-surface-variant">Tổng phụ kiện</span>
          <strong className="text-primary">{formatMoney(money.addOnAmount)}</strong>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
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

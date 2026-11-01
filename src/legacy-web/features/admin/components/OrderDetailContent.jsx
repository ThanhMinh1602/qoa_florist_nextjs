import { ImeInput, ImeTextarea } from '../../../components/common/ImeTextField'
import NumericInput from '../../../components/common/NumericInput'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { SHIPPING_PROVIDERS, SHIPPING_STATUS_META } from '../../../constants/customRequestDefaults'
import { ORDER_STATUS_LABELS } from '../../../constants/orderStatus'
import { fetchProductsApi } from '../../../api/productsApi'
import { updateCustomRequestApi, recordOrderPaymentApi } from '../../../api/notificationsApi'
import { useDialog } from '../../../context/DialogContext'
import { toIsoDateInput, formatViDate, formatDeliverySlotDisplay, deliveryTimeSlotOnSave } from '../../../utils/dateFormat'
import { formatMoney, normalizeOrderItems, toDateInputValue } from '../../../utils/money'
import { calcOrderMoney } from '../../../utils/orderMoney'
import { editableAddOnItems, normalizeAddOnItems, sumAddOnItems } from '../../../../lib/order-add-ons'
import { normalizeTrackingCode } from '../../../utils/trackingCode'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { stockConfirmationMessage } from '../../../utils/stockConfirmation'
import MaterialIcon from '../../../components/common/MaterialIcon'
import OrderItemsEditor, { calcItemsSubtotal } from './OrderItemsEditor'
import OrderMoneyFields from './OrderMoneyFields'
import DateDmYField from './DateDmYField'
import ShippingProviderSelect from './ShippingProviderSelect'
import TrackingCodeField from './TrackingCodeField'
import { PAYMENT_STATUS_LABELS } from '../constants/adminNavItems'
import { suggestOrderShipDate } from '../../../../lib/order-ship-date'

function moneyStateFromRequest(request) {
  const items = normalizeOrderItems(request.items)
  const autoCod = calcOrderMoney({
    productsTotal: calcItemsSubtotal(items),
    addOnAmount: sumAddOnItems(editableAddOnItems(request)),
    deposit: request.deposit,
    shippingFee: request.shippingFee,
  }).autoCod
  return {
    addOnItems: editableAddOnItems(request),
    deposit: request.deposit ?? '',
    shippingFee: request.shippingFee ?? '',
    actualShippingFee: request.actualShippingFee ?? '',
    incidentalAmount: request.incidentalAmount ?? '',
    codAmount: request.codAmount ?? '',
    codManual: request.codAmount != null && Number(request.codAmount) !== autoCod,
    paymentNote: request.paymentNote || '',
  }
}

function formStateFromRequest(request) {
  return {
    items: normalizeOrderItems(request.items),
    money: moneyStateFromRequest(request),
    note: request.note || '',
    customerName: request.customerName || '',
    customerPhone: request.customerPhone || '',
    deliveryAddress: request.deliveryAddress || '',
    orderDate: toDateInputValue(request.orderDate || request.createdAt) || '',
    neededDate:
      toIsoDateInput(request.deliveryDate) ||
      toDateInputValue(request.deliveryDate) ||
      '',
    shipDate:
      toDateInputValue(request.shipDate) ||
      toIsoDateInput(request.deliveryTimeSlot) ||
      '',
    shippingProvider: request.shippingProvider || '',
    trackingCode: normalizeTrackingCode(request.shippingTrackingCode),
    monthEndChecked: Boolean(request.monthEndChecked),
  }
}

function displayValue(value) {
  const text = String(value ?? '').trim()
  return text || '—'
}

function shippingProviderLabel(id) {
  if (!id) return '—'
  return SHIPPING_PROVIDERS.find((item) => item.id === id)?.label || id
}

function CardHeading({ icon, title, tone = 'blue', trailing }) {
  const toneClass = {
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    emerald: 'bg-emerald-50 text-emerald-600',
  }[tone]
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/25 pb-3">
      <div className="flex items-center gap-2">
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${toneClass}`}>
          <MaterialIcon name={icon} className="text-lg" />
        </span>
        <h3 className="text-sm font-bold uppercase tracking-wide text-primary">{title}</h3>
      </div>
      {trailing}
    </div>
  )
}

function ViewField({ label, children, tone = 'neutral', className = '' }) {
  const toneClass = {
    neutral: 'border-outline-variant/25 bg-surface-container-low/70',
    rose: 'border-rose-100 bg-rose-50/60',
    sky: 'border-sky-100 bg-sky-50/60',
    brand: 'border-primary/20 bg-primary/5',
  }[tone]
  return (
    <div className={`min-w-0 rounded-xl border p-3 ${toneClass} ${className}`}>
      <p className={`text-[10px] font-bold uppercase tracking-wide ${tone === 'rose' ? 'text-rose-500' : tone === 'sky' ? 'text-sky-600' : tone === 'brand' ? 'text-primary' : 'text-outline'}`}>{label}</p>
      <div className="mt-1 break-words text-sm font-bold text-on-surface">{children}</div>
    </div>
  )
}

const OrderDetailContent = forwardRef(function OrderDetailContent(
  {
    request,
    isEditing,
    onUpdated,
  },
  ref,
) {
  const { confirm } = useDialog()
  const [products, setProducts] = useState([])
  const [items, setItems] = useState(() => normalizeOrderItems(request.items))
  const [money, setMoney] = useState(() => moneyStateFromRequest(request))
  const [note, setNote] = useState(request.note || '')
  const [customerName, setCustomerName] = useState(request.customerName || '')
  const [customerPhone, setCustomerPhone] = useState(request.customerPhone || '')
  const [deliveryAddress, setDeliveryAddress] = useState(request.deliveryAddress || '')
  const [orderDate, setOrderDate] = useState(toDateInputValue(request.orderDate || request.createdAt) || '')
  const [neededDate, setNeededDate] = useState(
    toIsoDateInput(request.deliveryDate) ||
      toDateInputValue(request.deliveryDate) ||
      '',
  )
  const [shipDate, setShipDate] = useState(
    toDateInputValue(request.shipDate) ||
      toIsoDateInput(request.deliveryTimeSlot) ||
      '',
  )
  const effectiveShipDate = shipDate || suggestOrderShipDate(orderDate, neededDate)
  const [shippingProvider, setShippingProvider] = useState(request.shippingProvider || '')
  const [trackingCode, setTrackingCode] = useState(() =>
    normalizeTrackingCode(request.shippingTrackingCode),
  )
  const [trackingDuplicate, setTrackingDuplicate] = useState(false)
  const [monthEndChecked, setMonthEndChecked] = useState(Boolean(request.monthEndChecked))
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentKind, setPaymentKind] = useState('receipt')
  const [isRecordingPayment, setIsRecordingPayment] = useState(false)
  const [copiedField, setCopiedField] = useState('')
  const formRequestId = useRef(request.id)
  const shippingStatus = SHIPPING_STATUS_META[request.shippingStatus || 'pending'] ?? SHIPPING_STATUS_META.pending
  const orderStatus = ORDER_STATUS_LABELS[request.status || 'pending'] ?? ORDER_STATUS_LABELS.pending
  const paymentStatus = PAYMENT_STATUS_LABELS[request.paymentStatus || 'unpaid'] ?? PAYMENT_STATUS_LABELS.unpaid
  const shipSlotLabel = formatDeliverySlotDisplay(request.deliveryTimeSlot)
  const cardMessage = String(request.message || '').trim()
  const cardSender = String(request.senderName || '').trim()
  const cardRecipient = String(request.recipientName || '').trim()
  const deliveryNote = String(request.deliveryNote || '').trim()
  const recipientName = String(request.deliveryRecipientName || '').trim()
  const recipientPhone = String(request.deliveryPhone || '').trim()
  const showRecipientBlock =
    (recipientName && recipientName !== customerName.trim()) ||
    (recipientPhone && recipientPhone !== customerPhone.trim())

  async function copyValue(value, field) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(field)
      window.setTimeout(() => setCopiedField(''), 2000)
    } catch {
      setError('Không thể sao chép. Vui lòng chọn và sao chép thủ công.')
    }
  }

  const productsTotal = useMemo(() => calcItemsSubtotal(items), [items])
  const totals = useMemo(
    () =>
      calcOrderMoney({
        productsTotal,
        addOnAmount: sumAddOnItems(money.addOnItems),
        deposit: money.deposit,
        shippingFee: money.shippingFee,
        actualShippingFee: money.actualShippingFee,
        incidentalAmount: money.incidentalAmount,
        codOverride: money.codManual ? money.codAmount : undefined,
      }),
    [productsTotal, money],
  )

  function applyFormState(next) {
    setItems(next.items)
    setMoney(next.money)
    setNote(next.note)
    setCustomerName(next.customerName)
    setCustomerPhone(next.customerPhone)
    setDeliveryAddress(next.deliveryAddress)
    setOrderDate(next.orderDate)
    setNeededDate(next.neededDate)
    setShipDate(next.shipDate)
    setShippingProvider(next.shippingProvider)
    setTrackingCode(next.trackingCode)
    setMonthEndChecked(next.monthEndChecked)
    setTrackingDuplicate(false)
  }

  function revert() {
    applyFormState(formStateFromRequest(request))
    setError('')
  }

  function changeScheduleDate(field, value) {
    if (field === 'orderDate') setOrderDate(value)
    else setNeededDate(value)
  }

  useEffect(() => {
    fetchProductsApi(true)
      .then((result) => setProducts(result.data || []))
      .catch(() => setProducts([]))
  }, [])

  useEffect(() => {
    const sameOrder = formRequestId.current === request.id
    // Khi đang sửa: chỉ reset form nếu đổi sang đơn khác (tránh ghi đè chỉnh sửa chưa lưu).
    if (isEditing && sameOrder) return
    formRequestId.current = request.id
    applyFormState(formStateFromRequest(request))
    setError('')
  }, [request, isEditing])

  async function handleSaveCommerce() {
    setError('')
    if (trackingDuplicate) {
      setError('Mã vận đơn bị trùng. Vui lòng nhập mã khác trước khi lưu.')
      return null
    }
    setIsSaving(true)
    try {
      const addOnItems = normalizeAddOnItems(money.addOnItems)
      const payload = {
        items,
        addOnItems,
        addOnAmount: totals.addOnAmount,
        deposit: totals.deposit,
        shippingFee: totals.shippingFee,
        actualShippingFee: totals.actualShippingFee,
        incidentalAmount: totals.incidentalAmount,
        ...(money.codManual ? { codAmount: totals.codAmount } : {}),
        paymentNote: money.paymentNote,
        note,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryRecipientName: customerName.trim() || request.deliveryRecipientName,
        deliveryPhone: customerPhone.trim() || request.deliveryPhone,
        deliveryAddress: deliveryAddress.trim(),
        orderDate: orderDate || null,
        shipDate: effectiveShipDate || null,
        deliveryDate: neededDate || '',
        deliveryTimeSlot: deliveryTimeSlotOnSave(request.deliveryTimeSlot, effectiveShipDate),
        shippingProvider,
        shippingTrackingCode: normalizeTrackingCode(trackingCode),
        monthEndChecked,
      }
      let result
      try {
        result = await updateCustomRequestApi(request.id, payload)
      } catch (stockError) {
        if (stockError.code === 'DUPLICATE_TRACKING_CODE') {
          setTrackingDuplicate(true)
          throw stockError
        }
        if (stockError.code !== 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED') throw stockError
        setIsSaving(false)
        const approved = await confirm({
          title: 'Xác nhận trừ kho âm',
          message: stockConfirmationMessage(stockError.shortages, 'lưu đơn'),
          confirmLabel: 'Vẫn lưu',
          cancelLabel: 'Kiểm tra lại',
        })
        if (!approved) return null
        setIsSaving(true)
        result = await updateCustomRequestApi(request.id, { ...payload, confirmNegativeStock: true })
      }
      applyFormState(formStateFromRequest(result.data))
      onUpdated?.(result.data)
      return result.data
    } catch (err) {
      setError(err.message || 'Không thể lưu.')
      return null
    } finally {
      setIsSaving(false)
    }
  }

  async function recordPayment() {
    setError('')
    setIsRecordingPayment(true)
    try {
      const result = await recordOrderPaymentApi(request.id, { kind: paymentKind, amount: Number(paymentAmount), method: 'bank' })
      setPaymentAmount('')
      onUpdated?.(result.data)
    } catch (err) {
      setError(err.message || 'Không ghi được giao dịch.')
    } finally {
      setIsRecordingPayment(false)
    }
  }

  useImperativeHandle(
    ref,
    () => ({
      save: handleSaveCommerce,
      revert,
      get isSaving() {
        return isSaving
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save closes over latest form state
    [isSaving, items, money, note, customerName, customerPhone, deliveryAddress, orderDate, neededDate, shipDate, effectiveShipDate, shippingProvider, trackingCode, trackingDuplicate, monthEndChecked, totals, request],
  )

  return (
    <div className="grid items-start gap-5 lg:grid-cols-12">
      <div className="min-w-0 space-y-5 lg:col-span-5">
      <section className="rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-4 shadow-[0_6px_24px_rgba(74,48,32,0.05)] sm:p-5">
        <CardHeading icon="person" tone="blue" title={customerName.trim() || 'Khách hàng'} trailing={
          <span className="rounded-md bg-surface-container-low px-2 py-1 font-mono text-[11px] font-semibold text-on-surface-variant">#{getInvoiceCode(request)}</span>
        } />
        {isEditing ? (
          <div className="mt-2 grid gap-x-3 gap-y-2 md:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-on-surface">Tên KH</span>
              <ImeInput
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full rounded-xl border border-outline-variant/25 px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-on-surface">SĐT</span>
              <ImeInput
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full rounded-xl border border-outline-variant/25 px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <label className="block text-sm md:col-span-2">
              <span className="mb-1 block font-medium text-on-surface">Địa chỉ</span>
              <ImeTextarea
                rows={2}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full rounded-xl border border-outline-variant/25 px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>
          </div>
        ) : (
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 pb-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-outline">Tên KH</span>
              <p className="max-w-[70%] text-right text-sm font-bold text-on-surface">{displayValue(customerName)}</p>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-outline-variant/20 pb-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-outline">SĐT</span>
              <div className="flex items-center gap-1.5">
                {customerPhone ? <a href={`tel:${customerPhone.replace(/[^\d+]/g, '')}`} className="font-mono font-semibold text-blue-600 hover:underline">{customerPhone}</a> : <span>—</span>}
                {customerPhone ? <button type="button" onClick={() => void copyValue(customerPhone, 'phone')} aria-label="Sao chép số điện thoại" title={copiedField === 'phone' ? 'Đã sao chép' : 'Sao chép SĐT'} className="rounded p-1 text-outline hover:bg-surface-container-low hover:text-on-surface-variant"><MaterialIcon name={copiedField === 'phone' ? 'check' : 'content_copy'} className="text-sm" /></button> : null}
              </div>
            </div>
            {showRecipientBlock ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 pb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-outline">Người nhận</span>
                  <p className="max-w-[70%] text-right text-sm font-bold text-on-surface">{displayValue(recipientName)}</p>
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-outline-variant/20 pb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-outline">SĐT nhận</span>
                  <div className="flex items-center gap-1.5">
                    {recipientPhone ? <a href={`tel:${recipientPhone.replace(/[^\d+]/g, '')}`} className="font-mono font-semibold text-blue-600 hover:underline">{recipientPhone}</a> : <span>—</span>}
                    {recipientPhone ? <button type="button" onClick={() => void copyValue(recipientPhone, 'recipientPhone')} aria-label="Sao chép SĐT người nhận" title={copiedField === 'recipientPhone' ? 'Đã sao chép' : 'Sao chép SĐT nhận'} className="rounded p-1 text-outline hover:bg-surface-container-low hover:text-on-surface-variant"><MaterialIcon name={copiedField === 'recipientPhone' ? 'check' : 'content_copy'} className="text-sm" /></button> : null}
                  </div>
                </div>
              </>
            ) : null}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-outline">Địa chỉ nhận hàng</span>
                {deliveryAddress ? <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(deliveryAddress)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-600 hover:underline"><MaterialIcon name="location_on" className="text-sm" /> Bản đồ</a> : null}
              </div>
              <p className="whitespace-pre-wrap rounded-xl border border-outline-variant/20 bg-surface-container-low p-2.5 text-sm font-medium leading-relaxed text-on-surface-variant">{displayValue(deliveryAddress)}</p>
            </div>
            {deliveryNote ? (
              <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-sky-700">Ghi chú giao hàng</p>
                <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-on-surface">{deliveryNote}</p>
              </div>
            ) : null}
            {cardMessage || cardSender || cardRecipient ? (
              <div className="rounded-xl border border-pink-100 bg-pink-50/50 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-pink-700">Nội dung thiệp</p>
                {cardSender || cardRecipient ? (
                  <p className="mt-1 text-xs font-medium text-on-surface-variant">
                    {cardSender ? `Từ: ${cardSender}` : ''}
                    {cardSender && cardRecipient ? ' · ' : ''}
                    {cardRecipient ? `Đến: ${cardRecipient}` : ''}
                  </p>
                ) : null}
                {cardMessage ? <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-on-surface">{cardMessage}</p> : null}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-4 shadow-[0_6px_24px_rgba(74,48,32,0.05)] sm:p-5">
        <CardHeading icon="local_shipping" tone="amber" title="Lịch & vận đơn" trailing={
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${orderStatus.className}`}>{orderStatus.label}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${shippingStatus.className}`}>{shippingStatus.label}</span>
            {!isEditing ? (
              <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${monthEndChecked ? 'border-primary/20 bg-primary/10 text-primary' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
                {monthEndChecked ? 'Đã check cuối tháng' : 'Chưa check cuối tháng'}
              </span>
            ) : null}
          </div>
        } />
        {isEditing ? (
          <div className="mt-2 grid gap-x-3 gap-y-2 md:grid-cols-2 xl:grid-cols-3">
            <label className="block min-w-0 text-sm">
              <span className="mb-1 block font-medium text-on-surface">Ngày đặt</span>
              <DateDmYField
                value={orderDate}
                onChange={(value) => changeScheduleDate('orderDate', value)}
                className="w-full min-w-0 max-w-full rounded-xl border border-outline-variant/25 px-3 py-2.5 text-sm outline-none [color-scheme:light] focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <label className="block min-w-0 text-sm">
              <span className="mb-1 block font-medium text-rose-700">Ngày cần</span>
              <DateDmYField
                value={neededDate}
                onChange={(value) => changeScheduleDate('neededDate', value)}
                className="w-full min-w-0 max-w-full rounded-xl border border-outline-variant/25 px-3 py-2.5 text-sm text-rose-700 outline-none [color-scheme:light] focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <label className="block min-w-0 text-sm">
              <span className="mb-1 block font-medium text-sky-700">Thời gian ship</span>
              <DateDmYField
                value={effectiveShipDate}
                onChange={setShipDate}
                className="w-full min-w-0 max-w-full rounded-xl border border-outline-variant/25 px-3 py-2.5 text-sm text-sky-700 outline-none [color-scheme:light] focus:ring-2 focus:ring-primary/20"
              />
              <span className="mt-1 block text-[10px] text-on-surface-variant">Xóa ngày ship để tính lại theo ngày đặt/ngày cần.</span>
            </label>
            <div className="block text-sm">
              <span className="mb-1 block font-medium text-on-surface">Đơn vị vận chuyển</span>
              <ShippingProviderSelect
                value={shippingProvider}
                onChange={setShippingProvider}
              />
            </div>
            <div className="block text-sm md:col-span-2">
              <TrackingCodeField
                value={trackingCode}
                onChange={setTrackingCode}
                excludeId={request.id}
                onDuplicateChange={setTrackingDuplicate}
                className="w-full rounded-xl border border-outline-variant/25 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                labelClassName="mb-1 block font-medium text-on-surface"
                placeholder="vd: 148143415811"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-on-surface md:col-span-2 xl:col-span-3">
              <input
                type="checkbox"
                checked={monthEndChecked}
                onChange={(e) => setMonthEndChecked(e.target.checked)}
                className="h-4 w-4 rounded border-outline-variant"
              />
              Check cuối tháng
            </label>
          </div>
        ) : (
          <div className="mt-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <ViewField label="Ngày đặt">{displayValue(formatViDate(orderDate))}</ViewField>
              <ViewField label="Ngày cần" tone="rose"><span className="text-rose-600">{displayValue(formatViDate(neededDate))}</span></ViewField>
              <ViewField label="Thời gian ship" tone="sky">
                <span className="text-sky-700">{displayValue(formatViDate(effectiveShipDate || shipDate))}</span>
                {shipSlotLabel ? <p className="mt-0.5 text-xs font-medium text-sky-700/80">{shipSlotLabel}</p> : null}
              </ViewField>
              <ViewField label="Đơn vị vận chuyển">{shippingProviderLabel(shippingProvider)}</ViewField>
            </div>
            <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-outline-variant/30 p-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-outline">Mã vận đơn</p>
                <p className="mt-0.5 break-all font-mono text-sm font-bold text-on-surface">{displayValue(trackingCode)}</p>
              </div>
              {trackingCode ? <button type="button" onClick={() => void copyValue(trackingCode, 'tracking')} className="shrink-0 rounded-md bg-surface-container-low px-2.5 py-1 text-xs font-semibold text-on-surface-variant hover:bg-surface-container">{copiedField === 'tracking' ? 'Đã sao chép' : 'Sao chép'}</button> : null}
            </div>
          </div>
        )}
      </section>
      </div>

      <div className="min-w-0 space-y-5 lg:col-span-7">
        <section className="min-w-0 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-4 shadow-[0_6px_24px_rgba(74,48,32,0.05)] sm:p-5">
          <CardHeading icon="shopping_bag" tone="emerald" title="Sản phẩm" trailing={!isEditing ? (
            <span className="rounded bg-surface-container-low px-2 py-0.5 text-xs font-semibold text-secondary">{items.length} mặt hàng</span>
          ) : null} />
          <div className="mt-4">
            {isEditing ? (
              <OrderItemsEditor products={products} items={items} onChange={setItems} />
            ) : items.length === 0 ? (
              <p className="text-sm text-on-surface-variant">—</p>
            ) : (
              <ul className="space-y-2">
                {items.map((item, index) => {
                  const qty = Number(item.quantity) || 1
                  const unitPrice = Number(item.unitPrice) || 0
                  const lineTotal = unitPrice * qty
                  return (
                  <li key={`${item.productId || item.productName}-${index}`} className="rounded-xl border border-outline-variant/20 bg-surface-container-low/60 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pink-100 text-pink-600 ring-4 ring-pink-50">
                          <MaterialIcon name="local_florist" className="text-xl" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-base font-bold text-on-surface">{displayValue(item.productName)}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                            <span className="rounded bg-surface-container px-1.5 py-0.5 font-bold text-on-surface-variant">SL: {qty}</span>
                            {item.color ? <span className="rounded bg-surface-container px-1.5 py-0.5">{item.color}</span> : null}
                            <span className="tabular-nums text-outline">Đơn giá {formatMoney(unitPrice)}</span>
                          </p>
                          {item.note ? (
                            <p className="mt-1.5 whitespace-pre-wrap text-xs font-medium leading-relaxed text-on-surface-variant">
                              Ghi chú: {item.note}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-base font-extrabold tabular-nums text-on-surface">{formatMoney(lineTotal)}</p>
                        <p className="text-[11px] text-outline">Thành tiền</p>
                      </div>
                    </div>
                  </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-4 shadow-[0_6px_24px_rgba(74,48,32,0.05)] sm:p-5">
          <CardHeading icon="payments" tone="emerald" title="Tiền đơn & ghi chú" trailing={!isEditing ? (
            <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">Tổng {formatMoney(totals.orderTotal)}</span>
          ) : null} />
          {isEditing ? (
            <div className="mt-2 space-y-3">
              <OrderMoneyFields
                values={money}
                onChange={(field, value) => setMoney((prev) => ({ ...prev, [field]: value }))}
                productsTotal={productsTotal}
              />
              <p className="text-xs text-on-surface-variant">Đã thu theo sổ quỹ: {formatMoney(request.paidAmount || 0)}. Sửa Cọc / CK không thay đổi giao dịch đã ghi; dùng mục Ghi thu / hoàn tiền để cập nhật số đã thu.</p>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-on-surface">Note đơn</span>
                <ImeTextarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant/25 px-3 py-2.5 outline-none focus:ring-2 focus:ring-secondary/20"
                />
              </label>
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                <ViewField label="SP">{formatMoney(totals.productsTotal)}</ViewField>
                <ViewField label="Tổng đơn" tone="brand">
                  <span className="text-base font-extrabold text-primary">{formatMoney(totals.orderTotal)}</span>
                </ViewField>
                <ViewField label="Yêu cầu thêm">
                  <span>{formatMoney(totals.addOnAmount)}</span>
                  {editableAddOnItems(request).map((extra, index) => {
                    const qty = Math.max(1, Number(extra.quantity) || 1)
                    const lineTotal = (Number(extra.amount) || 0) * qty
                    return (
                      <p key={`${extra.name}-${index}`} className="mt-0.5 break-words text-[10px] font-medium text-outline">
                        {extra.name}{qty > 1 ? ` ×${qty}` : ''}: {formatMoney(lineTotal)}
                      </p>
                    )
                  })}
                </ViewField>
                <ViewField label="Cọc / CK">{formatMoney(totals.deposit)}</ViewField>
                <ViewField label="Đã thu sổ quỹ">{formatMoney(request.paidAmount || 0)}</ViewField>
                <ViewField label="Thanh toán">
                  <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${paymentStatus.className}`}>
                    {paymentStatus.label}
                  </span>
                </ViewField>
                <ViewField label="Ship báo KH">{formatMoney(totals.shippingFee)}</ViewField>
                <ViewField label="Ship thực">{formatMoney(totals.actualShippingFee)}</ViewField>
                <ViewField label="Phát sinh">{formatMoney(totals.incidentalAmount)}</ViewField>
                <ViewField label="COD">{formatMoney(totals.codAmount)}</ViewField>
              </div>
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50/40 p-3.5">
                <MaterialIcon name="mail" className="mt-0.5 text-lg text-amber-500" />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Note đơn</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-amber-950">{displayValue(note)}</p>
                </div>
              </div>
              {money.paymentNote ? (
                <div className="mt-3 rounded-xl border border-outline-variant/30 bg-surface-container-low p-3 text-sm text-on-surface-variant"><span className="font-bold">Ghi chú thanh toán: </span><span className="whitespace-pre-wrap">{money.paymentNote}</span></div>
              ) : null}
              {!request.canceledAt ? (
                <div className="mt-5 border-t border-outline-variant/20 pt-4">
                  <h5 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Ghi thu / hoàn tiền</h5>
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <select value={paymentKind} onChange={(event) => setPaymentKind(event.target.value)} aria-label="Loại giao dịch" className="w-full rounded-lg border border-outline-variant/30 bg-white px-3 py-2 text-xs font-semibold text-on-surface-variant outline-none focus:ring-2 focus:ring-primary/20 sm:w-36">
                      <option value="receipt">Thu tiền</option><option value="refund">Hoàn tiền</option>
                    </select>
                    <NumericInput value={paymentAmount} onChange={setPaymentAmount} aria-label="Số tiền VND" placeholder="Số tiền VND" className="min-w-32 flex-1 rounded-lg border border-outline-variant/30 bg-white px-3 py-2 text-xs text-on-surface outline-none focus:ring-2 focus:ring-primary/20" />
                    <button type="button" disabled={isRecordingPayment || !Number(paymentAmount)} onClick={recordPayment} className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-on-primary transition hover:bg-primary-container disabled:opacity-50">{isRecordingPayment ? 'Đang ghi…' : 'Ghi giao dịch'}</button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      {error ? <p className="text-sm text-red-600 lg:col-span-12">{error}</p> : null}
    </div>
  )
})

export default OrderDetailContent

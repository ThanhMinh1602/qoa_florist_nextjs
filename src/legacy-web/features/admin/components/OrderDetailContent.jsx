import { ImeInput, ImeTextarea } from '../../../components/common/ImeTextField'
import NumericInput from '../../../components/common/NumericInput'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { SHIPPING_PROVIDERS } from '../../../constants/customRequestDefaults'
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
import { Card, MoneyText, StatusBadge } from '../../../components/ui'
import OrderItemsEditor, { calcItemsSubtotal } from './OrderItemsEditor'
import OrderMoneyFields from './OrderMoneyFields'
import DateDmYField from './DateDmYField'
import ShippingProviderSelect from './ShippingProviderSelect'
import TrackingCodeField from './TrackingCodeField'
import VtpTimeline from './VtpTimeline' // VTP-INSERT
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

function CardHeading({ icon, title, trailing }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
          <MaterialIcon name={icon} className="text-lg" />
        </span>
        <h3 className="truncate text-[15px] font-semibold text-on-surface">{title}</h3>
      </div>
      {trailing}
    </div>
  )
}

function ViewField({ label, children, tone = 'neutral', className = '' }) {
  const toneClass = {
    neutral: 'border-line bg-surface-container-low',
    rose: 'border-rose/20 bg-rose-soft',
    sky: 'border-info/20 bg-info-soft',
    brand: 'border-primary/20 bg-primary/5',
    danger: 'border-danger/20 bg-danger-soft',
  }[tone]
  const labelClass = {
    neutral: 'text-on-surface-variant',
    rose: 'text-rose',
    sky: 'text-info',
    brand: 'text-primary',
    danger: 'text-danger',
  }[tone]
  return (
    <div className={`min-w-0 rounded-xl border p-3 ${toneClass} ${className}`}>
      <p className={`text-[13px] font-medium ${labelClass}`}>{label}</p>
      <div className="mt-1 break-words text-sm font-semibold tabular-nums text-on-surface">{children}</div>
    </div>
  )
}

const OrderDetailContent = forwardRef(function OrderDetailContent(
  {
    request,
    isEditing,
    onUpdated,
    compact = false,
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
  const [shipDateEdited, setShipDateEdited] = useState(false)
  const effectiveShipDate = shipDateEdited ? shipDate : shipDate || suggestOrderShipDate(orderDate, neededDate)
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
    setShipDateEdited(false)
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
    <div className={compact ? 'grid gap-4' : 'grid items-start gap-4 lg:grid-cols-12'}>
      <div className={compact ? 'min-w-0 space-y-4' : 'min-w-0 space-y-4 lg:col-span-5'}>
      <Card>
        <CardHeading icon="person" title={customerName.trim() || 'Khách hàng'} trailing={
          <span className="rounded-md bg-surface-container-low px-2 py-1 font-mono text-xs font-semibold text-on-surface-variant">#{getInvoiceCode(request)}</span>
        } />
        {isEditing ? (
          <div className="mt-2 grid gap-x-3 gap-y-2 md:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Tên KH</span>
              <ImeInput
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">SĐT</span>
              <ImeInput
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
              />
            </label>
            <label className="block text-sm md:col-span-2">
              <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Địa chỉ</span>
              <ImeTextarea
                rows={2}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
              />
            </label>
          </div>
        ) : (
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-2">
              <span className="text-[13px] font-medium text-on-surface-variant">Tên KH</span>
              <p className="max-w-[70%] text-right text-sm font-semibold text-on-surface">{displayValue(customerName)}</p>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <span className="text-[13px] font-medium text-on-surface-variant">SĐT</span>
              <div className="flex items-center gap-1.5">
                {customerPhone ? <a href={`tel:${customerPhone.replace(/[^\d+]/g, '')}`} className="font-mono font-semibold text-info hover:underline">{customerPhone}</a> : <span>—</span>}
                {customerPhone ? <button type="button" onClick={() => void copyValue(customerPhone, 'phone')} aria-label="Sao chép số điện thoại" title={copiedField === 'phone' ? 'Đã sao chép' : 'Sao chép SĐT'} className="flex h-9 w-9 items-center justify-center rounded-lg text-outline hover:bg-surface-container-low hover:text-on-surface-variant"><MaterialIcon name={copiedField === 'phone' ? 'check' : 'content_copy'} className="text-sm" /></button> : null}
              </div>
            </div>
            {showRecipientBlock ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-line pb-2">
                  <span className="text-[13px] font-medium text-on-surface-variant">Người nhận</span>
                  <p className="max-w-[70%] text-right text-sm font-bold text-on-surface">{displayValue(recipientName)}</p>
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
                  <span className="text-[13px] font-medium text-on-surface-variant">SĐT nhận</span>
                  <div className="flex items-center gap-1.5">
                    {recipientPhone ? <a href={`tel:${recipientPhone.replace(/[^\d+]/g, '')}`} className="font-mono font-semibold text-info hover:underline">{recipientPhone}</a> : <span>—</span>}
                    {recipientPhone ? <button type="button" onClick={() => void copyValue(recipientPhone, 'recipientPhone')} aria-label="Sao chép SĐT người nhận" title={copiedField === 'recipientPhone' ? 'Đã sao chép' : 'Sao chép SĐT nhận'} className="flex h-9 w-9 items-center justify-center rounded-lg text-outline hover:bg-surface-container-low hover:text-on-surface-variant"><MaterialIcon name={copiedField === 'recipientPhone' ? 'check' : 'content_copy'} className="text-sm" /></button> : null}
                  </div>
                </div>
              </>
            ) : null}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-on-surface-variant">Địa chỉ nhận hàng</span>
                {deliveryAddress ? <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(deliveryAddress)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-success hover:underline"><MaterialIcon name="location_on" className="text-sm" /> Bản đồ</a> : null}
              </div>
              <p className="whitespace-pre-wrap rounded-xl border border-line bg-surface-container-low p-3 text-sm leading-relaxed text-on-surface">{displayValue(deliveryAddress)}</p>
            </div>
            {deliveryNote ? (
              <div className="rounded-xl border border-info/20 bg-info-soft p-3">
                <p className="text-[13px] font-medium text-info">Ghi chú giao hàng</p>
                <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-on-surface">{deliveryNote}</p>
              </div>
            ) : null}
            {cardMessage || cardSender || cardRecipient ? (
              <div className="rounded-xl border border-rose/20 bg-rose-soft p-3">
                <p className="text-[13px] font-medium text-rose">Nội dung thiệp</p>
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
      </Card>

      <Card>
        <CardHeading icon="local_shipping" title="Lịch & vận đơn" trailing={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge kind="order" value={request.status || 'pending'} />
            <StatusBadge kind="shipping" value={request.shippingStatus || 'pending'} />
            {!isEditing ? (
              <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${monthEndChecked ? 'border-success/20 bg-success-soft text-success' : 'border-warning/20 bg-warning-soft text-warning'}`}>
                {monthEndChecked ? 'Đã check cuối tháng' : 'Chưa check cuối tháng'}
              </span>
            ) : null}
          </div>
        } />
        {isEditing ? (
          <div className="mt-2 grid gap-x-3 gap-y-2 md:grid-cols-2 xl:grid-cols-3">
            <label className="block min-w-0 text-sm">
              <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Ngày đặt</span>
              <DateDmYField
                value={orderDate}
                onChange={(value) => changeScheduleDate('orderDate', value)}
                className="w-full min-w-0 max-w-full h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm outline-none [color-scheme:light] focus:border-primary focus:ring-[3px] focus:ring-primary/12"
              />
            </label>
            <label className="block min-w-0 text-sm">
              <span className="mb-1 block font-medium text-on-surface-variant">Ngày cần</span>
              <DateDmYField
                value={neededDate}
                onChange={(value) => changeScheduleDate('neededDate', value)}
                className="w-full min-w-0 max-w-full h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm outline-none [color-scheme:light] focus:border-primary focus:ring-[3px] focus:ring-primary/12"
              />
            </label>
            <label className="block min-w-0 text-sm">
              <span className="mb-1 block font-medium text-on-surface-variant">Thời gian ship</span>
              <DateDmYField
                value={effectiveShipDate}
                onChange={(value) => {
                  setShipDateEdited(true)
                  setShipDate(value)
                }}
                className="w-full min-w-0 max-w-full h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm outline-none [color-scheme:light] focus:border-primary focus:ring-[3px] focus:ring-primary/12"
              />
              <span className="mt-1 block text-xs text-outline">Để trống nếu chưa có ngày ship.</span>
            </label>
            <div className="block text-sm">
              <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Đơn vị vận chuyển</span>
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
                className="w-full h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
                labelClassName="mb-1 block text-[13px] font-medium text-on-surface-variant"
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
              <ViewField label="Ngày cần" tone="rose"><span className="text-rose">{displayValue(formatViDate(neededDate))}</span></ViewField>
              <ViewField label="Thời gian ship" tone="sky">
                <span className="text-info">{displayValue(formatViDate(effectiveShipDate || shipDate))}</span>
                {shipSlotLabel ? <p className="mt-0.5 text-xs font-medium text-info/80">{shipSlotLabel}</p> : null}
              </ViewField>
              <ViewField label="Đơn vị vận chuyển">{shippingProviderLabel(shippingProvider)}</ViewField>
            </div>
            <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-line p-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-on-surface-variant">Mã vận đơn</p>
                <p className="mt-0.5 break-all font-mono text-sm font-semibold text-on-surface">{displayValue(trackingCode)}</p>
              </div>
              {trackingCode ? <button type="button" onClick={() => void copyValue(trackingCode, 'tracking')} className="shrink-0 inline-flex min-h-9 items-center rounded-lg bg-surface-container-low px-3 text-[13px] font-semibold text-on-surface-variant hover:bg-surface-container">{copiedField === 'tracking' ? 'Đã sao chép' : 'Sao chép'}</button> : null}
            </div>
          </div>
        )}
        {/* VTP-INSERT: hành trình Viettel Post (cả khi xem lẫn khi sửa) */}
        <div className="mt-4 empty:hidden">
          <VtpTimeline orderId={request.id} trackingCode={request.shippingTrackingCode} />
        </div>
      </Card>
      </div>

      <div className={compact ? 'min-w-0 space-y-4' : 'min-w-0 space-y-4 lg:col-span-7'}>
        <Card className="min-w-0">
          <CardHeading icon="shopping_bag" title="Sản phẩm" trailing={!isEditing ? (
            <span className="rounded-md bg-surface-container-low px-2 py-0.5 text-[13px] font-medium text-on-surface-variant">{items.length} mặt hàng</span>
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
                  <li key={`${item.productId || item.productName}-${index}`} className="rounded-xl border border-line bg-surface-container-low p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-soft text-rose">
                          <MaterialIcon name="local_florist" className="text-xl" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-[15px] font-semibold text-on-surface">{displayValue(item.productName)}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                            <span className="rounded-md bg-surface-container px-1.5 py-0.5 font-semibold text-on-surface-variant">SL: {qty}</span>
                            {item.color ? <span className="rounded-md bg-surface-container px-1.5 py-0.5">{item.color}</span> : null}
                            <span className="tabular-nums text-outline">Đơn giá <MoneyText value={unitPrice} /></span>
                          </p>
                          {item.note ? (
                            <p className="mt-1.5 whitespace-pre-wrap text-xs font-medium leading-relaxed text-on-surface-variant">
                              Ghi chú: {item.note}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[15px] font-semibold tabular-nums text-on-surface"><MoneyText value={lineTotal} /></p>
                        <p className="text-xs text-outline">Thành tiền</p>
                      </div>
                    </div>
                  </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Card>

        <Card className="min-w-0">
          <CardHeading icon="payments" title="Tiền đơn & ghi chú" trailing={!isEditing ? (
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[13px] font-semibold text-primary">Tổng <MoneyText value={totals.orderTotal} /></span>
          ) : null} />
          {isEditing ? (
            <div className="mt-2 space-y-3">
              <OrderMoneyFields
                values={money}
                onChange={(field, value) => setMoney((prev) => ({ ...prev, [field]: value }))}
                productsTotal={productsTotal}
              />
              <p className="text-xs text-on-surface-variant">Đã thu theo sổ quỹ: <MoneyText value={request.paidAmount || 0} />. Sửa Cọc / CK không thay đổi giao dịch đã ghi; dùng mục Ghi thu / hoàn tiền để cập nhật số đã thu.</p>
              <label className="block text-sm">
                <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Note đơn</span>
                <ImeTextarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
                />
              </label>
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                <ViewField label="SP"><MoneyText value={totals.productsTotal} /></ViewField>
                <ViewField label="Tổng đơn" tone="brand">
                  <span className="text-base font-bold text-primary"><MoneyText value={totals.orderTotal} /></span>
                </ViewField>
                <ViewField label="Yêu cầu thêm">
                  <MoneyText value={totals.addOnAmount} />
                  {editableAddOnItems(request).map((extra, index) => {
                    const qty = Math.max(1, Number(extra.quantity) || 1)
                    const lineTotal = (Number(extra.amount) || 0) * qty
                    return (
                      <p key={`${extra.name}-${index}`} className="mt-0.5 break-words text-xs text-outline">
                        {extra.name}{qty > 1 ? ` ×${qty}` : ''}: {formatMoney(lineTotal)}
                      </p>
                    )
                  })}
                </ViewField>
                <ViewField label="Cọc / CK"><MoneyText value={totals.deposit} /></ViewField>
                <ViewField label="Đã thu sổ quỹ"><MoneyText value={request.paidAmount || 0} /></ViewField>
                <ViewField label="Thanh toán">
                  <StatusBadge kind="payment" value={request.paymentStatus || 'unpaid'} />
                </ViewField>
                <ViewField label="Ship báo KH"><MoneyText value={totals.shippingFee} /></ViewField>
                <ViewField label="Ship thực"><MoneyText value={totals.actualShippingFee} /></ViewField>
                <ViewField label="Phát sinh"><MoneyText value={totals.incidentalAmount} /></ViewField>
                {totals.codAmount < 0 ? (
                  <ViewField label="Hoàn khách" tone="danger"><MoneyText value={totals.codAmount} /></ViewField>
                ) : (
                  <ViewField label="COD"><MoneyText value={totals.codAmount} /></ViewField>
                )}
              </div>
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-warning/20 bg-warning-soft p-3.5">
                <MaterialIcon name="mail" className="mt-0.5 text-lg text-warning" />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-warning">Note đơn</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-on-surface">{displayValue(note)}</p>
                </div>
              </div>
              {money.paymentNote ? (
                <div className="mt-3 rounded-xl border border-line bg-surface-container-low p-3 text-sm text-on-surface-variant"><span className="font-semibold">Ghi chú thanh toán: </span><span className="whitespace-pre-wrap">{money.paymentNote}</span></div>
              ) : null}
              {request.status !== 'cancelled' ? (
                <div className="mt-5 border-t border-line pt-4">
                  <h5 className="text-[15px] font-semibold text-on-surface">Ghi thu / hoàn tiền</h5>
                  <p className="mt-0.5 text-xs text-on-surface-variant">Khoản thu cộng vào Cọc + CK (Ny nhận), khoản hoàn trừ ra; COD tự tính lại nếu chưa nhập tay.</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <select value={paymentKind} onChange={(event) => setPaymentKind(event.target.value)} aria-label="Loại giao dịch" className="w-full rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-on-surface-variant outline-none focus:ring-2 focus:ring-primary/20 sm:w-36">
                      <option value="receipt">Thu tiền</option><option value="refund">Hoàn tiền</option>
                    </select>
                    <NumericInput value={paymentAmount} onChange={setPaymentAmount} aria-label="Số tiền VND" placeholder="Số tiền VND" className="min-w-32 flex-1 rounded-lg border border-line bg-white px-3 py-2 text-xs text-on-surface outline-none focus:ring-2 focus:ring-primary/20" />
                    <button type="button" disabled={isRecordingPayment || !Number(paymentAmount)} onClick={recordPayment} className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition hover:bg-primary-container disabled:opacity-50">{isRecordingPayment ? 'Đang ghi…' : 'Ghi giao dịch'}</button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </Card>
      </div>

      {error ? <p className="text-sm text-danger lg:col-span-12" role="alert">{error}</p> : null}
    </div>
  )
})

export default OrderDetailContent

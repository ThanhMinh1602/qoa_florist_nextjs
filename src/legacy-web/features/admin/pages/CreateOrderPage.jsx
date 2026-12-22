import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'
import { fetchCustomRequestByIdApi } from '../../../api/notificationsApi'
import { submitCustomRequestApi } from '../../../api/customRequestsApi'
import { fetchProductsApi } from '../../../api/productsApi'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Card, CardHeader, useToast } from '../../../components/ui'
import { DEFAULT_DELIVERY_STEP, DEFAULT_SHIPPING_PROVIDER, EMPTY_ORDER_MONEY } from '../../../constants/customRequestDefaults'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { durations, easings } from '../../../lib/motion'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { calcOrderMoney } from '../../../utils/orderMoney'
import { stockConfirmationMessage } from '../../../utils/stockConfirmation'
import { normalizeTrackingCode } from '../../../utils/trackingCode'
import { normalizeAddOnItems, sumAddOnItems } from '../../../../lib/order-add-ons'
import { suggestOrderShipDate } from '../../../../lib/order-ship-date'
import { OrderCustomerFields, OrderNoteFields, OrderScheduleFields, OrderTrackingFields } from '../components/AdminDeliveryForm'
import AdminMobileOverlayShell from '../components/AdminMobileOverlayShell'
import CreateOrderSuccess from '../components/CreateOrderSuccess'
import OrderItemsEditor, { calcItemsSubtotal } from '../components/OrderItemsEditor'
import OrderMoneyFields from '../components/OrderMoneyFields'
import QuickFillOrderButton from '../components/QuickFillOrderButton'
import VtpBookingDialog from '../components/VtpBookingDialog'
import { useConfirmModal } from '../components/orders/ConfirmModal'
import OrderSummary, { SummaryBarActions, summaryHints } from '../components/orders/OrderSummary'
import { todayIso } from '../components/orders/orderMeta'
import CreateOrderMobileView from '../mobile/CreateOrderMobileView'

const FORM_ID = 'admin-create-order'

/** Khối vào trang lần lượt (một lần duy nhất khi mở trang). */
function Reveal({ index, children }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: durations.slow, ease: easings.emphasized, delay: index * 0.05 }}>
      {children}
    </motion.div>
  )
}

function CreateOrderPage() {
  const toast = useToast()
  const { confirm, confirmDialog } = useConfirmModal()
  const [searchParams] = useSearchParams()
  const isLgUp = useIsLgUp()

  // Prefill từ trang Khách hàng: /admin/orders/new?phone=…&name=…
  const [deliveryData, setDeliveryData] = useState(() => ({
    ...DEFAULT_DELIVERY_STEP,
    orderDate: todayIso(),
    shippingProvider: DEFAULT_SHIPPING_PROVIDER,
    customerName: (searchParams.get('name') || '').trim(),
    customerPhone: (searchParams.get('phone') || '').trim(),
  }))
  const [products, setProducts] = useState([])
  const [items, setItems] = useState([])
  const [money, setMoney] = useState(EMPTY_ORDER_MONEY)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitIntent, setSubmitIntent] = useState('save')
  const [savedRequest, setSavedRequest] = useState(null)
  const [trackingDuplicate, setTrackingDuplicate] = useState(false)
  const [vtpOpen, setVtpOpen] = useState(false)
  // Người dùng đã tự sửa ngày ship (kể cả xóa trống) thì không tự điền lại gợi ý.
  const [shipDateEdited, setShipDateEdited] = useState(false)
  const idempotencyKey = useRef(crypto.randomUUID())

  const handleTrackingDuplicateChange = useCallback((hasDuplicate) => setTrackingDuplicate(Boolean(hasDuplicate)), [])

  const productsTotal = useMemo(() => calcItemsSubtotal(items), [items])
  const effectiveShipDate = shipDateEdited ? deliveryData.shipDate : deliveryData.shipDate || suggestOrderShipDate(deliveryData.orderDate, deliveryData.deliveryDate)
  const scheduleData = useMemo(() => ({ ...deliveryData, shipDate: effectiveShipDate }), [deliveryData, effectiveShipDate])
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
  const hints = summaryHints({ customerName: deliveryData.customerName, itemCount: items.length, trackingDuplicate })

  useEffect(() => {
    fetchProductsApi(true)
      .then((result) => setProducts(result.data || []))
      .catch(() => setProducts([]))
  }, [])

  const handleDeliveryChange = useCallback((field, value) => {
    setError('')
    if (field === 'shipDate') setShipDateEdited(true)
    setDeliveryData((previous) => ({ ...previous, [field]: value }))
  }, [])

  const handleMoneyChange = useCallback((field, value) => {
    setError('')
    setMoney((previous) => ({ ...previous, [field]: value }))
  }, [])

  function handleQuickFill({ delivery, money: filledMoney, items: filledItems, hasProductLines }) {
    setShipDateEdited(false)
    setDeliveryData((previous) => ({
      ...previous,
      ...delivery,
      ...((delivery.orderDate || delivery.deliveryDate) && !delivery.shipDate ? { shipDate: '' } : {}),
    }))
    setMoney((previous) => ({ ...previous, ...filledMoney }))
    if (hasProductLines) setItems(filledItems)
    setError('')
    toast.success('Đã điền thông tin vào đơn', { description: 'Kiểm tra lại các ô trước khi lưu.' })
  }

  function fail(message) {
    setError(message)
    toast.error(message)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const intent = event.nativeEvent?.submitter?.value === 'vtp' ? 'vtp' : 'save'
    setError('')
    if (!deliveryData.customerName.trim()) return fail('Vui lòng nhập tên khách hàng.')
    if (trackingDuplicate) return fail('Mã vận đơn bị trùng. Vui lòng nhập mã khác trước khi tạo đơn.')

    setSubmitIntent(intent)
    setIsSubmitting(true)
    try {
      const customerName = deliveryData.customerName.trim()
      const customerPhone = deliveryData.customerPhone.trim()
      const orderPayload = {
        idempotencyKey: idempotencyKey.current,
        withQr: false,
        source: 'admin',
        customerName,
        customerPhone,
        deliveryRecipientName: customerName,
        deliveryPhone: customerPhone,
        deliveryAddress: deliveryData.deliveryAddress.trim(),
        deliveryDate: deliveryData.deliveryDate || '',
        deliveryTimeSlot: effectiveShipDate || deliveryData.deliveryTimeSlot || '',
        note: deliveryData.note || '',
        orderDate: deliveryData.orderDate || undefined,
        shipDate: effectiveShipDate || undefined,
        shippingProvider: deliveryData.shippingProvider || DEFAULT_SHIPPING_PROVIDER,
        shippingTrackingCode: normalizeTrackingCode(deliveryData.shippingTrackingCode),
        items,
        addOnItems: normalizeAddOnItems(money.addOnItems),
        addOnAmount: totals.addOnAmount,
        subtotal: totals.orderTotal,
        deposit: totals.deposit,
        shippingFee: totals.shippingFee,
        actualShippingFee: totals.actualShippingFee,
        incidentalAmount: totals.incidentalAmount,
        codAmount: totals.codAmount,
        paidAmount: totals.deposit,
        paymentNote: money.paymentNote,
      }
      let result
      try {
        result = await submitCustomRequestApi(orderPayload)
      } catch (stockError) {
        if (stockError.code === 'DUPLICATE_TRACKING_CODE') {
          setTrackingDuplicate(true)
          throw stockError
        }
        if (stockError.code !== 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED') throw stockError
        setIsSubmitting(false)
        const approved = await confirm({
          title: 'Xác nhận đơn hàng âm kho',
          message: stockConfirmationMessage(stockError.shortages),
          confirmLabel: 'Vẫn tạo đơn',
          cancelLabel: 'Kiểm tra lại',
        })
        if (!approved) return undefined
        setIsSubmitting(true)
        result = await submitCustomRequestApi({ ...orderPayload, confirmNegativeStock: true })
      }
      setSavedRequest(result.data)
      idempotencyKey.current = crypto.randomUUID()
      toast.success(`Đã tạo đơn ${getInvoiceCode(result.data)}`)
      if (intent === 'vtp') setVtpOpen(true)
    } catch (err) {
      fail(err.message || 'Không thể lên đơn. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
    return undefined
  }

  function handleCreateAnother() {
    setDeliveryData({ ...DEFAULT_DELIVERY_STEP, orderDate: todayIso(), shippingProvider: DEFAULT_SHIPPING_PROVIDER })
    setItems([])
    setMoney({ ...EMPTY_ORDER_MONEY })
    setSavedRequest(null)
    setShipDateEdited(false)
    setTrackingDuplicate(false)
    setError('')
  }

  async function refreshSaved() {
    try {
      const result = await fetchCustomRequestByIdApi(savedRequest.id)
      if (result.data) setSavedRequest(result.data)
    } catch {
      // Chỉ để cập nhật trạng thái trên màn thành công; không quan trọng nếu lỗi.
    }
  }

  const vtpDialog = savedRequest ? (
    <VtpBookingDialog open={vtpOpen} mode="confirm" orderIds={[savedRequest.id]} onClose={() => setVtpOpen(false)} onDone={() => void refreshSaved()} />
  ) : null

  if (!isLgUp) {
    return (
      <>
        <AdminMobileOverlayShell backTo="/admin/manage">
          {({ requestClose }) => (
            <CreateOrderMobileView
              deliveryData={scheduleData}
              products={products}
              items={items}
              money={money}
              productsTotal={productsTotal}
              totals={totals}
              hints={hints}
              error={error}
              isSubmitting={isSubmitting}
              submitIntent={submitIntent}
              savedRequest={savedRequest}
              formId={FORM_ID}
              onDeliveryChange={handleDeliveryChange}
              onTrackingDuplicateChange={handleTrackingDuplicateChange}
              onItemsChange={setItems}
              onMoneyChange={handleMoneyChange}
              onSubmit={handleSubmit}
              onCreateAnother={handleCreateAnother}
              onQuickFill={handleQuickFill}
              onBook={() => setVtpOpen(true)}
              onBack={requestClose}
            />
          )}
        </AdminMobileOverlayShell>
        {vtpDialog}
        {confirmDialog}
      </>
    )
  }

  if (savedRequest) {
    return (
      <div data-scroll-lock-scrollable className="h-full overflow-y-auto">
        <div className="mx-auto w-full max-w-xl px-4 py-10">
          <Card padding="lg">
            <CreateOrderSuccess request={savedRequest} onCreateAnother={handleCreateAnother} onBook={() => setVtpOpen(true)} />
          </Card>
        </div>
        {vtpDialog}
      </div>
    )
  }

  return (
    <div data-scroll-lock-scrollable className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 lg:px-6">
        <Reveal index={0}>
          <h1 className="text-heading font-semibold text-on-surface">Tạo đơn mới</h1>
          <p className="mt-0.5 text-dense text-warm-600">Điền theo thứ tự từ trên xuống. Tiền đơn cập nhật ngay ở khung bên phải.</p>
        </Reveal>

        <Reveal index={1}>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-panel border border-clay-200 bg-clay-50 px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-field bg-surface-container-lowest text-accent shadow-e1">
              <MaterialIcon name="auto_fix_high" className="text-[1.3rem]" />
            </span>
            <div className="min-w-0 flex-1 basis-60">
              <p className="text-body font-semibold text-on-surface">Có sẵn tin nhắn của khách?</p>
              <p className="text-dense text-warm-700">Dán vào đây, hệ thống điền giúp khách, sản phẩm, ngày giao và tiền.</p>
            </div>
            <QuickFillOrderButton products={products} onApply={handleQuickFill} variant="accent" size="lg" />
          </div>
        </Reveal>

        <form id={FORM_ID} onSubmit={handleSubmit} className="mt-5">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <div className="min-w-0 space-y-4">
              <Reveal index={2}>
                <Card>
                  <CardHeader title="Khách hàng" />
                  <OrderCustomerFields values={deliveryData} onChange={handleDeliveryChange} />
                </Card>
              </Reveal>
              <Reveal index={3}>
                <Card>
                  <CardHeader title="Lịch & vận đơn" />
                  <div className="space-y-3">
                    <OrderScheduleFields values={scheduleData} onChange={handleDeliveryChange} />
                    <OrderTrackingFields values={deliveryData} onChange={handleDeliveryChange} onTrackingDuplicateChange={handleTrackingDuplicateChange} />
                  </div>
                </Card>
              </Reveal>
              <Reveal index={4}>
                <Card>
                  <CardHeader title="Sản phẩm" />
                  <OrderItemsEditor products={products} items={items} onChange={setItems} />
                </Card>
              </Reveal>
              <Reveal index={5}>
                <Card>
                  <CardHeader title="Tiền đơn" subtitle="Yêu cầu thêm, ship, cọc và COD." />
                  <OrderMoneyFields values={money} onChange={handleMoneyChange} productsTotal={productsTotal} />
                </Card>
              </Reveal>
              <Reveal index={6}>
                <Card>
                  <CardHeader title="Note đơn" />
                  <OrderNoteFields values={deliveryData} onChange={handleDeliveryChange} />
                </Card>
              </Reveal>
            </div>

            <aside className="min-w-0 space-y-3 lg:sticky lg:top-5">
              <Reveal index={3}>
                <OrderSummary totals={totals} itemCount={items.length} hints={hints}>
                  {error ? <p className="rounded-field bg-danger-soft px-3 py-2 text-dense text-danger" role="alert">{error}</p> : null}
                  <SummaryBarActions isSubmitting={isSubmitting} intent={submitIntent} />
                </OrderSummary>
              </Reveal>
            </aside>
          </div>
        </form>
      </div>
      {confirmDialog}
    </div>
  )
}

export default CreateOrderPage

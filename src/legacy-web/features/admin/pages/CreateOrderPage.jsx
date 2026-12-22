import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { submitCustomRequestApi } from '../../../api/customRequestsApi'
import { fetchProductsApi } from '../../../api/productsApi'
import { useDialog } from '../../../context/DialogContext'
import { stockConfirmationMessage } from '../../../utils/stockConfirmation'
import { Button, Card, CardHeader, PageHeader } from '../../../components/ui'
import {
  DEFAULT_DELIVERY_STEP,
  DEFAULT_SHIPPING_PROVIDER,
  EMPTY_ORDER_MONEY,
} from '../../../constants/customRequestDefaults'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { calcOrderMoney } from '../../../utils/orderMoney'
import { normalizeAddOnItems, sumAddOnItems } from '../../../../lib/order-add-ons'
import { normalizeTrackingCode } from '../../../utils/trackingCode'
import { suggestOrderShipDate } from '../../../../lib/order-ship-date'
import {
  OrderCustomerFields,
  OrderNoteFields,
  OrderScheduleFields,
  OrderTrackingFields,
} from '../components/AdminDeliveryForm'
import CreateOrderSuccess from '../components/CreateOrderSuccess'
import OrderItemsEditor, { calcItemsSubtotal } from '../components/OrderItemsEditor'
import OrderMoneyFields from '../components/OrderMoneyFields'
import QuickFillOrderButton from '../components/QuickFillOrderButton'
import AdminMobileOverlayShell from '../components/AdminMobileOverlayShell'
import CreateOrderMobileView from '../mobile/CreateOrderMobileView'

function CreateOrderPage() {
  const { confirm } = useDialog()
  const [deliveryData, setDeliveryData] = useState(() => ({
    ...DEFAULT_DELIVERY_STEP,
    orderDate: DEFAULT_DELIVERY_STEP.orderDate || '',
    shippingProvider: DEFAULT_SHIPPING_PROVIDER,
  }))
  const [products, setProducts] = useState([])
  const [items, setItems] = useState([])
  const [money, setMoney] = useState(EMPTY_ORDER_MONEY)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [savedRequest, setSavedRequest] = useState(null)
  const [trackingDuplicate, setTrackingDuplicate] = useState(false)
  // Người dùng đã tự sửa ngày ship (kể cả xóa trống) thì không tự điền lại gợi ý.
  const [shipDateEdited, setShipDateEdited] = useState(false)
  const idempotencyKey = useRef(crypto.randomUUID())
  const isLgUp = useIsLgUp()

  const handleTrackingDuplicateChange = useCallback((hasDuplicate) => {
    setTrackingDuplicate(Boolean(hasDuplicate))
  }, [])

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
  }

  function validateDelivery() {
    if (!deliveryData.customerName.trim()) {
      setError('Vui lòng nhập tên khách hàng.')
      return false
    }
    return true
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!validateDelivery()) return
    if (trackingDuplicate) {
      setError('Mã vận đơn bị trùng. Vui lòng nhập mã khác trước khi tạo đơn.')
      return
    }

    setIsSubmitting(true)
    try {
      const addOnItems = normalizeAddOnItems(money.addOnItems)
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
        addOnItems,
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
        if (!approved) return
        setIsSubmitting(true)
        result = await submitCustomRequestApi({ ...orderPayload, confirmNegativeStock: true })
      }
      setSavedRequest(result.data)
      idempotencyKey.current = crypto.randomUUID()
    } catch (err) {
      setError(err.message || 'Không thể lên đơn. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleCreateAnother() {
    setDeliveryData({
      ...DEFAULT_DELIVERY_STEP,
      shippingProvider: DEFAULT_SHIPPING_PROVIDER,
    })
    setItems([])
    setMoney({ ...EMPTY_ORDER_MONEY })
    setSavedRequest(null)
    setShipDateEdited(false)
    setTrackingDuplicate(false)
    setError('')
  }

  if (!isLgUp) {
    return (
      <AdminMobileOverlayShell backTo="/admin/manage">
        {({ requestClose }) => (
          <CreateOrderMobileView
            deliveryData={scheduleData}
            products={products}
            items={items}
            money={money}
            productsTotal={productsTotal}
            error={error}
            isSubmitting={isSubmitting}
            savedRequest={savedRequest}
            onDeliveryChange={handleDeliveryChange}
            onTrackingDuplicateChange={handleTrackingDuplicateChange}
            onItemsChange={setItems}
            onMoneyChange={handleMoneyChange}
            onSubmit={handleSubmit}
            onCreateAnother={handleCreateAnother}
            onQuickFill={handleQuickFill}
            onBack={requestClose}
          />
        )}
      </AdminMobileOverlayShell>
    )
  }

  const breadcrumbs = [{ label: 'Đơn hàng', to: '/admin/manage' }, { label: savedRequest ? 'Đơn đã tạo' : 'Tạo đơn mới' }]

  if (savedRequest) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 p-4 lg:p-6">
        <PageHeader title="Đơn đã tạo" subtitle="Đơn đã được lưu thành công." breadcrumbs={breadcrumbs} />
        <Card padding="lg">
          <CreateOrderSuccess request={savedRequest} onCreateAnother={handleCreateAnother} />
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <PageHeader
        title="Tạo đơn hàng mới"
        subtitle="Theo sổ đơn QOA"
        breadcrumbs={breadcrumbs}
        actions={
          <>
            <QuickFillOrderButton products={products} onApply={handleQuickFill} />
            <Button type="submit" form="admin-create-order" loading={isSubmitting}>
              {isSubmitting ? 'Đang lên đơn...' : 'Tạo đơn hàng'}
            </Button>
          </>
        }
      />

      <form id="admin-create-order" onSubmit={handleSubmit}>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(17rem,0.75fr)] xl:items-start">
          <div className="space-y-4">
            <Card padding="none" className="grid lg:grid-cols-2">
              <div className="border-b border-line p-4 lg:border-r lg:border-b-0 lg:p-5">
                <CardHeader title="Khách hàng" />
                <OrderCustomerFields values={deliveryData} onChange={handleDeliveryChange} />
              </div>
              <div className="p-4 lg:p-5">
                <CardHeader title="Lịch & vận đơn" />
                <div className="space-y-3">
                  <OrderScheduleFields values={scheduleData} onChange={handleDeliveryChange} />
                  <OrderTrackingFields
                    values={deliveryData}
                    onChange={handleDeliveryChange}
                    onTrackingDuplicateChange={handleTrackingDuplicateChange}
                  />
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title="Sản phẩm" />
              <OrderItemsEditor products={products} items={items} onChange={setItems} />
            </Card>

            <Card>
              <CardHeader title="Note đơn" />
              <OrderNoteFields values={deliveryData} onChange={handleDeliveryChange} />
            </Card>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-4">
            <Card>
              <CardHeader title="Tiền đơn" />
              <OrderMoneyFields values={money} onChange={handleMoneyChange} productsTotal={productsTotal} />
            </Card>

            {error ? (
              <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger" role="alert">
                {error}
              </p>
            ) : null}

            <Button type="submit" size="lg" block loading={isSubmitting}>
              {isSubmitting ? 'Đang lên đơn...' : 'Tạo đơn hàng'}
            </Button>
          </aside>
        </div>
      </form>
    </div>
  )
}

export default CreateOrderPage

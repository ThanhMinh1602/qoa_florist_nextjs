import { Button, Card, CardHeader, IconButton } from '../../../components/ui'
import AnimatedMoney from '../components/orders/AnimatedMoney'
import {
  OrderCustomerFieldsMobile,
  OrderNoteFieldsMobile,
  OrderScheduleFieldsMobile,
  OrderTrackingFieldsMobile,
} from '../components/AdminDeliveryFormMobile'
import CreateOrderSuccess from '../components/CreateOrderSuccess'
import OrderItemsEditor from '../components/OrderItemsEditor'
import OrderMoneyFields from '../components/OrderMoneyFields'
import AdminMobileFormActions from '../components/AdminMobileFormActions'
import QuickFillOrderButton from '../components/QuickFillOrderButton'
import OrderSummary, { SummaryBarActions } from '../components/orders/OrderSummary'

function MobileHeader({ title, onBack, children }) {
  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-line bg-surface-container-lowest px-2 py-2">
      {onBack ? <IconButton icon="arrow_back" label="Quay lại" onClick={onBack} /> : <span className="w-2" />}
      <h1 className="min-w-0 flex-1 truncate text-title font-semibold text-on-surface">{title}</h1>
      {children}
    </header>
  )
}

function CreateOrderMobileView({
  deliveryData,
  products = [],
  items = [],
  money,
  productsTotal = 0,
  totals,
  hints = [],
  error,
  isSubmitting,
  submitIntent,
  savedRequest,
  formId,
  onDeliveryChange,
  onTrackingDuplicateChange,
  onItemsChange,
  onMoneyChange,
  onSubmit,
  onCreateAnother,
  onQuickFill,
  onBook,
  onBack,
}) {
  if (savedRequest) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
        <MobileHeader title="Đã tạo đơn" onBack={onBack} />
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-8 [-webkit-overflow-scrolling:touch]">
          <CreateOrderSuccess request={savedRequest} onCreateAnother={onCreateAnother} onBook={onBook} compact />
          {onBack ? (
            <Button variant="ghost" size="lg" block icon="receipt_long" className="mt-3" onClick={onBack}>
              Về danh sách đơn
            </Button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <MobileHeader title="Tạo đơn mới" onBack={onBack}>
        {onQuickFill ? <QuickFillOrderButton products={products} onApply={onQuickFill} variant="accent" className="shrink-0" /> : null}
      </MobileHeader>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch]">
        <form id={formId} onSubmit={onSubmit} className="space-y-3 px-3 py-3 pb-4">
          <Card padding="sm">
            <CardHeader title="Khách hàng" />
            <OrderCustomerFieldsMobile values={deliveryData} onChange={onDeliveryChange} />
          </Card>

          <Card padding="sm">
            <CardHeader title="Lịch & vận đơn" />
            <div className="space-y-3">
              <OrderScheduleFieldsMobile values={deliveryData} onChange={onDeliveryChange} />
              <OrderTrackingFieldsMobile values={deliveryData} onChange={onDeliveryChange} onTrackingDuplicateChange={onTrackingDuplicateChange} />
            </div>
          </Card>

          <Card padding="sm">
            <CardHeader title="Sản phẩm" />
            <OrderItemsEditor products={products} items={items} onChange={onItemsChange} />
          </Card>

          <Card padding="sm">
            <CardHeader title="Tiền đơn" />
            <OrderMoneyFields values={money} onChange={onMoneyChange} productsTotal={productsTotal} />
          </Card>

          <Card padding="sm">
            <CardHeader title="Note đơn" />
            <OrderNoteFieldsMobile values={deliveryData} onChange={onDeliveryChange} />
          </Card>

          <OrderSummary totals={totals} itemCount={items.length} hints={hints}>
            {error ? <p className="rounded-field bg-danger-soft px-3 py-2 text-dense text-danger" role="alert">{error}</p> : null}
          </OrderSummary>
        </form>
      </div>

      <AdminMobileFormActions className="px-3 pt-2">
        <div className="mb-2 flex items-baseline justify-between text-body">
          <span className="text-warm-700">COD · thu về app</span>
          <span className="font-semibold text-on-surface">
            <AnimatedMoney value={totals.codAmount} /> <span className="font-normal text-warm-600">· <AnimatedMoney value={totals.appReceive} /></span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SummaryBarActions isSubmitting={isSubmitting} intent={submitIntent} formId={formId} compact />
        </div>
      </AdminMobileFormActions>
    </div>
  )
}

export default CreateOrderMobileView

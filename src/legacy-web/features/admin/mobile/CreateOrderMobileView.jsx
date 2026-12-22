import { Button, Card, CardHeader, IconButton } from '../../../components/ui'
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

function MobileHeader({ title, onBack, children }) {
  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-line bg-surface-container-lowest px-2 py-2">
      {onBack ? <IconButton icon="arrow_back" label="Quay lại" onClick={onBack} /> : <span className="w-2" />}
      <h1 className="min-w-0 flex-1 truncate font-display text-lg text-primary">{title}</h1>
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
  error,
  isSubmitting,
  savedRequest,
  onDeliveryChange,
  onTrackingDuplicateChange,
  onItemsChange,
  onMoneyChange,
  onSubmit,
  onCreateAnother,
  onQuickFill,
  onBack,
}) {
  if (savedRequest) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
        <MobileHeader title="Đơn đã tạo" onBack={onBack} />
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-8 [-webkit-overflow-scrolling:touch]">
          <CreateOrderSuccess request={savedRequest} onCreateAnother={onCreateAnother} compact />
          {onBack ? (
            <Button variant="secondary" size="lg" block icon="receipt_long" className="mt-4" onClick={onBack}>
              Về danh sách đơn
            </Button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <MobileHeader title="Lên đơn" onBack={onBack}>
        {onQuickFill ? <QuickFillOrderButton products={products} onApply={onQuickFill} className="shrink-0" /> : null}
      </MobileHeader>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch]">
        <form id="admin-order-form-mobile" onSubmit={onSubmit} className="space-y-3 px-3 py-3 pb-4">
          <Card padding="sm">
            <CardHeader title="Khách hàng" />
            <OrderCustomerFieldsMobile values={deliveryData} onChange={onDeliveryChange} />
          </Card>

          <Card padding="sm">
            <CardHeader title="Lịch & vận đơn" />
            <div className="space-y-3">
              <OrderScheduleFieldsMobile values={deliveryData} onChange={onDeliveryChange} />
              <OrderTrackingFieldsMobile
                values={deliveryData}
                onChange={onDeliveryChange}
                onTrackingDuplicateChange={onTrackingDuplicateChange}
              />
            </div>
          </Card>

          <Card padding="sm">
            <CardHeader title="Sản phẩm" />
            <OrderItemsEditor products={products} items={items} onChange={onItemsChange} />
          </Card>

          <Card padding="sm">
            <CardHeader title="Note đơn" />
            <OrderNoteFieldsMobile values={deliveryData} onChange={onDeliveryChange} />
          </Card>

          <Card padding="sm">
            <CardHeader title="Tiền đơn" />
            <OrderMoneyFields values={money} onChange={onMoneyChange} productsTotal={productsTotal} />
          </Card>

          {error ? (
            <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </div>

      <AdminMobileFormActions className="px-3 pt-2">
        <Button type="submit" form="admin-order-form-mobile" size="lg" block loading={isSubmitting}>
          {isSubmitting ? 'Đang lên đơn...' : 'Tạo đơn hàng'}
        </Button>
      </AdminMobileFormActions>
    </div>
  )
}

export default CreateOrderMobileView

import { Link, useNavigate } from 'react-router-dom'
import useSWR from 'swr'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { AnimatedNumber, Avatar, Button, Chip, EmptyState, MoneyText, Skeleton, StatusBadge, useToast } from '../../../components/ui'
import { fetchCustomerByPhoneApi } from '../../../api/customersApi'
import { copyText } from '../../../utils/copyText'
import { buildZaloChatUrlTo } from '../../../utils/zalo'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { TAG_TONES, fmtDate, sinceLabel } from './customerFormat'

function Stat({ label, children }) {
  return (
    <div className="min-w-0 bg-surface-container-lowest px-3 py-2.5">
      <p className="text-caption text-warm-600">{label}</p>
      <p className="mt-0.5 truncate text-title-sm font-semibold text-on-surface">{children}</p>
    </div>
  )
}

/** Nội dung SideSheet khách: tóm tắt, hành động nhanh, danh sách đơn (link sang chi tiết đơn). */
function CustomerSheet({ phone, fallbackName }) {
  const toast = useToast()
  const navigate = useNavigate()
  const { data, error, isLoading, mutate } = useSWR(['customer', phone], async () => (await fetchCustomerByPhoneApi(phone)).data)
  const customer = data?.customer
  const orders = data?.orders || []
  const name = customer?.name || fallbackName || phone

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Avatar name={name} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-title font-semibold text-on-surface">{name}</p>
          <p className="font-num text-body text-warm-600">{phone}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" icon="content_copy" onClick={async () => { const ok = await copyText(phone); if (ok) toast.success('Đã chép số điện thoại'); else toast.error('Không chép được số điện thoại') }}>Chép SĐT</Button>
        <Button as="a" size="sm" variant="secondary" icon="call" href={`tel:${phone}`}>Gọi</Button>
        <Button as="a" size="sm" variant="secondary" icon="chat" href={buildZaloChatUrlTo(phone)} target="_blank" rel="noopener noreferrer">Zalo</Button>
        <Button size="sm" icon="add" onClick={() => navigate(`/admin/orders/new?${new URLSearchParams({ phone, name }).toString()}`)}>Tạo đơn cho khách</Button>
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Đang tải khách"><Skeleton className="h-16 w-full" /><Skeleton className="h-40 w-full" /></div>
      ) : error ? (
        <div className="flex items-center justify-between gap-3 rounded-field bg-danger-soft px-3 py-2.5 text-body text-danger" role="alert">
          <span>{error.message || 'Không tải được khách hàng.'}</span>
          <Button size="sm" variant="secondary" icon="refresh" onClick={() => mutate()}>Thử lại</Button>
        </div>
      ) : customer ? (
        <>
          {customer.tags?.length ? <div className="flex flex-wrap gap-1.5">{customer.tags.map((tag) => <Chip key={tag} tone={TAG_TONES[tag] || 'neutral'}>{tag}</Chip>)}</div> : null}

          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-field border border-line bg-line">
            <Stat label="Số đơn"><AnimatedNumber value={customer.orderCount} /></Stat>
            <Stat label="Tổng chi tiêu"><AnimatedNumber value={customer.totalSpend} money /></Stat>
            <Stat label="Đơn gần nhất">{fmtDate(customer.lastOrderAt)} <span className="text-caption font-normal text-warm-600">{sinceLabel(customer.lastOrderAt)}</span></Stat>
            <Stat label="Khách từ">{fmtDate(customer.firstOrderAt)}</Stat>
          </div>

          {customer.addresses?.length ? (
            <section>
              <h3 className="mb-1.5 text-dense font-semibold text-on-surface">Địa chỉ đã giao</h3>
              <ul className="space-y-1.5">
                {customer.addresses.map((address) => (
                  <li key={address} className="flex items-start gap-1.5 text-body text-warm-700"><MaterialIcon name="location_on" className="mt-0.5 shrink-0 text-[1.1rem] text-warm-500" /><span>{address}</span></li>
                ))}
              </ul>
            </section>
          ) : null}

          <section>
            <h3 className="mb-1.5 text-dense font-semibold text-on-surface">Đơn hàng ({orders.length})</h3>
            {orders.length ? (
              <ul className="divide-y divide-line overflow-hidden rounded-field border border-line">
                {orders.map((order) => (
                  <li key={order.id}>
                    <Link to={`/admin/orders/${order.id}`} className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-warm-50">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2"><span className="font-num text-caption font-semibold text-accent">#{getInvoiceCode(order)}</span><span className="text-caption text-warm-600">{fmtDate(order.orderDate || order.createdAt)}</span></span>
                        <span className="mt-0.5 block truncate text-dense text-warm-700">{(order.items || []).map((item) => `${item.productName} ×${item.quantity}`).join(', ') || 'Chưa có sản phẩm'}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <MoneyText value={order.subtotal} className="text-body font-semibold" />
                        <StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon="receipt_long" title="Chưa có đơn" className="py-8" />}
          </section>
        </>
      ) : null}
    </div>
  )
}

export default CustomerSheet

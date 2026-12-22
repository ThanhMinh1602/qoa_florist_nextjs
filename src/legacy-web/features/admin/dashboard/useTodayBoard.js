import useSWR from 'swr'
import { fetchCustomRequestsApi, fetchNotificationsApi } from '../../../api/notificationsApi'
import { fetchLedgerApi } from '../../../api/ledgerApi'
import { fetchLowStockProductsApi } from '../../../api/productsApi'
import { shouldAlertLowStock, lowStockShortBy } from '../../../../lib/alert-rules'

const REFRESH = 5 * 60_000

/** 'YYYY-MM' của tháng hiện tại theo giờ VN (UTC+7), độc lập múi giờ trình duyệt. */
export function vnMonthKey(now = new Date()) {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 7)
}

function useBoard(key, fetcher) {
  const { data, error, isLoading, mutate } = useSWR(key, fetcher, { refreshInterval: REFRESH, keepPreviousData: true })
  return { data, error, isLoading, mutate }
}

/** Tổng tháng từ sổ đơn: netDeposit = Ny nhận, appReceive = Hiếu nhận. */
export const useLedgerTotals = (month) =>
  useBoard(['board', 'ledger', month], async () => (await fetchLedgerApi(month)).totals)

/** Đơn giao thất bại / trả hàng gần đây (30 đơn mới nhất theo ngày ship). */
export const useFailedOrders = () =>
  useBoard(['board', 'failed'], async () =>
    (await fetchCustomRequestsApi({ shippingStatus: 'delivery_failed,returned', limit: 30 })).data)

/** Đơn nháp VTP: shippingStatus=booking và vtp.mode=draft. */
export const useDraftOrders = () =>
  useBoard(['board', 'drafts'], async () =>
    (await fetchCustomRequestsApi({ shippingStatus: 'booking', limit: 100 })).data.filter((order) => order.vtp?.mode === 'draft'))

/** Cảnh báo COD lệch chưa đọc (từ chuông thông báo, tối đa 50 thông báo gần nhất). */
export const useCodMismatches = () =>
  useBoard(['board', 'cod'], async () =>
    (await fetchNotificationsApi(50)).data.filter((n) => !n.read && /COD lệch/i.test(n.title || '')))

/** SP âm kho hoặc dưới ngưỡng báo (cùng quy tắc với chuông cảnh báo), thiếu nhiều nhất trước. */
export const useLowStock = () =>
  useBoard(['board', 'lowstock'], async () =>
    (await fetchLowStockProductsApi()).data.filter(shouldAlertLowStock).sort((a, b) => lowStockShortBy(b) - lowStockShortBy(a)))

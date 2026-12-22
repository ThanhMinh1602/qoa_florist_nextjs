import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import useSWR from 'swr'
import { Button, EmptyState, IconButton, Input, MoneyText, Select, Skeleton, StatCard, Tabs, Toolbar } from '../../../components/ui'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { fetchLedgerApi, fetchLedgerMonthsApi, patchLedgerOrderApi } from '../../../api/ledgerApi'
import { computeLedgerTotals, isCancelledOrder, ledgerMoney, parseMonth } from '../../../../lib/ledger'
import { vnIsoDate } from '../../../../legacy-api/utils/vnDate'
import AdminPageHeader from '../components/AdminPageHeader'
import VtpImportDialog from '../components/VtpImportDialog'
import LedgerCards from '../ledger/LedgerCards'
import LedgerTable from '../ledger/LedgerTable'
import { matchesSearch, patchErrorMessage } from '../ledger/format'

const FILTERS = {
  all: () => true,
  unchecked: (o) => !isCancelledOrder(o) && !o.monthEndChecked,
  missingTracking: (o) => !isCancelledOrder(o) && !String(o.shippingTrackingCode || '').trim(),
  refund: (o) => !isCancelledOrder(o) && ledgerMoney(o).codAmount < 0,
  cancelled: isCancelledOrder,
}
const FILTER_LABELS = { all: 'Tất cả', unchecked: 'Chưa check', missingTracking: 'Thiếu mã vận đơn', refund: 'COD âm', cancelled: 'Đã huỷ' }

const shiftMonth = (value, delta) => {
  const { y, m } = parseMonth(value)
  const t = y * 12 + (m - 1) + delta
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
const monthLabel = (value) => `Tháng ${Number(value.slice(5))}/${value.slice(0, 4)}`

async function ledgerFetcher([, month, basis]) {
  const result = await fetchLedgerApi(month, basis)
  return { orders: result.data || [] }
}

export default function LedgerPage() {
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 767px)')
  const [params, setParams] = useSearchParams()
  const basis = params.get('basis') === 'shipDate' ? 'shipDate' : 'orderDate'
  const month = parseMonth(params.get('month')) ? params.get('month') : vnIsoDate().slice(0, 7)
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [exporting, setExporting] = useState(false)
  const [vtpOpen, setVtpOpen] = useState(false)

  // ?import=vtp (từ ⌘K "Nhập file VTP"): mở hộp nhập rồi bỏ param để chọn lại lần nữa vẫn mở
  const importParam = params.get('import')
  useEffect(() => {
    if (importParam !== 'vtp') return
    setVtpOpen(true)
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('import')
      return next
    }, { replace: true })
  }, [importParam, setParams])

  const { data, error, isLoading, mutate } = useSWR(['ledger', month, basis], ledgerFetcher, { keepPreviousData: false })
  const { data: monthsData } = useSWR(['ledger-months', basis], async ([, b]) => (await fetchLedgerMonthsApi(b)).data || [])

  const setView = (next) => {
    const merged = { month, basis, ...next }
    setParams({ month: merged.month, basis: merged.basis }, { replace: true })
  }

  const monthOptions = useMemo(() => {
    const map = new Map((monthsData || []).map((m) => [m.month, m.count]))
    if (!map.has(month)) map.set(month, 0)
    return [...map.keys()].sort().reverse().map((value) => ({ value, label: `${monthLabel(value)} (${map.get(value)} đơn)` }))
  }, [monthsData, month])

  const orders = useMemo(() => data?.orders || [], [data])
  const monthTotals = useMemo(() => computeLedgerTotals(orders), [orders])
  const visible = useMemo(() => orders.filter((o) => FILTERS[filter](o) && matchesSearch(o, query)), [orders, filter, query])
  const visibleTotals = useMemo(() => computeLedgerTotals(visible), [visible])
  const counts = useMemo(
    () => Object.fromEntries(Object.entries(FILTERS).map(([key, fn]) => [key, orders.filter(fn).length])),
    [orders],
  )

  const onPatch = useCallback(
    async (order, patch) => {
      setNotice('')
      const apply = (current) => current && { ...current, orders: current.orders.map((o) => (o.id === order.id ? { ...o, ...patch } : o)) }
      try {
        await mutate(
          async (current) => {
            await patchLedgerOrderApi(order.id, patch)
            return apply(current)
          },
          { optimisticData: apply, rollbackOnError: true, revalidate: true },
        )
      } catch (err) {
        setNotice(patchErrorMessage(err))
      }
    },
    [mutate],
  )

  async function onExport() {
    setExporting(true)
    try {
      const { exportLedgerExcel } = await import('../ledger/exportLedgerExcel')
      await exportLedgerExcel(orders, monthTotals, month)
    } catch (err) {
      setNotice(err.message || 'Không xuất được file Excel.')
    } finally {
      setExporting(false)
    }
  }

  const onOpen = (order) => navigate(`/admin/orders/${order.id}`)

  return (
    <div className="space-y-4 pb-[calc(var(--admin-bottom-nav-offset)+1rem)] lg:pb-8">
      <AdminPageHeader
        title="Sổ đơn tháng"
        subtitle={`${monthLabel(month)} · thay cho Google Sheet ĐƠN HÀNG QOA`}
        actions={
          <>
            <Button as={Link} to="/admin/orders/import" variant="secondary" icon="upload_file" size="sm">Import</Button>
            <Button variant="secondary" icon="local_shipping" size="sm" onClick={() => setVtpOpen(true)}>Nhập file VTP</Button>
            <Button variant="secondary" icon="download" size="sm" loading={exporting} disabled={!orders.length} onClick={onExport}>Xuất Excel</Button>
          </>
        }
      />

      <VtpImportDialog open={vtpOpen} onClose={() => setVtpOpen(false)} onApplied={() => mutate()} />

      <div className="space-y-4 px-4 lg:px-8">
        <Toolbar
          end={
            <Tabs
              variant="segmented"
              label="Tính tháng theo"
              value={basis}
              onChange={(value) => setView({ basis: value })}
              items={[{ value: 'orderDate', label: 'Ngày đặt' }, { value: 'shipDate', label: 'Ngày ship' }]}
            />
          }
        >
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
            <IconButton icon="chevron_left" label="Tháng trước" variant="secondary" onClick={() => setView({ month: shiftMonth(month, -1) })} />
            <Select aria-label="Chọn tháng" value={month} options={monthOptions} onChange={(e) => setView({ month: e.target.value })} className="min-w-0 flex-1 sm:w-60 sm:flex-none" />
            <IconButton icon="chevron_right" label="Tháng sau" variant="secondary" onClick={() => setView({ month: shiftMonth(month, 1) })} />
          </div>
        </Toolbar>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard label="Tổng đơn" icon="receipt_long" value={`${monthTotals.count} đơn`} hint={<MoneyText value={monthTotals.orderTotal} />} />
          <StatCard label="Ny nhận (cọc ròng)" icon="savings" tone="success" value={<MoneyText value={monthTotals.netDeposit} />} hint={`Cọc ${monthTotals.deposit.toLocaleString('vi-VN')}₫ − phát sinh ${monthTotals.incidentalAmount.toLocaleString('vi-VN')}₫`} />
          <StatCard label="Hiếu nhận (thu về app)" icon="payments" tone="info" value={<MoneyText value={monthTotals.appReceive} />} hint={`COD ${monthTotals.cod.toLocaleString('vi-VN')}₫`} />
          <StatCard label="Phải hoàn khách" icon="undo" tone="danger" value={<MoneyText value={monthTotals.refundCod} />} hint={`${monthTotals.refundCount} đơn COD âm`} />
          <StatCard label="Chưa check" icon="checklist" tone="warning" value={monthTotals.uncheckedCount} hint="đơn chưa check cuối tháng" />
          <StatCard label="Thiếu mã vận đơn" icon="local_shipping" tone="rose" value={monthTotals.missingTrackingCount} hint="đơn chưa có mã" />
        </div>

        <Toolbar>
          <Input icon="search" aria-label="Tìm đơn" placeholder="Tên, SĐT, mã vận đơn…" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full sm:w-72" />
          <Tabs
            variant="segmented"
            label="Lọc đơn"
            value={filter}
            onChange={setFilter}
            items={Object.keys(FILTERS).map((key) => ({ value: key, label: FILTER_LABELS[key], count: counts[key] }))}
          />
        </Toolbar>

        {notice ? (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{notice}</p>
        ) : null}

        {error ? (
          <EmptyState icon="error" title="Không tải được sổ đơn" description={error.message} action={<Button variant="secondary" onClick={() => mutate()}>Thử lại</Button>} />
        ) : isLoading ? (
          <Skeleton className="h-96 w-full" />
        ) : visible.length === 0 ? (
          <EmptyState icon="table_view" title="Không có đơn" description={orders.length ? 'Không đơn nào khớp bộ lọc.' : `${monthLabel(month)} chưa có đơn (tính theo ${basis === 'shipDate' ? 'ngày ship' : 'ngày đặt'}).`} />
        ) : isMobile ? (
          <LedgerCards orders={visible} totals={visibleTotals} onOpen={onOpen} onPatch={onPatch} />
        ) : (
          <LedgerTable orders={visible} totals={visibleTotals} onOpen={onOpen} onPatch={onPatch} maxHeight="calc(100dvh - 21rem)" />
        )}
      </div>
    </div>
  )
}

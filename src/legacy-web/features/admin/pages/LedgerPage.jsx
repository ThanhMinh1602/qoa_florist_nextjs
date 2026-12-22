import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import useSWR from 'swr'
import { AnimatedNumber, Button, Chip, EmptyState, Modal, Segmented, Skeleton, StatCard, useToast } from '../../../components/ui'
import { bulkUpdateCustomRequestsApi } from '../../../api/customRequestsApi'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { fetchLedgerApi, fetchLedgerMonthsApi, patchLedgerOrderApi } from '../../../api/ledgerApi'
import { computeLedgerTotals, isCancelledOrder, ledgerMoney, parseMonth } from '../../../../lib/ledger'
import { vnIsoDate } from '../../../../legacy-api/utils/vnDate'
import { ImeSearch } from '../components/ImeField'
import MonthSwitcher from '../components/MonthSwitcher'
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

const BULK_MAX = 200 // khớp BULK_UPDATE_MAX ở backend
const monthLabel = (value) => `Tháng ${Number(value.slice(5))}/${value.slice(0, 4)}`

async function ledgerFetcher([, month, basis]) {
  const result = await fetchLedgerApi(month, basis)
  return { orders: result.data || [] }
}

export default function LedgerPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const isMobile = useMediaQuery('(max-width: 767px)')
  const [params, setParams] = useSearchParams()
  const basis = params.get('basis') === 'shipDate' ? 'shipDate' : 'orderDate'
  const month = parseMonth(params.get('month')) ? params.get('month') : vnIsoDate().slice(0, 7)
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [exporting, setExporting] = useState(false)
  const [vtpOpen, setVtpOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [closing, setClosing] = useState(false)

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

  const monthCounts = useMemo(() => Object.fromEntries((monthsData || []).map((m) => [m.month, m.count])), [monthsData])

  const orders = useMemo(() => data?.orders || [], [data])
  const monthTotals = useMemo(() => computeLedgerTotals(orders), [orders])
  const visible = useMemo(() => orders.filter((o) => FILTERS[filter](o) && matchesSearch(o, query)), [orders, filter, query])
  const visibleTotals = useMemo(() => computeLedgerTotals(visible), [visible])
  const counts = useMemo(
    () => Object.fromEntries(Object.entries(FILTERS).map(([key, fn]) => [key, orders.filter(fn).length])),
    [orders],
  )
  const toClose = useMemo(() => orders.filter(FILTERS.unchecked), [orders])

  const onPatch = useCallback(
    async (order, patch) => {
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
        toast.error('Không lưu được thay đổi', { description: patchErrorMessage(err) })
      }
    },
    [mutate, toast],
  )

  async function onExport() {
    setExporting(true)
    try {
      const { exportLedgerExcel } = await import('../ledger/exportLedgerExcel')
      await exportLedgerExcel(orders, monthTotals, month)
      toast.success(`Đã xuất sổ đơn ${monthLabel(month).toLowerCase()}`)
    } catch (err) {
      toast.error('Không xuất được file Excel', { description: err.message })
    } finally {
      setExporting(false)
    }
  }

  // Gửi theo lô (backend giới hạn 200 đơn/lần), gộp kết quả
  async function setChecked(ids, value) {
    let ok = 0
    for (let i = 0; i < ids.length; i += BULK_MAX) {
      const { data: result } = await bulkUpdateCustomRequestsApi(ids.slice(i, i + BULK_MAX), { monthEndChecked: value })
      ok += result?.okCount || 0
    }
    await mutate()
    return ok
  }

  async function onCloseMonth() {
    const ids = toClose.map((o) => o.id)
    setClosing(true)
    try {
      const ok = await setChecked(ids, true)
      setCloseOpen(false)
      toast.success(`Đã chốt ${monthLabel(month).toLowerCase()}`, {
        description: `${ok}/${ids.length} đơn được đánh dấu đã check.`,
        action: {
          label: 'Hoàn tác',
          onClick: () => setChecked(ids, false).then(() => toast.info('Đã bỏ chốt các đơn vừa check'), (err) => toast.error('Không hoàn tác được', { description: err.message })),
        },
      })
    } catch (err) {
      toast.error('Không chốt được tháng', { description: err.message })
    } finally {
      setClosing(false)
    }
  }

  const onOpen = (order) => navigate(`/admin/orders/${order.id}`)
  const { y: yearNum, m: monthNum } = parseMonth(month)

  return (
    <div className="flex flex-col gap-5 px-4 py-5 pb-6 lg:px-6 lg:pb-8">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-heading font-semibold text-on-surface">Sổ đơn tháng</h1>
          <p className="mt-0.5 text-body text-warm-600">{monthLabel(month)} · thay cho Google Sheet ĐƠN HÀNG QOA</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button as={Link} to="/admin/orders/import" variant="secondary" icon="upload_file" size="sm">Import</Button>
          <Button variant="secondary" icon="local_shipping" size="sm" onClick={() => setVtpOpen(true)}>Nhập file VTP</Button>
          <Button variant="secondary" icon="download" size="sm" loading={exporting} disabled={!orders.length} onClick={onExport}>Xuất Excel</Button>
          <Button icon="lock" size="sm" disabled={isLoading || !toClose.length} onClick={() => setCloseOpen(true)}>
            Chốt tháng{toClose.length ? <span className="font-num opacity-80">· {toClose.length}</span> : null}
          </Button>
        </div>
      </header>

      <VtpImportDialog open={vtpOpen} onClose={() => setVtpOpen(false)} onApplied={() => mutate()} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthSwitcher month={monthNum} year={yearNum} counts={monthCounts} onChange={(y, m) => setView({ month: `${y}-${String(m).padStart(2, '0')}` })} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 text-dense text-warm-600">
            <Chip tone="success">Ny nhận</Chip>
            <Chip tone="info">Hiếu nhận</Chip>
          </span>
          <Segmented
            label="Tính tháng theo"
            value={basis}
            onChange={(value) => setView({ basis: value })}
            options={[{ value: 'orderDate', label: 'Ngày đặt' }, { value: 'shipDate', label: 'Ngày ship' }]}
          />
        </div>
      </div>

      <section aria-label="Tổng hợp tháng" className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Tổng đơn" icon="receipt_long" value={<AnimatedNumber value={monthTotals.count} />} hint={<AnimatedNumber money value={monthTotals.orderTotal} />} />
        <StatCard label="Ny nhận (cọc ròng)" icon="savings" tone="success" className="border-success-line" value={<AnimatedNumber money value={monthTotals.netDeposit} />} hint={`Cọc ${monthTotals.deposit.toLocaleString('vi-VN')}₫ − phát sinh ${monthTotals.incidentalAmount.toLocaleString('vi-VN')}₫`} />
        <StatCard label="Hiếu nhận (thu về app)" icon="payments" tone="info" className="border-info-line" value={<AnimatedNumber money value={monthTotals.appReceive} />} hint={`COD ${monthTotals.cod.toLocaleString('vi-VN')}₫`} />
        <StatCard label="Phải hoàn khách" icon="undo" tone="danger" value={<AnimatedNumber money value={monthTotals.refundCod} />} hint={`${monthTotals.refundCount} đơn COD âm`} />
        <StatCard label="Chưa check" icon="checklist" tone="warning" value={<AnimatedNumber value={monthTotals.uncheckedCount} />} hint="đơn chưa check cuối tháng" />
        <StatCard label="Thiếu mã vận đơn" icon="local_shipping" tone="rose" value={<AnimatedNumber value={monthTotals.missingTrackingCount} />} hint="đơn chưa có mã" />
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <ImeSearch aria-label="Tìm đơn" placeholder="Tên, SĐT, mã vận đơn…" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full sm:w-72" />
        <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
          <Segmented
            label="Lọc đơn"
            value={filter}
            onChange={setFilter}
            options={Object.keys(FILTERS).map((key) => ({ value: key, label: FILTER_LABELS[key], count: counts[key] }))}
          />
        </div>
      </div>

      {error ? (
        <EmptyState icon="error" title="Không tải được sổ đơn" description={error.message} action={<Button variant="secondary" onClick={() => mutate()}>Thử lại</Button>} />
      ) : isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : visible.length === 0 ? (
        <EmptyState icon="table_view" title="Không có đơn" description={orders.length ? 'Không đơn nào khớp bộ lọc.' : `${monthLabel(month)} chưa có đơn (tính theo ${basis === 'shipDate' ? 'ngày ship' : 'ngày đặt'}).`} />
      ) : isMobile ? (
        <LedgerCards key={`${month}-${basis}-${filter}`} orders={visible} totals={visibleTotals} onOpen={onOpen} onPatch={onPatch} />
      ) : (
        <LedgerTable orders={visible} totals={visibleTotals} onOpen={onOpen} onPatch={onPatch} maxHeight="calc(100dvh - 22rem)" staggerKey={`${month}-${basis}-${filter}`} />
      )}

      <Modal
        open={closeOpen}
        onClose={() => !closing && setCloseOpen(false)}
        size="sm"
        title={`Chốt ${monthLabel(month).toLowerCase()}?`}
        description="Đánh dấu “đã check cuối tháng” cho mọi đơn chưa check."
        footer={(
          <>
            <Button variant="secondary" onClick={() => setCloseOpen(false)} disabled={closing}>Để sau</Button>
            <Button icon="lock" loading={closing} onClick={onCloseMonth}>Chốt {toClose.length} đơn</Button>
          </>
        )}
      >
        <p className="text-body text-warm-700">
          <span className="font-num font-medium text-on-surface">{toClose.length}</span> trong {counts.all - counts.cancelled} đơn đang tính tiền của {monthLabel(month).toLowerCase()} chưa được check. Đơn đã huỷ không bị đổi. Có thể bấm Hoàn tác ngay sau khi chốt.
        </p>
      </Modal>
    </div>
  )
}

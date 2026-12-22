import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { motion } from 'framer-motion'
import AdminPageHeader from '../components/AdminPageHeader'
import { AnimatedNumber, Button, Card, CardHeader, EmptyState, Input, MiniBarChart, MoneyText, Segmented, Skeleton, Table, Td, Th, Tr, formatVnd, useToast } from '../../../components/ui'
import { fetchReportApi } from '../../../api/reportsApi'
import { buildReportCsv, sumCashByCategory } from '../../../../lib/report-csv'
import { durations, easings } from '../../../lib/motion'
import { vnMonthKey } from '../dashboard/useTodayBoard'

const PRESETS = [{ value: '3', label: '3 tháng' }, { value: '6', label: '6 tháng' }, { value: '12', label: '12 tháng' }, { value: 'custom', label: 'Tùy chọn' }]
const MAX_MONTHS = 36

const shiftMonth = (key, delta) => {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const monthSpan = (from, to) => {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return (ty - fy) * 12 + (tm - fm) + 1
}
const isMonth = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v)

function Metric({ label, hint, children, index }) {
  return (
    <motion.div
      className="min-w-0 bg-surface-container-lowest px-4 py-3.5"
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: durations.base, delay: index * 0.05, ease: easings.emphasized }}
    >
      <p className="text-dense text-warm-600">{label}</p>
      <p className="mt-1 text-[1.625rem] font-semibold leading-none tracking-tight text-on-surface lg:text-[1.875rem]">{children}</p>
      {hint ? <p className="mt-1.5 truncate text-caption text-warm-600">{hint}</p> : null}
    </motion.div>
  )
}

function download(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function RankList({ title, subtitle, rows, empty }) {
  return (
    <Card padding="none">
      <div className="px-4 pt-4 lg:px-5"><CardHeader title={title} subtitle={subtitle} /></div>
      {rows.length ? (
        <ol className="divide-y divide-line">
          {rows.map((row, index) => (
            <li key={row.key} className="flex items-center gap-3 px-4 py-2.5 lg:px-5">
              <span className="w-5 shrink-0 font-num text-caption text-warm-500">{index + 1}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-body font-medium text-on-surface">{row.name}</span><span className="block truncate text-caption text-warm-600">{row.sub}</span></span>
              <MoneyText value={row.value} className="shrink-0 text-body font-semibold" />
            </li>
          ))}
        </ol>
      ) : <EmptyState icon="bar_chart" title={empty} className="py-8" />}
    </Card>
  )
}

function ReportsPage() {
  const toast = useToast()
  const current = vnMonthKey()
  const [preset, setPreset] = useState('6')
  const [custom, setCustom] = useState({ from: shiftMonth(current, -5), to: current })
  const range = preset === 'custom' ? custom : { from: shiftMonth(current, -(Number(preset) - 1)), to: current }
  const rangeError = !isMonth(range.from) || !isMonth(range.to) ? 'Chọn tháng theo định dạng YYYY-MM.'
    : range.from > range.to ? 'Tháng bắt đầu phải trước hoặc bằng tháng kết thúc.'
      : monthSpan(range.from, range.to) > MAX_MONTHS ? `Tối đa ${MAX_MONTHS} tháng mỗi báo cáo.` : ''

  const { data: report, error, isLoading, isValidating, mutate } = useSWR(
    rangeError ? null : ['report', range.from, range.to],
    async () => (await fetchReportApi(range)).data,
    { keepPreviousData: true },
  )

  const view = useMemo(() => {
    if (!report) return null
    const multiYear = report.from.slice(0, 4) !== report.to.slice(0, 4)
    const label = (key) => `T${Number(key.slice(5))}${multiYear ? `/${key.slice(2, 4)}` : ''}`
    const t = report.totals
    return {
      chart: report.months.map((m) => ({ key: m.month, label: label(m.month), values: [m.revenue, m.grossProfit] })),
      categories: sumCashByCategory(report.months),
      aov: t.orderCount ? t.revenue / t.orderCount : 0,
      margin: t.revenue ? t.grossProfit / t.revenue : 0,
      label,
    }
  }, [report])

  function exportCsv() {
    download(`bao-cao-${report.from}_${report.to}.csv`, buildReportCsv(report))
    toast.success('Đã xuất CSV', { description: `${report.months.length} tháng, ${view.categories.length} hạng mục thu chi.` })
  }

  const t = report?.totals
  const pct = (v) => `${(v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader
        bordered title="Báo cáo"
        subtitle="Doanh thu theo ngày đặt; thu chi theo ngày ghi sổ quỹ. Đơn hủy không tính."
        actions={<Button variant="secondary" icon="download" disabled={!report || Boolean(rangeError)} onClick={exportCsv}>Xuất CSV</Button>}
      />

      <div className="flex flex-1 flex-col gap-6 px-4 py-5 lg:px-6">
        <div className="flex flex-wrap items-end gap-3">
          <Segmented label="Khoảng thời gian" value={preset} onChange={setPreset} options={PRESETS} />
          {preset === 'custom' ? (
            <>
              <Input label="Từ tháng" type="month" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="w-40" />
              <Input label="Đến tháng" type="month" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="w-40" />
            </>
          ) : <p className="pb-2 text-dense text-warm-600">{range.from} → {range.to}</p>}
        </div>
        {rangeError ? <p className="text-dense text-danger" role="alert">{rangeError}</p> : null}

        {error && !report ? (
          <div className="flex items-center justify-between gap-3 rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">
            <span>{error.message || 'Không tải được báo cáo.'}</span>
            <Button size="sm" variant="secondary" icon="refresh" onClick={() => mutate()}>Thử lại</Button>
          </div>
        ) : isLoading && !report ? (
          <div className="space-y-4" aria-busy="true" aria-label="Đang tải báo cáo"><Skeleton className="h-24 w-full rounded-panel" /><Skeleton className="h-56 w-full rounded-panel" /><Skeleton className="h-64 w-full rounded-panel" /></div>
        ) : report ? (
          <div className={`flex flex-col gap-6 transition-opacity duration-(--motion-base) ${isValidating ? 'opacity-60' : ''}`}>
            <section aria-label="Tổng quan kỳ báo cáo" className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line shadow-e1 lg:grid-cols-4">
              <Metric index={0} label="Doanh thu" hint={`${report.months.length} tháng`}><AnimatedNumber value={t.revenue} money /></Metric>
              <Metric index={1} label="Lợi nhuận gộp" hint={`Biên ${pct(view.margin)} · giá vốn ${formatVnd(t.cost)}`}><AnimatedNumber value={t.grossProfit} money /></Metric>
              <Metric index={2} label="Số đơn" hint="Đơn không hủy"><AnimatedNumber value={t.orderCount} /></Metric>
              <Metric index={3} label="Giá trị đơn trung bình" hint="Doanh thu ÷ số đơn"><AnimatedNumber value={view.aov} money /></Metric>
            </section>

            <Card>
              <CardHeader title="Doanh thu và lãi gộp theo tháng" subtitle="Cột đậm là doanh thu, cột hồng đất là lãi gộp" />
              {t.orderCount || t.cashIncome || t.cashExpense ? (
                <MiniBarChart key={`${report.from}-${report.to}`} title={`Doanh thu và lãi gộp ${report.from} đến ${report.to}`} series={['Doanh thu', 'Lãi gộp']} data={view.chart} formatFull={(v) => formatVnd(v)} highlightLast />
              ) : <EmptyState icon="bar_chart" title="Chưa có dữ liệu trong khoảng này" description="Chọn khoảng dài hơn hoặc kiểm tra lại đơn trong sổ." className="py-8" />}
            </Card>

            <section aria-label="Số liệu từng tháng">
              <h2 className="mb-2 text-title-sm font-semibold text-on-surface">Từng tháng</h2>
              <div className="hidden md:block">
                <Table dense>
                  <thead><tr><Th>Tháng</Th><Th numeric>Đơn</Th><Th numeric>Doanh thu</Th><Th numeric>Giá vốn</Th><Th numeric>Lãi gộp</Th><Th numeric>Chênh ship</Th><Th numeric>Thu</Th><Th numeric>Chi</Th><Th numeric>Thu − chi</Th></tr></thead>
                  <tbody>
                    {report.months.map((m) => (
                      <Tr key={m.month}>
                        <Td className="font-medium">{view.label(m.month)}</Td><Td numeric className="font-num">{m.orderCount}</Td><Td numeric><MoneyText value={m.revenue} /></Td><Td numeric><MoneyText value={m.cost} muteZero /></Td>
                        <Td numeric><MoneyText value={m.grossProfit} className="font-semibold" /></Td><Td numeric><MoneyText value={m.shippingDiff} muteZero /></Td>
                        <Td numeric><MoneyText value={m.cash.income} muteZero /></Td><Td numeric><MoneyText value={m.cash.expense} muteZero /></Td><Td numeric><MoneyText value={m.cash.net} className="font-semibold" /></Td>
                      </Tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-line-strong bg-warm-50 font-semibold">
                      <Td>Tổng</Td><Td numeric className="font-num">{t.orderCount}</Td><Td numeric><MoneyText value={t.revenue} /></Td><Td numeric><MoneyText value={t.cost} /></Td><Td numeric><MoneyText value={t.grossProfit} /></Td>
                      <Td numeric><MoneyText value={t.shippingCollected - t.shippingActual} /></Td><Td numeric><MoneyText value={t.cashIncome} /></Td><Td numeric><MoneyText value={t.cashExpense} /></Td><Td numeric><MoneyText value={t.cashIncome - t.cashExpense} /></Td>
                    </tr>
                  </tfoot>
                </Table>
              </div>
              <ul className="space-y-2 md:hidden">
                {report.months.map((m) => (
                  <li key={m.month} className="rounded-panel border border-line bg-surface-container-lowest p-3 shadow-e1">
                    <div className="flex items-baseline justify-between"><span className="text-body font-semibold">{view.label(m.month)} <span className="font-num text-caption font-normal text-warm-600">{m.month}</span></span><span className="font-num text-dense text-warm-600">{m.orderCount} đơn</span></div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-dense">
                      {[['Doanh thu', m.revenue], ['Lãi gộp', m.grossProfit], ['Thu sổ quỹ', m.cash.income], ['Chi sổ quỹ', m.cash.expense]].map(([k, v]) => (
                        <div key={k} className="flex flex-col"><dt className="text-caption text-warm-600">{k}</dt><dd><MoneyText value={v} muteZero className="font-medium" /></dd></div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card padding="none">
                <div className="px-4 pt-4 lg:px-5"><CardHeader title="Thu chi theo hạng mục" subtitle={`Sổ quỹ ${report.from} → ${report.to}`} /></div>
                {view.categories.length ? (
                  <Table dense className="rounded-none border-0 shadow-none">
                    <thead><tr><Th>Hạng mục</Th><Th numeric>Thu</Th><Th numeric>Chi</Th><Th numeric>Ròng</Th></tr></thead>
                    <tbody>
                      {view.categories.map((c) => <Tr key={c.category}><Td className="font-medium">{c.category}</Td><Td numeric><MoneyText value={c.income} muteZero /></Td><Td numeric><MoneyText value={c.expense} muteZero /></Td><Td numeric><MoneyText value={c.income - c.expense} className="font-semibold" /></Td></Tr>)}
                    </tbody>
                  </Table>
                ) : <EmptyState icon="account_balance_wallet" title="Chưa có thu chi trong khoảng này" className="py-8" />}
              </Card>
              <RankList title="Sản phẩm bán chạy" subtitle="Theo doanh thu" empty="Chưa có sản phẩm bán ra"
                rows={report.topProducts.map((p) => ({ key: p.productId || p.productName, name: p.productName, sub: `${p.quantity} sản phẩm`, value: p.revenue }))} />
            </div>

            <RankList title="Khách mua nhiều" subtitle="Theo doanh thu, gộp theo số điện thoại" empty="Chưa có khách có số điện thoại"
              rows={report.topCustomers.map((c) => ({ key: c.phone, name: c.name || c.phone, sub: `${c.phone} · ${c.orderCount} đơn`, value: c.revenue }))} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default ReportsPage

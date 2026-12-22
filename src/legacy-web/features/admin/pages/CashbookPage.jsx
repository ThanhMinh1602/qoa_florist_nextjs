import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import useSWR from 'swr'
import { deleteCashEntryApi, downloadCashbookExcelApi, fetchCashCategoriesApi } from '../../../api/cashbookApi'
import { useDialog } from '../../../context/DialogContext'
import { useCashbook } from '../../../hooks/swr'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { easings } from '../../../lib/motion'
import { toDateInputValue } from '../../../utils/money'
import { AnimatedNumber, Badge, Button, Card, CardHeader, Chip, DataTable, EmptyState, FilterChip, MoneyText, Segmented, Skeleton, StatCard, useToast } from '../../../components/ui'
import MonthSwitcher from '../components/MonthSwitcher'
import CashEntrySheet from '../components/cashbook/CashEntrySheet'
import CashflowChart from '../components/cashbook/CashflowChart'
import { ImeSearch } from '../components/ImeField'
import { useStaggerRows } from '../components/useStaggerRows'

const NO_CATEGORY = '__none__'
const NO_CATEGORY_LABEL = 'Chưa phân loại'
const pad = (value) => String(value).padStart(2, '0')
const categoryOf = (entry) => entry.category?.trim() || NO_CATEGORY
const categoryName = (key) => (key === NO_CATEGORY ? NO_CATEGORY_LABEL : key)

const formatDate = (value) => new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
}).format(new Date(value))

const TYPE_LABEL = { income: 'Khoản thu', expense: 'Khoản chi' }

/** Dãy ngày của kỳ đang xem (cả tháng, hoặc khoảng lọc) kèm tổng thu/chi từng ngày. */
function buildDays(entries, month, year, range) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const start = range.from || `${year}-${pad(month)}-01`
  const end = range.from ? range.to || range.from : `${year}-${pad(month)}-${pad(lastDay)}`
  const byDay = new Map()
  entries.forEach((entry) => {
    const key = toDateInputValue(entry.date)
    const slot = byDay.get(key) || { income: 0, expense: 0 }
    slot[entry.type] += Number(entry.amount) || 0
    byDay.set(key, slot)
  })
  const days = []
  const cursor = new Date(`${start}T00:00:00Z`)
  const stop = new Date(`${end}T00:00:00Z`)
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(stop.getTime())) return days
  for (let guard = 0; cursor <= stop && guard < 62; guard += 1) {
    const key = cursor.toISOString().slice(0, 10)
    days.push({ key, income: 0, expense: 0, ...byDay.get(key) })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return days
}

function VoidedBadge({ entry }) {
  return entry.orderVoided ? <Badge tone="neutral">Đơn đã huỷ/xoá</Badge> : null
}

function CategoryChip({ entry }) {
  return entry.category ? <Chip className="max-w-[9.5rem]">{entry.category}</Chip> : <span className="text-outline">—</span>
}

function CategoryBreakdown({ entries, active, onPick }) {
  const [type, setType] = useState('expense')
  const rows = useMemo(() => {
    const grouped = new Map()
    entries.filter((entry) => entry.type === type).forEach((entry) => {
      const key = categoryOf(entry)
      grouped.set(key, (grouped.get(key) || 0) + (Number(entry.amount) || 0))
    })
    const total = [...grouped.values()].reduce((sum, value) => sum + value, 0)
    return [...grouped.entries()].map(([key, amount]) => ({ key, amount, share: total ? amount / total : 0 })).sort((a, b) => b.amount - a.amount)
  }, [entries, type])

  return (
    <Card padding="md" className="flex flex-col">
      <CardHeader
        title="Theo danh mục"
        actions={<Segmented size="sm" label="Loại bút toán" value={type} onChange={setType} options={[{ value: 'expense', label: 'Chi' }, { value: 'income', label: 'Thu' }]} />}
      />
      {rows.length ? (
        <ul className="flex flex-col gap-1">
          {rows.slice(0, 7).map((row, index) => (
            <li key={`${type}-${row.key}`}>
              <button
                type="button"
                onClick={() => onPick(active === row.key ? null : row.key)}
                aria-pressed={active === row.key}
                className={`group w-full rounded-field px-2 py-1.5 text-left transition-colors duration-(--motion-fast) hover:bg-warm-50 ${active === row.key ? 'bg-warm-100' : ''}`}
              >
                <span className="flex items-baseline justify-between gap-3 text-body">
                  <span className="min-w-0 truncate font-medium text-on-surface">{categoryName(row.key)}</span>
                  <span className="flex shrink-0 items-baseline gap-2">
                    <MoneyText value={row.amount} className="font-medium" />
                    <span className="w-10 text-right font-num text-caption text-warm-600">{Math.round(row.share * 100)}%</span>
                  </span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-warm-100">
                  <motion.span
                    className={`block h-full rounded-full ${type === 'income' ? 'bg-success/80' : 'bg-clay-400'}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(2, row.share * 100)}%` }}
                    transition={{ duration: 0.6, ease: easings.emphasized, delay: index * 0.04 }}
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-body text-warm-600">Chưa có bút toán {type === 'income' ? 'thu' : 'chi'} trong kỳ này.</p>
      )}
    </Card>
  )
}

const listItem = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: easings.emphasized } },
}

function EntryCard({ entry, onOpen }) {
  const isIncome = entry.type === 'income'
  return (
    <motion.li variants={listItem} className={entry.orderVoided ? 'opacity-70' : undefined}>
      <button
        type="button"
        onClick={() => onOpen(entry)}
        className="w-full rounded-panel border border-line bg-surface-container-lowest p-3.5 text-left shadow-e1 transition-colors active:bg-warm-50"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-num text-dense text-warm-600">{formatDate(entry.date)} · {TYPE_LABEL[entry.type]}</span>
            <span className="mt-1 block font-medium leading-snug text-on-surface">{entry.content}</span>
          </span>
          <MoneyText value={isIncome ? entry.amount : -Math.abs(Number(entry.amount) || 0)} signed className={`shrink-0 text-body font-semibold ${isIncome ? 'text-success' : ''}`} />
        </span>
        {entry.category || entry.orderVoided || entry.isDebt || entry.counterparty ? (
          <span className="mt-2 flex flex-wrap items-center gap-1.5">
            {entry.category ? <Chip>{entry.category}</Chip> : null}
            <VoidedBadge entry={entry} />
            {entry.isDebt && !isIncome ? <Badge tone="warning">Cần đối soát</Badge> : null}
            {entry.counterparty ? <span className="text-dense text-warm-600">{isIncome ? 'Nguồn' : 'Người mua'}: <span className="font-medium text-on-surface">{entry.counterparty}</span></span> : null}
          </span>
        ) : null}
        {entry.note ? <span className="mt-1.5 block whitespace-pre-wrap text-dense text-warm-600">{entry.note}</span> : null}
      </button>
    </motion.li>
  )
}

function CashbookPage() {
  const location = useLocation()
  const toast = useToast()
  const { confirm } = useDialog()
  const isLgUp = useIsLgUp()
  const today = new Date()
  const initialQuery = new URLSearchParams(location.search)
  const [month, setMonth] = useState(() => Number(initialQuery.get('month')) || today.getMonth() + 1)
  const [year, setYear] = useState(() => Number(initialQuery.get('year')) || today.getFullYear())
  const [typeFilter, setTypeFilter] = useState(() => initialQuery.get('type') || 'all')
  const [dateRange, setDateRange] = useState(() => ({ from: initialQuery.get('from') || '', to: initialQuery.get('to') || '' }))
  const [debtOnly, setDebtOnly] = useState(() => initialQuery.get('debt') === 'true')
  const [categoryFilter, setCategoryFilter] = useState(null)
  const [search, setSearch] = useState('')
  const [sheet, setSheet] = useState({ open: false, entry: null, type: 'expense' })
  const [exporting, setExporting] = useState(false)
  const tableRef = useRef(null)

  useEffect(() => {
    const query = new URLSearchParams(location.search)
    setMonth(Number(query.get('month')) || today.getMonth() + 1)
    setYear(Number(query.get('year')) || today.getFullYear())
    setTypeFilter(query.get('type') || 'all')
    setDateRange({ from: query.get('from') || '', to: query.get('to') || '' })
    setDebtOnly(query.get('debt') === 'true')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search])

  const cashParams = useMemo(() => (dateRange.from
    ? { from: dateRange.from, to: dateRange.to || dateRange.from }
    : { month, year }), [month, year, dateRange])
  const { entries, totals, isLoading, error: cashError, mutate } = useCashbook(cashParams)
  const { data: suggested = [], mutate: mutateCategories } = useSWR('cashbook-categories', async () => (await fetchCashCategoriesApi()).data || [])

  const categoryCounts = useMemo(() => {
    const counts = new Map()
    entries.forEach((entry) => counts.set(categoryOf(entry), (counts.get(categoryOf(entry)) || 0) + 1))
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [entries])

  const visibleEntries = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('vi-VN')
    return entries.filter((entry) => (
      (typeFilter === 'all' || entry.type === typeFilter)
      && (!debtOnly || entry.isDebt)
      && (!categoryFilter || categoryOf(entry) === categoryFilter)
      && (!term || [entry.content, entry.counterparty, entry.note, entry.category]
        .some((value) => String(value || '').toLocaleLowerCase('vi-VN').includes(term)))
    ))
  }, [entries, typeFilter, search, debtOnly, categoryFilter])

  const visibleTotals = useMemo(() => visibleEntries.reduce((sum, entry) => {
    sum[entry.type] += Number(entry.amount) || 0
    return sum
  }, { income: 0, expense: 0 }), [visibleEntries])

  const days = useMemo(() => buildDays(entries, month, year, dateRange), [entries, month, year, dateRange])

  const people = useMemo(() => {
    const grouped = new Map()
    entries.filter((entry) => entry.type === 'expense' && entry.counterparty?.trim()).forEach((entry) => {
      const name = entry.counterparty.trim()
      const key = name.toLocaleLowerCase('vi-VN')
      const current = grouped.get(key) || { name, spent: 0, toReconcile: 0 }
      current.spent += Number(entry.amount) || 0
      if (entry.isDebt) current.toReconcile += Number(entry.amount) || 0
      grouped.set(key, current)
    })
    return [...grouped.values()].sort((a, b) => b.spent - a.spent)
  }, [entries])
  const toReconcile = people.reduce((sum, person) => sum + person.toReconcile, 0)

  const staggerKey = `${month}-${year}-${dateRange.from}-${isLoading}-${typeFilter}-${categoryFilter}-${debtOnly}-${isLgUp}`
  useStaggerRows(tableRef, 'tbody tr[data-index]', staggerKey)

  const periodLabel = dateRange.from ? 'theo ngày lọc' : `tháng ${month}/${year}`
  const hasFilters = Boolean(typeFilter !== 'all' || debtOnly || categoryFilter || search.trim())

  function openSheet(entry, type = 'expense') {
    setSheet({ open: true, entry, type })
  }
  const closeSheet = () => setSheet((current) => ({ ...current, open: false }))

  async function afterSave() {
    await Promise.all([mutate(), mutateCategories()])
  }

  async function handleDelete(entry) {
    const ok = await confirm({
      title: 'Xóa bút toán',
      message: `“${entry.content}” sẽ bị xóa khỏi sổ quỹ. Bạn có muốn tiếp tục?`,
      confirmLabel: 'Xóa bút toán',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await deleteCashEntryApi(entry.id)
      closeSheet()
      await mutate()
      toast.success('Đã xóa bút toán')
    } catch (err) {
      toast.error('Không thể xóa bút toán', { description: err.message })
    }
  }

  async function handleExport() {
    setExporting(true)
    try {
      await downloadCashbookExcelApi(`${year}-${pad(month)}`)
      toast.success(`Đã tải sổ quỹ tháng ${month}/${year}`)
    } catch (err) {
      toast.error('Không xuất được sổ quỹ', { description: err.message })
    } finally {
      setExporting(false)
    }
  }

  const columns = useMemo(() => [
    { key: 'date', header: 'Ngày', width: 108, sortable: true, hideable: false, sortValue: (entry) => new Date(entry.date).getTime(), render: (entry) => <span className="whitespace-nowrap font-num text-warm-700">{formatDate(entry.date)}</span> },
    {
      key: 'content', header: 'Nội dung', minWidth: 240, hideable: false, sortable: true,
      render: (entry) => (
        <div className="min-w-0 py-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-medium text-on-surface">
            <span className="truncate">{entry.content}</span>
            <VoidedBadge entry={entry} />
          </p>
          {entry.note ? <p className="line-clamp-1 text-dense text-warm-600">{entry.note}</p> : null}
        </div>
      ),
    },
    { key: 'category', header: 'Danh mục', width: 150, sortable: true, sortValue: (entry) => entry.category || '', render: (entry) => <CategoryChip entry={entry} /> },
    {
      key: 'counterparty', header: 'Người mua / nguồn tiền', minWidth: 170, sortable: true,
      render: (entry) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-warm-700">{entry.counterparty || '—'}</span>
          {entry.isDebt && entry.type === 'expense' ? <Badge tone="warning">Cần đối soát</Badge> : null}
        </div>
      ),
    },
    { key: 'income', header: 'Thu', numeric: true, width: 130, sortable: true, sortValue: (entry) => (entry.type === 'income' ? Number(entry.amount) : null), render: (entry) => (entry.type === 'income' ? <MoneyText value={entry.amount} className="font-semibold text-success" /> : <span className="text-outline">—</span>) },
    { key: 'expense', header: 'Chi', numeric: true, width: 130, sortable: true, sortValue: (entry) => (entry.type === 'expense' ? Number(entry.amount) : null), render: (entry) => (entry.type === 'expense' ? <MoneyText value={entry.amount} className="font-semibold" /> : <span className="text-outline">—</span>) },
  ], [])

  const filterBar = (
    <div className="flex w-full flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <ImeSearch value={search} aria-label="Tìm trong sổ" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm nội dung, người mua, danh mục…" className="w-full sm:w-72" />
        <Segmented
          label="Lọc loại bút toán"
          value={typeFilter}
          onChange={setTypeFilter}
          options={[{ value: 'all', label: 'Tất cả' }, { value: 'income', label: 'Thu' }, { value: 'expense', label: 'Chi' }]}
        />
        <FilterChip icon="rule" selected={debtOnly} onClick={() => setDebtOnly((value) => !value)}>Cần đối soát</FilterChip>
        {dateRange.from ? (
          <Chip tone="brand" icon="event" onRemove={() => setDateRange({ from: '', to: '' })} removeLabel="Bỏ lọc ngày">
            {dateRange.from}{dateRange.to && dateRange.to !== dateRange.from ? ` → ${dateRange.to}` : ''}
          </Chip>
        ) : null}
      </div>
      {categoryCounts.length > 1 ? (
        <div role="group" aria-label="Lọc theo danh mục" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          <FilterChip selected={!categoryFilter} onClick={() => setCategoryFilter(null)} count={entries.length}>Mọi danh mục</FilterChip>
          {categoryCounts.map(([key, count]) => (
            <FilterChip key={key} selected={categoryFilter === key} onClick={() => setCategoryFilter(categoryFilter === key ? null : key)} count={count}>{categoryName(key)}</FilterChip>
          ))}
        </div>
      ) : null}
    </div>
  )

  const emptyNode = (
    <EmptyState
      icon="receipt_long"
      title={entries.length ? 'Không có bút toán khớp bộ lọc' : 'Chưa có bút toán trong kỳ này'}
      description={entries.length ? 'Thử đổi từ khóa hoặc bỏ bớt bộ lọc.' : 'Ghi khoản thu hoặc chi đầu tiên để bắt đầu.'}
      action={entries.length ? (hasFilters ? <Button variant="secondary" onClick={() => { setSearch(''); setTypeFilter('all'); setDebtOnly(false); setCategoryFilter(null) }}>Bỏ lọc</Button> : null) : <Button icon="add" onClick={() => openSheet(null, 'expense')}>Ghi khoản chi</Button>}
    />
  )

  return (
    <div className="flex flex-1 flex-col gap-6 px-4 py-5 pb-6 lg:px-6 lg:pb-8">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-heading font-semibold text-on-surface">Sổ quỹ</h1>
          <p className="mt-0.5 text-body text-warm-600">Tiền thực thu, chi và các khoản cần đối soát.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" icon="download" size="sm" loading={exporting} onClick={handleExport}>Xuất Excel</Button>
          <Button variant="secondary" icon="add" size="sm" onClick={() => openSheet(null, 'income')}>Ghi thu</Button>
          <Button icon="add" size="sm" onClick={() => openSheet(null, 'expense')}>Ghi chi</Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthSwitcher month={month} year={year} onChange={(nextYear, nextMonth) => { setYear(nextYear); setMonth(nextMonth); setDateRange({ from: '', to: '' }); setCategoryFilter(null) }} />
        {isLoading ? <Skeleton className="h-4 w-24" /> : <p className="text-dense text-warm-600"><span className="font-num">{entries.length}</span> bút toán {periodLabel}</p>}
      </div>

      {cashError ? <p role="alert" className="rounded-field bg-danger-soft px-4 py-3 text-body text-danger">{cashError.message}</p> : null}

      <section aria-label="Tổng hợp sổ quỹ" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon="trending_up" tone="success" label="Tổng thu" value={<AnimatedNumber money value={totals.income} />} hint={periodLabel} />
        <StatCard icon="trending_down" tone="danger" label="Tổng chi" value={<AnimatedNumber money value={totals.expense} />} hint={periodLabel} />
        <StatCard icon="account_balance_wallet" tone="info" label="Thu trừ chi" value={<AnimatedNumber money value={totals.balance} />} hint="Chưa gồm số dư đầu kỳ" />
        <button type="button" onClick={() => setDebtOnly((value) => !value)} aria-pressed={debtOnly} className="min-w-0 text-left">
          <StatCard className={`h-full transition-colors ${debtOnly ? 'border-warning-line bg-warning-soft' : 'hover:border-warm-400'}`} icon="rule" tone="warning" label="Chi cần đối soát" value={<AnimatedNumber money value={toReconcile} />} hint={debtOnly ? 'Đang lọc — bấm để bỏ' : 'Bấm để lọc'} />
        </button>
      </section>

      <section aria-label="Dòng tiền và danh mục" className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Dòng tiền theo ngày" subtitle={dateRange.from ? 'Trong khoảng ngày đã lọc' : `Tháng ${month}/${year}`} />
          {isLoading ? <Skeleton className="h-44 w-full" /> : <CashflowChart key={`${year}-${month}-${dateRange.from}-${entries.length}`} days={days} />}
        </Card>
        <CategoryBreakdown entries={entries} active={categoryFilter} onPick={setCategoryFilter} />
      </section>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <section aria-label="Danh sách bút toán" className="flex min-w-0 flex-col gap-3">
          {isLgUp ? (
            <div ref={tableRef}>
              <DataTable
                id="cashbook"
                label="Danh sách bút toán"
                columns={columns}
                rows={visibleEntries}
                loading={isLoading}
                stickyFirstColumn
                showControls={false}
                toolbar={filterBar}
                maxHeight="calc(100dvh - 9rem)"
                defaultSort={{ key: 'date', dir: 'desc' }}
                onRowOpen={(entry) => openSheet(entry)}
                rowClassName={(entry) => (entry.orderVoided ? 'opacity-70' : '')}
                empty={emptyNode}
              />
            </div>
          ) : (
            <>
              {filterBar}
              {isLoading ? (
                <div aria-busy="true" className="flex flex-col gap-2">{[0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-20 w-full" />)}</div>
              ) : visibleEntries.length === 0 ? (
                <Card padding="none">{emptyNode}</Card>
              ) : (
                <motion.ul key={`${year}-${month}-${typeFilter}-${categoryFilter}-${debtOnly}`} className="flex flex-col gap-2" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.035 } } }}>
                  {visibleEntries.map((entry) => <EntryCard key={entry.id} entry={entry} onOpen={openSheet} />)}
                </motion.ul>
              )}
            </>
          )}
          {!isLoading && visibleEntries.length ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-field border border-line bg-warm-50 px-3.5 py-2.5 text-body">
              <span className="font-medium text-on-surface">
                {hasFilters ? 'Theo bộ lọc' : `Tổng ${periodLabel}`}
                <span className="ml-1.5 font-num font-normal text-warm-600">· {visibleEntries.length} bút toán</span>
              </span>
              <span className="flex items-center gap-4">
                <span>Thu <MoneyText value={visibleTotals.income} className="font-semibold text-success" /></span>
                <span>Chi <MoneyText value={visibleTotals.expense} className="font-semibold" /></span>
              </span>
            </div>
          ) : null}
        </section>

        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Chi theo người" subtitle="Từ cột người mua / đối tượng của khoản chi." />
            {people.length ? (
              <ul className="divide-y divide-line">
                {people.map((person) => (
                  <li key={person.name} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-body">
                      <span className="min-w-0 truncate font-medium text-on-surface">{person.name}</span>
                      <MoneyText value={person.spent} className="font-semibold" />
                    </div>
                    {person.toReconcile > 0 ? <p className="mt-0.5 text-dense text-warning">Cần đối soát: <MoneyText value={person.toReconcile} /></p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-warm-600">Chưa có khoản chi ghi người mua.</p>
            )}
          </Card>
          <p className="px-1 text-dense leading-relaxed text-warm-600">Tick “Cần đối soát” khi ghi khoản chi và điền người mua. Số liệu chưa gồm công nợ kỳ trước.</p>
        </aside>
      </div>

      <CashEntrySheet
        open={sheet.open}
        onClose={closeSheet}
        entry={sheet.entry}
        initialType={sheet.type}
        categories={suggested}
        onSaved={afterSave}
        onDelete={handleDelete}
      />
    </div>
  )
}

export default CashbookPage

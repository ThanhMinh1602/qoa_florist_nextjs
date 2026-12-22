import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { motion } from 'framer-motion'
import AdminPageHeader from '../components/AdminPageHeader'
import AdminTablePagination from '../components/AdminTablePagination'
import CustomerSheet from '../customers/CustomerSheet'
import { TAG_TONES, fmtDate, sinceLabel } from '../customers/customerFormat'
import { AnimatedNumber, Avatar, Button, Chip, DataTable, EmptyState, Input, MoneyText, Segmented, SideSheet, Skeleton, Toolbar, useSideSheet } from '../../../components/ui'
import { fetchCustomersApi } from '../../../api/customersApi'
import { useIsMdUp } from '../../../hooks/useMediaQuery'
import { durations, easings } from '../../../lib/motion'

const PAGE_SIZE = 25
const SORTS = [
  { value: 'recent', label: 'Mới mua' },
  { value: 'spend', label: 'Chi nhiều' },
  { value: 'orders', label: 'Nhiều đơn' },
]

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

function Tags({ tags = [] }) {
  return tags.length ? <span className="flex flex-wrap gap-1">{tags.map((tag) => <Chip key={tag} tone={TAG_TONES[tag] || 'neutral'} className="h-6">{tag}</Chip>)}</span> : <span className="text-warm-500">—</span>
}

const columns = [
  {
    key: 'name', header: 'Khách hàng', minWidth: 220, hideable: false,
    render: (c) => (
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar name={c.name || c.phone} size="md" />
        <span className="min-w-0"><span className="block truncate font-medium text-on-surface">{c.name || 'Chưa có tên'}</span><span className="block font-num text-caption text-warm-600">{c.phone}</span></span>
      </span>
    ),
  },
  { key: 'orderCount', header: 'Số đơn', numeric: true, width: 88, render: (c) => <span className="font-num tabular-nums">{c.orderCount}</span> },
  { key: 'totalSpend', header: 'Tổng chi tiêu', numeric: true, width: 140, render: (c) => <MoneyText value={c.totalSpend} className="font-medium" /> },
  { key: 'lastOrderAt', header: 'Đơn gần nhất', width: 150, render: (c) => <span className="block"><span className="font-num">{fmtDate(c.lastOrderAt)}</span><span className="block text-caption text-warm-600">{sinceLabel(c.lastOrderAt)}</span></span> },
  { key: 'tags', header: 'Nhãn', minWidth: 160, render: (c) => <Tags tags={c.tags} /> },
]

function CustomerCard({ customer, index, onOpen }) {
  return (
    <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: durations.base, delay: Math.min(index, 8) * 0.03, ease: easings.emphasized }}>
      <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 rounded-panel border border-line bg-surface-container-lowest p-3 text-left shadow-e1 transition-colors active:bg-warm-50">
        <Avatar name={customer.name || customer.phone} size="lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold text-on-surface">{customer.name || 'Chưa có tên'}</span>
          <span className="block font-num text-caption text-warm-600">{customer.phone}</span>
          <span className="mt-1.5 flex items-center justify-between gap-2 text-dense text-warm-700">
            <span className="font-num">{customer.orderCount} đơn · {sinceLabel(customer.lastOrderAt)}</span>
            <MoneyText value={customer.totalSpend} className="font-semibold text-on-surface" />
          </span>
          {customer.tags?.length ? <span className="mt-1.5 block"><Tags tags={customer.tags} /></span> : null}
        </span>
      </button>
    </motion.li>
  )
}

function CustomersPage() {
  const isMdUp = useIsMdUp()
  const sheet = useSideSheet({ param: 'customer' })
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('recent')
  const [page, setPage] = useState(1)
  const q = useDebounced(search.trim())
  useEffect(() => setPage(1), [q, sort])

  const { data, error, isLoading, isValidating, mutate } = useSWR(
    ['customers', q, sort, page],
    () => fetchCustomersApi({ q, sort, page, limit: PAGE_SIZE }),
    { keepPreviousData: true },
  )
  const rows = data?.data || []
  const total = data?.pagination?.total ?? 0
  const known = rows.find((c) => c.phone === sheet.value)

  return (
    <div className="flex flex-1 flex-col">
      <AdminPageHeader bordered title="Khách hàng" subtitle="Gộp theo số điện thoại, chỉ tính đơn chưa xóa và chưa hủy." />

      <div className="flex flex-1 flex-col gap-4 px-4 py-5 lg:px-6">
        <Toolbar end={<p className="text-dense text-warm-600" aria-live="polite"><AnimatedNumber value={total} className="font-semibold text-on-surface" /> khách{q ? ' khớp tìm kiếm' : ''}</p>}>
          <Input icon="search" type="search" aria-label="Tìm khách" placeholder="Tên hoặc số điện thoại…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full sm:w-72" />
          <Segmented label="Sắp xếp" value={sort} onChange={setSort} options={SORTS} />
        </Toolbar>

        {error && !data ? (
          <div className="flex items-center justify-between gap-3 rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">
            <span>{error.message || 'Không tải được danh sách khách.'}</span>
            <Button size="sm" variant="secondary" icon="refresh" onClick={() => mutate()}>Thử lại</Button>
          </div>
        ) : isMdUp ? (
          <DataTable id="customers" label="Danh sách khách hàng" rowKey="phone" columns={columns} rows={rows} loading={isLoading && !data}
            onRowOpen={(c) => sheet.open(c.phone)} showControls={false}
            empty={{ icon: 'groups', title: q ? 'Không có khách khớp' : 'Chưa có khách hàng', description: q ? 'Thử tên khác hoặc ít nhất 3 chữ số của số điện thoại.' : 'Khách xuất hiện khi có đơn kèm số điện thoại.' }} />
        ) : isLoading && !data ? (
          <div className="space-y-2" aria-busy="true" aria-label="Đang tải">{[0, 1, 2, 3].map((k) => <Skeleton key={k} className="h-24 w-full rounded-panel" />)}</div>
        ) : rows.length ? (
          <ul className={`space-y-2 transition-opacity ${isValidating ? 'opacity-70' : ''}`}>{rows.map((c, i) => <CustomerCard key={c.phone} customer={c} index={i} onOpen={() => sheet.open(c.phone)} />)}</ul>
        ) : (
          <EmptyState icon="groups" title={q ? 'Không có khách khớp' : 'Chưa có khách hàng'} description={q ? 'Thử tên khác hoặc ít nhất 3 chữ số của số điện thoại.' : 'Khách xuất hiện khi có đơn kèm số điện thoại.'} />
        )}

        {total > PAGE_SIZE ? <AdminTablePagination page={page} total={total} pageSize={PAGE_SIZE} onPageChange={setPage} /> : null}
      </div>

      <SideSheet {...sheet.props} title="Khách hàng" size="md">
        {sheet.value ? <CustomerSheet key={sheet.value} phone={sheet.value} fallbackName={known?.name} /> : null}
      </SideSheet>
    </div>
  )
}

export default CustomersPage

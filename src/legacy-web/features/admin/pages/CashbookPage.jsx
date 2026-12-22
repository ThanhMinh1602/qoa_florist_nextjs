import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import AdminPageHeader from '../components/AdminPageHeader'
import { createCashEntryApi, deleteCashEntryApi, updateCashEntryApi } from '../../../api/cashbookApi'
import { useDialog } from '../../../context/DialogContext'
import { useCashbook } from '../../../hooks/swr'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { toDateInputValue } from '../../../utils/money'
import MoneyInput from '../components/MoneyInput'
import ViDatePicker from '../../../components/common/ViDatePicker'
import { Badge, Button, Card, CardHeader, EmptyState, IconButton, MoneyText, Skeleton, StatCard, Table, Td, Th, Tr, Tabs, Toolbar } from '../../../components/ui'

const makeEmptyEntry = (type = 'expense') => ({
  type,
  date: toDateInputValue(new Date()),
  amount: '',
  content: '',
  note: '',
  counterparty: '',
  isDebt: false,
})

const formatDate = (value) => new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
}).format(new Date(value))

function VoidedBadge({ entry }) {
  return entry.orderVoided ? <Badge tone="neutral" className="mt-1">Đơn đã huỷ/xoá</Badge> : null
}

function EntryActions({ entry, onEdit, onDelete }) {
  return <div className="flex items-center justify-end gap-0.5">
    <IconButton icon="edit" label="Sửa bút toán" size="sm" onClick={() => onEdit(entry)} />
    <IconButton icon="delete" label="Xóa bút toán" size="sm" variant="danger" onClick={() => onDelete(entry.id)} />
  </div>
}

function EntryCard({ entry, onEdit, onDelete }) {
  const isIncome = entry.type === 'income'
  return <li className={`rounded-xl border border-line bg-surface-container-lowest p-3.5 ${entry.orderVoided ? 'opacity-70' : ''}`}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-on-surface-variant tabular-nums">{formatDate(entry.date)} · {isIncome ? 'Khoản thu' : 'Khoản chi'}</p>
        <p className="mt-1 font-semibold leading-snug text-on-surface">{entry.content}</p>
        <VoidedBadge entry={entry} />
      </div>
      <MoneyText value={isIncome ? entry.amount : -Math.abs(Number(entry.amount) || 0)} signed
        className={`shrink-0 text-sm font-bold ${isIncome ? 'text-success' : ''}`} />
    </div>
    {entry.counterparty && <p className="mt-2 text-xs text-on-surface-variant">
      {isIncome ? 'Nguồn tiền' : 'Người mua / đối tượng'}: <span className="font-medium text-on-surface">{entry.counterparty}</span>
    </p>}
    {entry.note && <p className="mt-1 whitespace-pre-wrap text-xs text-on-surface-variant">{entry.note}</p>}
    <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
      {entry.isDebt && !isIncome ? <Badge tone="warning">Cần đối soát</Badge> : <span />}
      <EntryActions entry={entry} onEdit={onEdit} onDelete={onDelete} />
    </div>
  </li>
}

function CashbookPage() {
  const location = useLocation()
  const { alert, confirm } = useDialog()
  const today = new Date()
  const initialQuery = new URLSearchParams(location.search)
  const [month, setMonth] = useState(() => Number(initialQuery.get('month')) || today.getMonth() + 1)
  const [year, setYear] = useState(() => Number(initialQuery.get('year')) || today.getFullYear())
  const [typeFilter, setTypeFilter] = useState(() => initialQuery.get('type') || 'all')
  const [dateRange, setDateRange] = useState(() => ({ from: initialQuery.get('from') || '', to: initialQuery.get('to') || '' }))
  const [debtOnly, setDebtOnly] = useState(() => initialQuery.get('debt') === 'true')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(() => makeEmptyEntry())
  const [editingId, setEditingId] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState('')
  useEffect(() => {
    const query = new URLSearchParams(location.search)
    setMonth(Number(query.get('month')) || today.getMonth() + 1)
    setYear(Number(query.get('year')) || today.getFullYear())
    setTypeFilter(query.get('type') || 'all')
    setDateRange({ from: query.get('from') || '', to: query.get('to') || '' })
    setDebtOnly(query.get('debt') === 'true')
  }, [location.search])
  useScrollLock(formOpen)

  const cashParams = useMemo(() => dateRange.from
    ? { from: dateRange.from, to: dateRange.to || dateRange.from }
    : { month, year }, [month, year, dateRange])
  const { entries, totals, isLoading, error: cashError, mutate } = useCashbook(cashParams)

  const visibleEntries = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('vi-VN')
    return entries.filter((entry) => (
      (typeFilter === 'all' || entry.type === typeFilter)
      && (!debtOnly || entry.isDebt)
      && (!term || [entry.content, entry.counterparty, entry.note]
        .some((value) => String(value || '').toLocaleLowerCase('vi-VN').includes(term)))
    ))
  }, [entries, typeFilter, search, dateRange, debtOnly])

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

  function openForm(entry, type = 'expense') {
    setFormError('')
    setEditingId(entry?.id || '')
    setForm(entry ? {
      type: entry.type,
      date: toDateInputValue(new Date(entry.date)),
      amount: String(entry.amount),
      content: entry.content || '',
      note: entry.note || '',
      counterparty: entry.counterparty || '',
      isDebt: Boolean(entry.isDebt),
    } : makeEmptyEntry(type))
    setFormOpen(true)
  }

  function closeForm() {
    if (isSaving) return
    setFormOpen(false)
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!form.date || !Number.isFinite(amount) || amount <= 0 || !form.content.trim()) {
      setFormError('Nhập ngày, nội dung và số tiền lớn hơn 0.')
      return
    }
    if (form.type === 'expense' && form.isDebt && !form.counterparty.trim()) {
      setFormError('Khoản cần đối soát phải có người mua hoặc đối tượng.')
      return
    }
    setIsSaving(true)
    setFormError('')
    try {
      const payload = {
        ...form,
        amount,
        content: form.content.trim(),
        note: form.note.trim(),
        counterparty: form.counterparty.trim(),
        isDebt: form.type === 'expense' && form.isDebt,
      }
      if (editingId) await updateCashEntryApi(editingId, payload)
      else await createCashEntryApi(payload)
      setFormOpen(false)
      setEditingId('')
      await mutate()
    } catch (err) {
      setFormError(err.message || 'Không thể lưu bút toán.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete(id) {
    const ok = await confirm({
      title: 'Xóa bút toán',
      message: 'Bút toán này sẽ bị xóa khỏi sổ quỹ. Bạn có muốn tiếp tục?',
      confirmLabel: 'Xóa bút toán',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await deleteCashEntryApi(id)
      await mutate()
    } catch (err) {
      await alert({ title: 'Không thể xóa', message: err.message || 'Không thể xóa bút toán.', variant: 'error' })
    }
  }

  const periodLabel = dateRange.from ? 'theo ngày lọc' : 'trong tháng'

  return <div className="flex flex-1 flex-col gap-5 p-4 pb-8 lg:gap-6 lg:p-8">
    <AdminPageHeader title="Sổ quỹ" subtitle="Tiền thực thu, chi và các khoản cần đối soát theo tháng."
      className="!px-0 !py-0"
      actions={<>
        <Button variant="secondary" icon="add" onClick={() => openForm(null, 'income')}>Ghi thu</Button>
        <Button icon="add" onClick={() => openForm(null, 'expense')}>Ghi chi</Button>
      </>} />

    <section aria-label="Tổng hợp sổ quỹ">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard icon="trending_up" tone="success" label={`Tổng thu ${periodLabel}`} value={<MoneyText value={totals.income} />} />
        <StatCard icon="trending_down" tone="danger" label={`Tổng chi ${periodLabel}`} value={<MoneyText value={totals.expense} />} />
        <StatCard icon="account_balance_wallet" tone="info" label="Thu trừ chi" value={<MoneyText value={totals.balance} />}
          hint="Chưa gồm số dư đầu kỳ" />
      </div>
    </section>

    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className="min-w-0 space-y-3">
        <Toolbar>
          <label className="w-[7.5rem]">
            <span className="sr-only">Tháng</span>
            <select value={month} aria-label="Tháng" onChange={(event) => { setMonth(Number(event.target.value)); setDateRange({ from: '', to: '' }) }} className="input-glass !h-10 !py-0 !text-sm">
              {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Tháng {index + 1}</option>)}
            </select>
          </label>
          <label className="w-24">
            <span className="sr-only">Năm</span>
            <select value={year} aria-label="Năm" onChange={(event) => { setYear(Number(event.target.value)); setDateRange({ from: '', to: '' }) }} className="input-glass !h-10 !py-0 !text-sm">
              {[year - 2, year - 1, year, year + 1, year + 2].map((value) =>
                <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <div className="relative min-w-[11rem] flex-1">
            <MaterialIcon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[1.15rem] text-outline" />
            <ImeInput value={search} aria-label="Tìm trong sổ" onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm nội dung, người mua..." className="input-glass with-leading-icon !h-10 !py-0 !text-sm" />
          </div>
          <Tabs variant="segmented" label="Lọc bút toán" value={typeFilter} onChange={setTypeFilter}
            items={[{ value: 'all', label: 'Tất cả' }, { value: 'income', label: 'Thu' }, { value: 'expense', label: 'Chi' }]} />
        </Toolbar>
        {(dateRange.from || debtOnly) && <div className="flex flex-wrap items-center gap-2 text-xs">
          {dateRange.from && <Badge tone="brand">Ngày {dateRange.from}{dateRange.to !== dateRange.from ? ` đến ${dateRange.to}` : ''}</Badge>}
          {debtOnly && <Badge tone="warning">Cần đối soát</Badge>}
          <button type="button" onClick={() => { setDateRange({ from: '', to: '' }); setDebtOnly(false) }} className="font-semibold text-primary underline">Bỏ lọc</button>
        </div>}

        {cashError && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{cashError.message}</p>}
        {isLoading ? <Card padding="sm" aria-busy="true" className="space-y-2">
            {[0, 1, 2, 3, 4].map((key) => <Skeleton key={key} className="h-10 w-full" />)}
          </Card>
          : visibleEntries.length === 0
            ? <Card padding="none"><EmptyState icon="receipt_long"
                title={entries.length ? 'Không có bút toán khớp bộ lọc' : 'Chưa có bút toán trong tháng này'}
                description={entries.length ? 'Thử đổi từ khóa hoặc bỏ bộ lọc.' : 'Ghi khoản thu hoặc chi đầu tiên để bắt đầu.'} /></Card>
            : <>
              <ul className="space-y-2 lg:hidden">
                {visibleEntries.map((entry) => <EntryCard key={entry.id} entry={entry} onEdit={openForm} onDelete={handleDelete} />)}
                <li className="flex justify-between rounded-xl bg-surface-container-low px-3.5 py-2.5 text-sm font-semibold">
                  <span>Tổng {dateRange.from ? 'theo ngày lọc' : `tháng ${month}/${year}`}</span>
                  <span className="flex gap-3"><MoneyText value={totals.income} className="text-success" /><MoneyText value={-Math.abs(totals.expense)} /></span>
                </li>
              </ul>
              <div className="hidden lg:block">
                <Table dense tableClassName="min-w-[820px]">
                  <thead>
                    <tr>
                      <Th>Ngày</Th>
                      <Th className="min-w-[210px]">Nội dung</Th>
                      <Th className="min-w-[135px]">Người mua / nguồn tiền</Th>
                      <Th numeric>Thu</Th>
                      <Th numeric>Chi</Th>
                      <Th numeric><span className="sr-only">Thao tác</span></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleEntries.map((entry) => <Tr key={entry.id} className={`align-top ${entry.orderVoided ? 'opacity-70' : ''}`}>
                      <Td className="whitespace-nowrap tabular-nums text-on-surface-variant">{formatDate(entry.date)}</Td>
                      <Td>
                        <p className="font-medium text-on-surface">{entry.content}</p>
                        <VoidedBadge entry={entry} />
                        {entry.note && <p className="mt-0.5 whitespace-pre-wrap text-xs text-on-surface-variant">{entry.note}</p>}
                      </Td>
                      <Td className="text-on-surface-variant">
                        {entry.counterparty || '—'}
                        {entry.isDebt && entry.type === 'expense' && <Badge tone="warning" className="mt-1 block w-fit">Cần đối soát</Badge>}
                      </Td>
                      <Td numeric className="font-semibold text-success">
                        {entry.type === 'income' ? <MoneyText value={entry.amount} /> : <span className="text-outline">—</span>}
                      </Td>
                      <Td numeric className="font-semibold">
                        {entry.type === 'expense' ? <MoneyText value={entry.amount} /> : <span className="text-outline">—</span>}
                      </Td>
                      <Td className="!px-1"><EntryActions entry={entry} onEdit={openForm} onDelete={handleDelete} /></Td>
                    </Tr>)}
                  </tbody>
                  <tfoot className="border-t border-line-strong bg-surface-container-low font-semibold">
                    <tr>
                      <Td colSpan={3}>Tổng {dateRange.from ? 'theo ngày lọc' : `tháng ${month}/${year}`}</Td>
                      <Td numeric className="text-success"><MoneyText value={totals.income} /></Td>
                      <Td numeric><MoneyText value={totals.expense} /></Td>
                      <Td />
                    </tr>
                  </tfoot>
                </Table>
              </div>
            </>}
      </section>

      <aside className="space-y-4">
        <Card>
          <CardHeader title="Chi theo người" subtitle="Từ cột Người mua / đối tượng của khoản chi." />
          {people.length ? <ul className="divide-y divide-line">
            {people.map((person) => <li key={person.name} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate font-medium text-on-surface">{person.name}</span>
                <MoneyText value={person.spent} className="font-semibold" />
              </div>
              {person.toReconcile > 0 && <p className="mt-0.5 text-xs text-warning">Cần đối soát: <MoneyText value={person.toReconcile} /></p>}
            </li>)}
          </ul> : <p className="text-sm text-on-surface-variant">Chưa có khoản chi ghi người mua.</p>}
        </Card>
        <section className="rounded-2xl border border-warning/20 bg-warning-soft p-4">
          <p className="text-[13px] font-medium text-warning">Chi cần đối soát</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-warning"><MoneyText value={toReconcile} /></p>
          <p className="mt-2 text-xs leading-relaxed text-warning/90">Tick &quot;Cần đối soát&quot; khi ghi khoản chi và điền người mua. Chưa gồm công nợ kỳ trước.</p>
        </section>
      </aside>
    </div>

    {formOpen && <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4">
      <button type="button" className="absolute inset-0 bg-inverse-surface/40" aria-label="Đóng" onClick={closeForm} />
      <form onSubmit={handleSubmit} className="relative z-10 flex max-h-[94dvh] w-full flex-col rounded-t-2xl bg-surface-container-lowest shadow-modal sm:max-w-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-on-surface">{editingId ? 'Sửa bút toán' : 'Thêm bút toán'}</h2>
            <p className="text-xs text-on-surface-variant">Điền theo các cột trong sổ quỹ.</p>
          </div>
          <IconButton icon="close" label="Đóng" onClick={closeForm} />
        </div>
        <div data-scroll-lock-scrollable className="grid min-h-0 grid-cols-1 gap-4 overflow-y-auto overscroll-contain p-4 md:grid-cols-2 md:p-6">
          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Loại bút toán</span>
            <div className="grid grid-cols-2 gap-2">
              {[['expense', 'Khoản chi'], ['income', 'Khoản thu']].map(([value, label]) =>
                <button key={value} type="button" onClick={() => setForm((prev) => ({ ...prev, type: value, isDebt: value === 'expense' && prev.isDebt }))}
                  className={`h-11 rounded-xl border text-sm font-semibold ${form.type === value
                    ? 'border-primary bg-primary-fixed text-primary' : 'border-line-strong text-on-surface-variant'}`}>{label}</button>)}
            </div>
          </div>
          <ViDatePicker required label="Thời gian" value={form.date}
            onChange={(date) => setForm((prev) => ({ ...prev, date }))} className="input-glass !h-11 !py-0 !text-base sm:!text-sm" />
          <label>
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Số tiền *</span>
            <MoneyInput required value={form.amount} onChange={(value) => setForm((prev) => ({ ...prev, amount: value }))}
              placeholder="0" className="input-glass !h-11 !py-0 !text-base sm:!text-sm w-full" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Nội dung *</span>
            <ImeInput required value={form.content} onChange={(event) => setForm((prev) => ({ ...prev, content: event.target.value }))}
              placeholder="Ví dụ: Mua hoa, nhận cọc đơn..." className="input-glass !h-11 !py-0 !text-base sm:!text-sm w-full" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">
              {form.type === 'expense' ? 'Người mua / đối tượng' : 'Người giao / nguồn tiền'}
            </span>
            <ImeInput value={form.counterparty} onChange={(event) => setForm((prev) => ({ ...prev, counterparty: event.target.value }))}
              placeholder={form.type === 'expense' ? 'Ví dụ: Minh, Ny, Hiếu' : 'Ví dụ: Khách hàng, Ny nhận cọc'}
              className="input-glass !h-11 !py-0 !text-base sm:!text-sm w-full" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Ghi chú thêm</span>
            <ImeInput value={form.note} onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
              placeholder="Chi tiết để đối chiếu về sau" className="input-glass !h-11 !py-0 !text-base sm:!text-sm w-full" />
          </label>
          {form.type === 'expense' && <label className="flex items-start gap-3 rounded-xl border border-warning/20 bg-warning-soft p-3 sm:col-span-2">
            <input type="checkbox" checked={form.isDebt} onChange={(event) => setForm((prev) => ({ ...prev, isDebt: event.target.checked }))}
              className="mt-0.5 h-4 w-4 accent-[var(--color-warning)]" />
            <span className="text-sm text-on-surface"><strong>Cần đối soát với người mua</strong>
              <span className="mt-0.5 block text-xs text-on-surface-variant">Khoản này xuất hiện trong phần tổng hợp chi cần đối soát.</span>
            </span>
          </label>}
          {formError && <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger sm:col-span-2">{formError}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-4 py-3 sm:px-6">
          <Button variant="secondary" onClick={closeForm}>Hủy</Button>
          <Button type="submit" loading={isSaving}>{isSaving ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Thêm vào sổ'}</Button>
        </div>
      </form>
    </div>}
  </div>
}

export default CashbookPage

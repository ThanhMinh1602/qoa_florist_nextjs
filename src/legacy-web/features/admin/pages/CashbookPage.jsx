import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import AdminPageHeader from '../components/AdminPageHeader'
import { fadeUp, staggerFast } from '../../../lib/motion'
import { createCashEntryApi, deleteCashEntryApi, updateCashEntryApi } from '../../../api/cashbookApi'
import { useDialog } from '../../../context/DialogContext'
import { useCashbook } from '../../../hooks/swr'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { formatMoney, toDateInputValue } from '../../../utils/money'
import MoneyInput from '../components/MoneyInput'
import ViDatePicker from '../../../components/common/ViDatePicker'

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

function EntryActions({ entry, onEdit, onDelete }) {
  return <div className="flex items-center justify-end gap-1">
    <button type="button" onClick={() => onEdit(entry)} aria-label="Sửa bút toán"
      className="flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-primary/10 hover:text-primary">
      <MaterialIcon name="edit" className="text-lg" />
    </button>
    <button type="button" onClick={() => onDelete(entry.id)} aria-label="Xóa bút toán"
      className="flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-error-container/40 hover:text-error">
      <MaterialIcon name="delete" className="text-lg" />
    </button>
  </div>
}

function EntryCard({ entry, onEdit, onDelete }) {
  const isIncome = entry.type === 'income'
  return <li className="rounded-xl border border-outline-variant/25 bg-white/75 p-3.5">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-on-surface-variant">{formatDate(entry.date)} · {isIncome ? 'Khoản thu' : 'Khoản chi'}</p>
        <p className="mt-1 font-semibold leading-snug text-on-surface">{entry.content}</p>
      </div>
      <p className={`shrink-0 text-sm font-bold tabular-nums ${isIncome ? 'text-primary' : 'text-error'}`}>
        {isIncome ? '+' : '−'}{formatMoney(entry.amount)}
      </p>
    </div>
    {entry.counterparty && <p className="mt-2 text-xs text-on-surface-variant">
      {isIncome ? 'Nguồn tiền' : 'Người mua / đối tượng'}: <span className="font-medium text-on-surface">{entry.counterparty}</span>
    </p>}
    {entry.note && <p className="mt-1 whitespace-pre-wrap text-xs text-on-surface-variant">{entry.note}</p>}
    <div className="mt-2 flex items-center justify-between border-t border-outline-variant/20 pt-2">
      {entry.isDebt && !isIncome
        ? <span className="rounded-full bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">Cần đối soát</span>
        : <span />}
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

  return <div className="flex flex-1 flex-col gap-5 p-4 pb-8 lg:gap-6 lg:p-10">
    <AdminPageHeader title="Sổ quỹ" subtitle="Theo dõi thu, chi và các khoản cần đối soát theo tháng."
      className="!px-0 !py-0"
      actions={<div className="flex gap-2">
        <button type="button" onClick={() => openForm(null, 'income')}
          className="inline-flex items-center gap-1 rounded-xl border border-primary/30 bg-white/70 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 sm:text-sm">
          <MaterialIcon name="add" className="text-base" /> Ghi thu
        </button>
        <button type="button" onClick={() => openForm(null, 'expense')}
          className="btn-primary inline-flex items-center gap-1 !px-3 !py-2 text-xs sm:text-sm">
          <MaterialIcon name="add" className="text-base" /> Ghi chi
        </button>
      </div>} />

    <motion.section className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3" initial="hidden" animate="show" variants={staggerFast}>
      {[
        { label: dateRange.from ? 'Tổng thu theo ngày lọc' : 'Tổng thu trong tháng', value: totals.income, icon: 'trending_up', color: 'text-primary' },
        { label: dateRange.from ? 'Tổng chi theo ngày lọc' : 'Tổng chi trong tháng', value: totals.expense, icon: 'trending_down', color: 'text-error' },
        { label: 'Thu trừ chi', value: totals.balance, icon: 'account_balance_wallet', color: 'text-on-surface' },
      ].map((item) => <motion.div key={item.label} variants={fadeUp}
        className="rounded-2xl border border-outline-variant/20 bg-white/75 p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-on-surface-variant">{item.label}</p>
          <MaterialIcon name={item.icon} className={`text-xl ${item.color}`} />
        </div>
        <p className={`mt-2 font-display text-xl font-semibold tabular-nums sm:text-2xl ${item.color}`}>{formatMoney(item.value)}</p>
      </motion.div>)}
    </motion.section>
    <p className="-mt-3 text-xs text-on-surface-variant">Thu trừ chi chỉ tính các bút toán trong {dateRange.from ? 'khoảng ngày lọc' : 'tháng'}, chưa gồm số dư đầu kỳ.</p>

    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className="min-w-0 rounded-2xl border border-outline-variant/20 bg-white/70 shadow-sm">
        <div className="flex flex-col gap-3 border-b border-outline-variant/20 p-4 lg:p-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-on-surface">Bút toán</h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">Ngày · nội dung · người mua hoặc nguồn tiền · thu · chi</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[115px] flex-1 sm:flex-none">
              <span className="mb-1 block text-xs font-medium text-on-surface-variant">Tháng</span>
              <select value={month} onChange={(event) => { setMonth(Number(event.target.value)); setDateRange({ from: '', to: '' }) }} className="input-glass w-full !py-2 text-sm">
                {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Tháng {index + 1}</option>)}
              </select>
            </label>
            <label className="min-w-[100px] flex-1 sm:flex-none">
              <span className="mb-1 block text-xs font-medium text-on-surface-variant">Năm</span>
              <select value={year} onChange={(event) => { setYear(Number(event.target.value)); setDateRange({ from: '', to: '' }) }} className="input-glass w-full !py-2 text-sm">
                {[year - 2, year - 1, year, year + 1, year + 2].map((value) =>
                  <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="min-w-[170px] flex-[2]">
              <span className="mb-1 block text-xs font-medium text-on-surface-variant">Tìm trong sổ</span>
              <ImeInput value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder="Nội dung, người mua..." className="input-glass w-full !py-2 text-sm" />
            </label>
          </div>
          <div className="flex gap-1 rounded-xl bg-surface-container-low p-1" aria-label="Lọc bút toán">
            {[['all', 'Tất cả'], ['income', 'Khoản thu'], ['expense', 'Khoản chi']].map(([value, label]) =>
              <button key={value} type="button" onClick={() => setTypeFilter(value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${typeFilter === value
                  ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'}`}>{label}</button>)}
          </div>
          {(dateRange.from || debtOnly) && <div className="flex flex-wrap items-center gap-2 text-xs text-primary">
            {dateRange.from && <span className="rounded-full bg-primary/10 px-2.5 py-1">Ngày {dateRange.from}{dateRange.to !== dateRange.from ? ` đến ${dateRange.to}` : ''}</span>}
            {debtOnly && <span className="rounded-full bg-primary/10 px-2.5 py-1">Cần đối soát</span>}
            <button type="button" onClick={() => { setDateRange({ from: '', to: '' }); setDebtOnly(false) }} className="font-semibold underline">Bỏ lọc</button>
          </div>}
        </div>

        {cashError && <p className="m-4 rounded-xl bg-error-container/40 px-4 py-3 text-sm text-error">{cashError.message}</p>}
        {isLoading ? <p className="py-12 text-center text-sm text-on-surface-variant">Đang tải sổ quỹ...</p>
          : visibleEntries.length === 0
            ? <div className="px-4 py-14 text-center">
              <MaterialIcon name="receipt_long" className="text-4xl text-outline" />
              <p className="mt-2 text-sm text-on-surface-variant">{entries.length ? 'Không có bút toán khớp bộ lọc.' : 'Chưa có bút toán trong tháng này.'}</p>
            </div>
            : <>
              <ul className="space-y-2 p-3 lg:hidden">
                {visibleEntries.map((entry) => <EntryCard key={entry.id} entry={entry} onEdit={openForm} onDelete={handleDelete} />)}
              </ul>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-surface-container-low/70 text-xs text-on-surface-variant">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">Ngày</th>
                      <th className="min-w-[210px] px-4 py-3 font-semibold">Nội dung</th>
                      <th className="min-w-[135px] px-4 py-3 font-semibold">Người mua / nguồn tiền</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">Thu</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">Chi</th>
                      <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleEntries.map((entry) => <tr key={entry.id} className="border-t border-outline-variant/15 align-top hover:bg-surface-container-low/40">
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-variant">{formatDate(entry.date)}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-on-surface">{entry.content}</p>
                        {entry.note && <p className="mt-0.5 whitespace-pre-wrap text-xs text-on-surface-variant">{entry.note}</p>}
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant">
                        {entry.counterparty || '—'}
                        {entry.isDebt && entry.type === 'expense' && <span className="mt-1 block text-xs font-medium text-amber-700">Cần đối soát</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-primary">
                        {entry.type === 'income' ? formatMoney(entry.amount) : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-error">
                        {entry.type === 'expense' ? formatMoney(entry.amount) : '—'}
                      </td>
                      <td className="px-2 py-2"><EntryActions entry={entry} onEdit={openForm} onDelete={handleDelete} /></td>
                    </tr>)}
                  </tbody>
                  <tfoot className="border-t border-outline-variant/30 bg-surface-container-low/50 font-semibold">
                    <tr>
                      <td colSpan={3} className="px-4 py-3">Tổng tháng {month}/{year}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-primary">{formatMoney(totals.income)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-error">{formatMoney(totals.expense)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>}
      </section>

      <aside className="space-y-4">
        <section className="rounded-2xl border border-outline-variant/20 bg-white/70 p-4 shadow-sm">
          <h2 className="font-display text-lg font-semibold text-on-surface">Chi theo người</h2>
          <p className="mt-1 text-xs text-on-surface-variant">Tổng hợp từ cột Người mua / đối tượng của khoản chi trong tháng.</p>
          {people.length ? <div className="mt-4 space-y-3">
            {people.map((person) => <div key={person.name} className="border-b border-outline-variant/20 pb-3 last:border-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-on-surface">{person.name}</span>
                <span className="font-semibold tabular-nums text-on-surface">{formatMoney(person.spent)}</span>
              </div>
              {person.toReconcile > 0 && <p className="mt-1 text-xs text-amber-700">Cần đối soát: {formatMoney(person.toReconcile)}</p>}
            </div>)}
          </div> : <p className="mt-4 text-sm text-on-surface-variant">Chưa có khoản chi ghi người mua.</p>}
        </section>
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
          <p className="text-xs font-medium text-amber-800">Chi cần đối soát trong tháng</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums text-amber-900">{formatMoney(toReconcile)}</p>
          <p className="mt-2 text-xs leading-relaxed text-amber-800">Đánh dấu khi ghi khoản chi và điền người mua để theo dõi tại đây. Số này chưa gồm công nợ kỳ trước.</p>
        </section>
      </aside>
    </div>

    {formOpen && <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4">
      <button type="button" className="absolute inset-0 bg-on-surface/45" aria-label="Đóng" onClick={closeForm} />
      <form onSubmit={handleSubmit} className="relative z-10 flex max-h-[94dvh] w-full flex-col rounded-t-3xl bg-surface-container-lowest shadow-2xl sm:max-w-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant/20 px-4 py-3 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-on-surface">{editingId ? 'Sửa bút toán' : 'Thêm bút toán'}</h2>
            <p className="text-xs text-on-surface-variant">Điền theo các cột trong sổ quỹ.</p>
          </div>
          <button type="button" onClick={closeForm} aria-label="Đóng" className="flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low">
            <MaterialIcon name="close" />
          </button>
        </div>
        <div data-scroll-lock-scrollable className="grid min-h-0 grid-cols-1 gap-4 overflow-y-auto overscroll-contain p-4 md:grid-cols-2 md:p-6">
          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-on-surface">Loại bút toán</span>
            <div className="grid grid-cols-2 gap-2">
              {[['expense', 'Khoản chi'], ['income', 'Khoản thu']].map(([value, label]) =>
                <button key={value} type="button" onClick={() => setForm((prev) => ({ ...prev, type: value, isDebt: value === 'expense' && prev.isDebt }))}
                  className={`rounded-xl border px-3 py-2 text-sm font-semibold ${form.type === value
                    ? 'border-primary bg-primary/10 text-primary' : 'border-outline-variant/30 text-on-surface-variant'}`}>{label}</button>)}
            </div>
          </div>
          <ViDatePicker required label="Thời gian" value={form.date}
            onChange={(date) => setForm((prev) => ({ ...prev, date }))} className="input-glass" />
          <label>
            <span className="mb-1.5 block text-xs font-semibold text-on-surface">Số tiền *</span>
            <MoneyInput required value={form.amount} onChange={(value) => setForm((prev) => ({ ...prev, amount: value }))}
              placeholder="0" className="input-glass w-full" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-on-surface">Nội dung *</span>
            <ImeInput required value={form.content} onChange={(event) => setForm((prev) => ({ ...prev, content: event.target.value }))}
              placeholder="Ví dụ: Mua hoa, nhận cọc đơn..." className="input-glass w-full" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-on-surface">
              {form.type === 'expense' ? 'Người mua / đối tượng' : 'Người giao / nguồn tiền'}
            </span>
            <ImeInput value={form.counterparty} onChange={(event) => setForm((prev) => ({ ...prev, counterparty: event.target.value }))}
              placeholder={form.type === 'expense' ? 'Ví dụ: Minh, Ny, Hiếu' : 'Ví dụ: Khách hàng, Ny nhận cọc'}
              className="input-glass w-full" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-on-surface">Ghi chú thêm</span>
            <ImeInput value={form.note} onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
              placeholder="Chi tiết để đối chiếu về sau" className="input-glass w-full" />
          </label>
          {form.type === 'expense' && <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3 sm:col-span-2">
            <input type="checkbox" checked={form.isDebt} onChange={(event) => setForm((prev) => ({ ...prev, isDebt: event.target.checked }))}
              className="mt-0.5 h-4 w-4 accent-amber-700" />
            <span className="text-sm text-on-surface"><strong>Cần đối soát với người mua</strong>
              <span className="mt-0.5 block text-xs text-on-surface-variant">Khoản này xuất hiện trong phần tổng hợp chi cần đối soát.</span>
            </span>
          </label>}
          {formError && <p role="alert" className="rounded-xl bg-error-container/40 px-3 py-2 text-sm text-error sm:col-span-2">{formError}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-outline-variant/20 px-4 py-3 sm:px-6">
          <button type="button" onClick={closeForm} className="rounded-xl border border-outline-variant/30 px-4 py-2 text-sm font-medium text-on-surface-variant">Hủy</button>
          <button type="submit" disabled={isSaving} className="btn-primary disabled:opacity-60">{isSaving ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Thêm vào sổ'}</button>
        </div>
      </form>
    </div>}
  </div>
}

export default CashbookPage
